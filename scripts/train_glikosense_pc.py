"""
Skrypt treningowy GlikoSense PC / Google Colab (v2 - niższy błąd MAE)
=====================================================================
Trenuje lokalny model szeregów czasowych (Conv1D + GRU) na pliku
wyeksportowanym z aplikacji GlikoControl:
  Profil -> Kopia Zapasowa Offline -> "Eksportuj dane treningowe AI (JSON)"

Ulepszenia v2:
- Predykcja przyrostu (delta BG) zamiast surowego poziomu cukru
- Rozbicie COB na szybkie węgle vs wolne (IG, tłuszcz/białko) + krzywa IOB
- Uwzględnienie treningów, tempa zmian (RoC 15/30 min) i zmienności (SD 30 min)
- Odfiltrowanie okien z lukami CGM (> 25 min bez realnego odczytu)

Wymagania na PC:
  pip install numpy pandas tensorflow tensorflowjs

Uruchomienie:
  python scripts/train_glikosense_pc.py GlikoControl_Trening_2026-12-19.json
"""

import json
import sys
from pathlib import Path
import numpy as np
import pandas as pd
import tensorflow as tf


STEP_MS = 5 * 60 * 1000
SEQ_LEN = 72  # 6 godzin wstecz (72 * 5 min)
HORIZONS = [3, 6, 9, 12, 18, 24, 30, 36]  # +15 min ... +3h
MAX_CGM_GAP_MS = 25 * 60 * 1000


def load_training_json(path: Path) -> pd.DataFrame:
    with open(path, "r", encoding="utf-8") as f:
        raw = json.load(f)
    logs = raw["logs"] if isinstance(raw, dict) and "logs" in raw else raw
    df = pd.DataFrame(logs)
    df = df.dropna(subset=["timestamp", "type"]).sort_values("timestamp").reset_index(drop=True)
    return df


def build_feature_matrix(df: pd.DataFrame):
    bg = df[df["type"] == "glucose"].copy()
    if len(bg) < SEQ_LEN + 40:
        raise ValueError(f"Za mało odczytów glukozy ({len(bg)}). Potrzeba minimum {SEQ_LEN + 40}.")

    bg_ts = bg["timestamp"].astype(np.int64).to_numpy()
    bg_vals = bg["value"].astype(float).to_numpy()

    t_min = int(bg_ts[0])
    t_max = int(bg_ts[-1])
    grid_ts = np.arange(t_min, t_max + STEP_MS, STEP_MS, dtype=np.int64)
    grid_bg = np.interp(grid_ts, bg_ts, bg_vals)

    # Wygładzenie szumu sensora (EMA)
    smoothed_bg = np.empty_like(grid_bg)
    smoothed_bg[0] = grid_bg[0]
    for i in range(1, len(grid_bg)):
        smoothed_bg[i] = 0.45 * grid_bg[i] + 0.55 * smoothed_bg[i - 1]

    # Flaga luk CGM: sprawdzamy odległość każdego punktu siatki od najbliższego realnego pomiaru
    idx_right = np.searchsorted(bg_ts, grid_ts)
    dist_ms = np.full(len(grid_ts), MAX_CGM_GAP_MS + 1, dtype=np.int64)
    valid_r = idx_right < len(bg_ts)
    dist_ms[valid_r] = np.minimum(dist_ms[valid_r], np.abs(bg_ts[idx_right[valid_r]] - grid_ts[valid_r]))
    valid_l = idx_right > 0
    dist_ms[valid_l] = np.minimum(dist_ms[valid_l], np.abs(grid_ts[valid_l] - bg_ts[idx_right[valid_l] - 1]))
    is_real_cgm = dist_ms <= MAX_CGM_GAP_MS

    n = len(grid_ts)
    fast_cob = np.zeros(n, dtype=np.float32)
    slow_cob = np.zeros(n, dtype=np.float32)
    iob = np.zeros(n, dtype=np.float32)
    activity = np.zeros(n, dtype=np.float32)

    meals = df[df["type"] == "meal"]
    for _, m in meals.iterrows():
        carbs = float(m.get("carbs") or m.get("value") or 0)
        fat = float(m.get("fat") or 0)
        protein = float(m.get("protein") or 0)
        gi = float(m.get("gi") or 55)
        if carbs <= 0 and fat <= 0:
            continue
        idx = int(np.searchsorted(grid_ts, int(m["timestamp"])))
        wbt_factor = 1.0 + min(1.0, (fat * 9 + protein * 4) / 350.0)
        fast_share = np.clip((gi - 30.0) / 50.0, 0.25, 0.85)
        fast_g = carbs * fast_share
        slow_g = carbs * (1.0 - fast_share) + (fat * 0.35 + protein * 0.2)

        for k in range(24):  # szybkie węgle (~2h)
            if idx + k < n:
                fast_cob[idx + k] += fast_g * max(0.0, 1.0 - k / 24.0)
        slow_steps = int(42 * wbt_factor)  # wolne / WBT (3.5-7h)
        for k in range(slow_steps):
            if idx + k < n:
                slow_cob[idx + k] += slow_g * max(0.0, 1.0 - k / slow_steps)

    boluses = df[df["type"].isin(["bolus", "insulin"])]
    for _, b in boluses.iterrows():
        units = float(b.get("value") or 0)
        if units <= 0:
            continue
        idx = int(np.searchsorted(grid_ts, int(b["timestamp"])))
        for k in range(48):  # krzywa insuliny (~4h ze szczytem ok. 50 min)
            if idx + k < n:
                t_min_elapsed = k * 5.0
                act_curve = max(0.0, (1.0 - t_min_elapsed / 240.0) * (1.0 + 0.35 * np.exp(-((t_min_elapsed - 50.0) / 35.0) ** 2)))
                iob[idx + k] += units * min(1.0, act_curve)

    trainings = df[df["type"].isin(["training", "exercise", "activity"])]
    for _, tr in trainings.iterrows():
        dur = float(tr.get("duration") or 30)
        mult = 1.4 if tr.get("intensity") == "high" else 1.0 if tr.get("intensity") == "medium" else 0.7
        idx = int(np.searchsorted(grid_ts, int(tr["timestamp"])))
        for k in range(36):  # wpływ wysiłku do ~3h
            if idx + k < n:
                activity[idx + k] += (dur / 30.0) * mult * max(0.0, 1.0 - k / 36.0)

    roc5 = np.diff(smoothed_bg, prepend=smoothed_bg[0])
    roc15 = smoothed_bg - np.roll(smoothed_bg, 3)
    roc15[:3] = 0.0
    roc30 = smoothed_bg - np.roll(smoothed_bg, 6)
    roc30[:6] = 0.0
    sd30 = pd.Series(smoothed_bg).rolling(6, min_periods=1).std().fillna(0.0).to_numpy()

    dt = pd.to_datetime(grid_ts, unit="ms")
    hours = dt.hour.to_numpy() + dt.minute.to_numpy() / 60.0
    time_sin = np.sin(2 * np.pi * hours / 24.0)
    time_cos = np.cos(2 * np.pi * hours / 24.0)
    is_weekend = (dt.dayofweek.to_numpy() >= 5).astype(np.float32)

    features = np.stack(
        [
            smoothed_bg / 400.0,
            np.clip(roc5 / 20.0, -1.5, 1.5),
            np.clip(roc15 / 40.0, -1.5, 1.5),
            np.clip(roc30 / 60.0, -1.5, 1.5),
            np.clip(sd30 / 30.0, 0.0, 2.0),
            np.clip(fast_cob / 80.0, 0.0, 2.0),
            np.clip(slow_cob / 80.0, 0.0, 2.0),
            np.clip(iob / 15.0, 0.0, 2.0),
            np.clip(activity / 2.0, 0.0, 2.0),
            time_sin,
            time_cos,
            is_weekend,
        ],
        axis=1,
    ).astype(np.float32)

    X, y_delta, base_bg = [], [], []
    max_h = max(HORIZONS)
    for i in range(SEQ_LEN, n - max_h):
        # Pomijamy okna z lukami CGM (zarówno w historii, jak i w punktach docelowych)
        if not np.all(is_real_cgm[i - SEQ_LEN : i + max_h + 1 : 3]):
            continue
        cur = smoothed_bg[i]
        X.append(features[i - SEQ_LEN : i])
        # Cel: znormalizowana zmiana względem aktualnej glikemii (delta / 200)
        y_delta.append([(smoothed_bg[i + h] - cur) / 200.0 for h in HORIZONS])
        base_bg.append(cur)

    if len(X) < 50:
        raise ValueError(f"Za mało czystych okien bez luk CGM ({len(X)}). Zbierz więcej ciągłych odczytów.")

    return np.array(X, dtype=np.float32), np.array(y_delta, dtype=np.float32), np.array(base_bg, dtype=np.float32)


def build_ultra_model(num_features: int) -> tf.keras.Model:
    model = tf.keras.Sequential(
        [
            tf.keras.layers.Input(shape=(SEQ_LEN, num_features)),
            tf.keras.layers.Conv1D(32, kernel_size=3, padding="causal", activation="relu"),
            tf.keras.layers.Dropout(0.15),
            tf.keras.layers.Conv1D(32, kernel_size=3, dilation_rate=2, padding="causal", activation="relu"),
            tf.keras.layers.GRU(48, return_sequences=False),
            tf.keras.layers.Dropout(0.15),
            tf.keras.layers.Dense(32, activation="relu"),
            tf.keras.layers.Dense(len(HORIZONS), activation="linear"),
        ]
    )
    model.compile(optimizer=tf.keras.optimizers.Adam(1e-3), loss=tf.keras.losses.Huber())
    return model


def main():
    if len(sys.argv) < 2:
        print("Użycie: python scripts/train_glikosense_pc.py <plik_GlikoControl_Trening.json>")
        sys.exit(1)

    input_path = Path(sys.argv[1])
    df = load_training_json(input_path)
    X, y_delta, base_bg = build_feature_matrix(df)

    # Podział chronologiczny: 80% starszych dni do nauki, 20% najnowszych do sprawdzianu
    split = int(len(X) * 0.8)
    X_train, y_train = X[:split], y_delta[:split]
    X_val, y_val = X[split:], y_delta[split:]
    base_val = base_bg[split:]
    print(f"Czyste próbki treningowe: {len(X_train)}, walidacyjne: {len(X_val)}")

    model = build_ultra_model(X.shape[2])
    callbacks = [
        tf.keras.callbacks.EarlyStopping(monitor="val_loss", patience=7, restore_best_weights=True),
    ]
    model.fit(
        X_train,
        y_train,
        validation_data=(X_val, y_val),
        epochs=80,
        batch_size=32,
        callbacks=callbacks,
        verbose=1,
    )

    pred_delta_val = model.predict(X_val, verbose=0) * 200.0
    true_delta_val = y_val * 200.0
    pred_bg_val = base_val[:, None] + pred_delta_val
    true_bg_val = base_val[:, None] + true_delta_val

    mae_30m = np.mean(np.abs(pred_bg_val[:, 1] - true_bg_val[:, 1]))
    mae_60m = np.mean(np.abs(pred_bg_val[:, 3] - true_bg_val[:, 3]))
    print(f"Średni błąd walidacyjny (+30 min MAE): {mae_30m:.1f} mg/dL")
    print(f"Średni błąd walidacyjny (+60 min MAE): {mae_60m:.1f} mg/dL")

    out_dir = Path("glikosense_pc_model")
    out_dir.mkdir(exist_ok=True)
    model.save(out_dir / "model.keras")
    print(f"Zapisano model Keras w: {out_dir / 'model.keras'}")

    try:
        import tensorflowjs as tfjs

        tfjs_dir = out_dir / "tfjs_model"
        tfjs.converters.save_keras_model(model, str(tfjs_dir))
        print(f"Wyeksportowano model TensorFlow.js do: {tfjs_dir}")
    except ImportError:
        print("Wskazówka: zainstaluj 'tensorflowjs', aby zapisać od razu format model.json + .bin dla przeglądarki.")


if __name__ == "__main__":
    main()
