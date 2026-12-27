import * as tf from '@tensorflow/tfjs';
import '@tensorflow/tfjs-backend-wasm';
import { setWasmPaths } from '@tensorflow/tfjs-backend-wasm';

class CausalConv1D extends tf.layers.Layer {
  static className = 'CausalConv1D';
  private filters: number;
  private kernelSize: number;
  private dilationRate: number;
  private kernel: any;
  private bias: any;

  constructor(config: any) {
    super(config);
    this.filters = config.filters || 32;
    this.kernelSize = config.kernelSize || 3;
    this.dilationRate = config.dilationRate || 1;
  }

  build(inputShape: tf.Shape | tf.Shape[]) {
    const shape = Array.isArray(inputShape[0]) ? (inputShape[0] as tf.Shape) : (inputShape as tf.Shape);
    const inDim = Number(shape[shape.length - 1]);
    this.kernel = this.addWeight('kernel', [this.kernelSize, inDim, this.filters], 'float32', tf.initializers.glorotUniform({}));
    this.bias = this.addWeight('bias', [this.filters], 'float32', tf.initializers.zeros());
  }

  computeOutputShape(inputShape: tf.Shape | tf.Shape[]): tf.Shape {
    const shape = Array.isArray(inputShape[0]) ? (inputShape[0] as tf.Shape) : (inputShape as tf.Shape);
    return [shape[0], shape[1], this.filters];
  }

  call(inputs: tf.Tensor | tf.Tensor[]) {
    return tf.tidy(() => {
      const x = Array.isArray(inputs) ? inputs[0] : inputs;
      const batch = x.shape[0] || 1;
      const steps = x.shape[1] || 72;
      const inDim = x.shape[2] || 12;
      const padLeft = this.dilationRate * (this.kernelSize - 1);
      const padded = tf.pad(x, [[0, 0], [padLeft, 0], [0, 0]]);
      const k = this.kernel.read();
      let conv: tf.Tensor;
      if (this.dilationRate === 1) {
        conv = tf.conv1d(padded as tf.Tensor3D, k, 1, 'valid', 'NWC', 1);
      } else {
        let acc: tf.Tensor | null = null;
        for (let j = 0; j < this.kernelSize; j++) {
          const offset = j * this.dilationRate;
          const xSlice = padded.slice([0, offset, 0], [batch, steps, inDim]).reshape([batch * steps, inDim]);
          const kSlice = k.slice([j, 0, 0], [1, inDim, this.filters]).squeeze([0]);
          const term = tf.matMul(xSlice, kSlice).reshape([batch, steps, this.filters]);
          acc = acc ? acc.add(term) : term;
        }
        conv = acc!;
      }
      return tf.relu(conv.add(this.bias.read()));
    });
  }

  getConfig() {
    return { ...super.getConfig(), filters: this.filters, kernelSize: this.kernelSize, dilationRate: this.dilationRate };
  }
}

class GruResetAfter extends tf.layers.Layer {
  static className = 'GruResetAfter';
  private units: number;
  private kernel: any;
  private recurrentKernel: any;
  private bias: any;

  constructor(config: any) {
    super(config);
    this.units = config.units || 48;
  }

  build(inputShape: tf.Shape | tf.Shape[]) {
    const shape = Array.isArray(inputShape[0]) ? (inputShape[0] as tf.Shape) : (inputShape as tf.Shape);
    const inDim = Number(shape[shape.length - 1]);
    this.kernel = this.addWeight('kernel', [inDim, 3 * this.units], 'float32', tf.initializers.glorotUniform({}));
    this.recurrentKernel = this.addWeight('recurrent_kernel', [this.units, 3 * this.units], 'float32', tf.initializers.glorotUniform({}));
    this.bias = this.addWeight('bias', [2, 3 * this.units], 'float32', tf.initializers.zeros());
  }

  computeOutputShape(inputShape: tf.Shape | tf.Shape[]): tf.Shape {
    const shape = Array.isArray(inputShape[0]) ? (inputShape[0] as tf.Shape) : (inputShape as tf.Shape);
    return [shape[0], this.units];
  }

  call(inputs: tf.Tensor | tf.Tensor[]) {
    return tf.tidy(() => {
      const x = Array.isArray(inputs) ? inputs[0] : inputs;
      const batch = x.shape[0] || 1;
      const steps = x.shape[1] || 72;
      const inDim = x.shape[2] || 32;
      const k = this.kernel.read();
      const rk = this.recurrentKernel.read();
      const b = this.bias.read();
      const bIn = b.slice([0, 0], [1, 3 * this.units]).squeeze([0]);
      const bRec = b.slice([1, 0], [1, 3 * this.units]).squeeze([0]);
      const xProj = tf.matMul(x.reshape([batch * steps, inDim]), k).add(bIn).reshape([batch, steps, 3 * this.units]);
      const stepSlices = tf.unstack(xProj, 1);
      let h = tf.zeros([batch, this.units]);
      for (let t = 0; t < steps; t++) {
        const xt = stepSlices[t];
        const ht = tf.matMul(h, rk).add(bRec);
        const xZ = xt.slice([0, 0], [batch, this.units]);
        const xR = xt.slice([0, this.units], [batch, this.units]);
        const xH = xt.slice([0, 2 * this.units], [batch, this.units]);
        const rZ = ht.slice([0, 0], [batch, this.units]);
        const rR = ht.slice([0, this.units], [batch, this.units]);
        const rH = ht.slice([0, 2 * this.units], [batch, this.units]);
        const z = tf.sigmoid(xZ.add(rZ));
        const r = tf.sigmoid(xR.add(rR));
        const hh = tf.tanh(xH.add(r.mul(rH)));
        h = z.mul(h).add(tf.scalar(1).sub(z).mul(hh));
      }
      return h;
    });
  }

  getConfig() {
    return { ...super.getConfig(), units: this.units };
  }
}

tf.serialization.registerClass(CausalConv1D as any);
tf.serialization.registerClass(GruResetAfter as any);

function buildUltraModel(weightsMap?: Record<string, tf.Tensor>): tf.LayersModel {
  const m = tf.sequential();
  m.add(new CausalConv1D({ filters: 32, kernelSize: 3, dilationRate: 1, inputShape: [72, 12], name: 'conv1d' }));
  m.add(tf.layers.dropout({ rate: 0.15, name: 'dropout' }));
  m.add(new CausalConv1D({ filters: 32, kernelSize: 3, dilationRate: 2, name: 'conv1d_1' }));
  m.add(new GruResetAfter({ units: 48, name: 'gru' }));
  m.add(tf.layers.dropout({ rate: 0.15, name: 'dropout_1' }));
  m.add(tf.layers.dense({ units: 32, activation: 'relu', name: 'dense' }));
  m.add(tf.layers.dense({ units: 8, activation: 'linear', name: 'dense_1' }));
  if (weightsMap) {
    m.getLayer('conv1d').setWeights([weightsMap['conv1d/kernel'], weightsMap['conv1d/bias']]);
    m.getLayer('conv1d_1').setWeights([weightsMap['conv1d_1/kernel'], weightsMap['conv1d_1/bias']]);
    m.getLayer('gru').setWeights([weightsMap['gru/gru_cell/kernel'], weightsMap['gru/gru_cell/recurrent_kernel'], weightsMap['gru/gru_cell/bias']]);
    m.getLayer('dense').setWeights([weightsMap['dense/kernel'], weightsMap['dense/bias']]);
    m.getLayer('dense_1').setWeights([weightsMap['dense_1/kernel'], weightsMap['dense_1/bias']]);
  }
  return m;
}
const workerDictEN: Record<string, string> = {
  "auto.metabolizm_label_bardzo_szybki": "Very fast",
  "auto.metabolizm_label_szybki": "Fast",
  "auto.metabolizm_label_standardowy": "Standard",
  "auto.metabolizm_label_wolny": "Slow",
  "auto.metabolizm_label_bardzo_wolny": "Very slow",
  "auto.glikosense_wykryl_ze_twoj_metabolizm": "🧬 GlikoSense detected that your carbohydrate and insulin metabolism matches the profile: \"{{label}}\". I have updated the digestion curve model!",
  "auto.wydaje_mi_sie_ze_weglowod": "💡 It seems to me that carbohydrates are now absorbed into your blood quite quickly. A portion of, for example, 50g can have a big impact!",
  "auto.to_co_zjadles_uwalnia_sie": "💡 What you ate, in my opinion, is released very calmly and without spikes. Good for us!",
  "auto.masz_w_tym_momencie_podwy": "💉 Current readings show a stronger response to active insulin in your recent log history.",
  "auto.poranne_wstawanie_twoj_or": "🌅 Waking up early... Your body activates the Dawn Phenomenon. I note that lately this has been frequent for you.",
  "auto.prawdopodobnie_organizm_b": "🌅 Your body is probably waking you up with morning hormones. The so-called dawn phenomenon, we grow even without eating.",
  "auto.uwaga_ostatnio_miales_hip": "🔄 Note: after a recent low reading, the chart shows a sharper upward rebound pattern in your log data.",
  "auto.miales_przed_chwila_glebo": "🔄 A deeper dip appeared earlier on the chart, followed by a rapid upward rebound.",
  "auto.w_moim_cenniku_twojego_uo": "💪 Recent log patterns show a slower response to registered insulin entries.",
  "auto.moje_ukryte_wagi_mowia_ze": "📉 Recent patterns indicate a stronger downward shift per unit in your logged data.",
  "auto.jest_wysoko_ale_uwaga_ust": "📉 Readings remain elevated, while active insulin (IOB) is already present in your recent log entries.",
  "auto.widze_spokojna_i_udana_no": "🌙 I see a calm and successful night. Parameters cut off like from a string for sleep!",
  "auto.oho_poszlismy_wyzej_niz_z": "📈 Oh, we went higher than I expected! Sugar seems to be looking for a new place to rest, you need to react.",
  "auto.cukier_zapikowal_ostrzej": "📉 Sugar plummeted more sharply than one might expect! I recommend quickly securing yourself with carbohydrates.",
  "auto.hej_jedziemy_na_sporym_ro": "🎢 Hey, we're going on a big roller coaster. Pay more attention to giving insulin earlier to limit spikes!",
  "auto.chcialbym_ci_bardzo_podzi": "🏆 I would like to thank you very much - your charts hold so few swings, it's a reason for satisfaction!",
  "auto.nic_nie_bylo_jedzone_nie": "🧗 Nothing was eaten, no insulin was taken, and yet we are slowly making our way up the mountains. The so-called empty loop - check if your base isn't failing you lightly!",
  "auto.mam_u_siebie_zapisana_mas": "⚠️ I have stored a lot of fats or proteins waiting to be digested! Pay attention to the hidden spikes in dishes in about 3-4 hours - the pizza effect is in the air!",
  "auto.trend_leci_masz_solidny_l": "🎯 The trend is dropping! You have a solid load of active insulin in your body and not a bit of secured carbohydrates in your stomach. Be sure to eat about 15g of juice or glucose!",
  "auto.przeczucie_mi_mowi_ze_zbl": "⚠️ My gut feeling tells me that a pretty bad hypo is coming! Quickly eat some simple sugars so you don't completely crash.",
  "auto.bardzo_czerwone_swiatlo_u": "⚠️ Very red light for me - you're going down hard! Treat yourself to a sip of juice.",
  "auto.spadek_i_maly_zakres_koni": "⚠️ Drop and small range! Be sure to shift the gear higher, securing these jumps with the appropriate glucose!",
  "auto.powoli_wybiegamy_w_teren": "📈 Slowly we are venturing into the territory of high sugars. Find out where this is headed, I might not know everything about food to bring it back under control.",
  "auto.sklaniamy_sie_gwaltownie": "📈 We are leaning sharply against the doors of hyperglycemia, a small adjustment will give us a big boost of freshness for the next hour.",
  "auto.wydaje_mi_sie_ze_ostatnio": "📈 It seems to me that recently a few unmarked sweets must have slipped in... Expect a flight above the line.",
  "auto.piekna_chwila_homeostazy": "✨ A beautiful moment of homeostasis, really worth celebrating, and for such views on the screen, I try to make them always appear!",
  "auto.krok_po_kroku_i_mamy_idea": "✨ Step by step and we have the perfect moment of balance... Let's hope it continues like this for the rest of the day!",
  "auto.w_tej_minucie_mozna_powie": "✨ At this moment, one can only say bravo, little bull - it's ok, no unexpected troubles in my view!",
  "auto.zbyt_malo_danych_dla_glik": "Too little data for GlikoSense.",
  "raw.opor": "🚨 My estimates show you have a slight resistance (I was off by {{bias}} mg/dL low). Any stress or emotions?",
  "raw.wegle": "🚀 I warn you! You have a lot of carbs built up to eat ({{cob}}g), but no insulin coverage, and it's going up. Act!",
  "raw.utknal": "🚨 WARNING! Sugar is stuck high and not going down even with {{bolus}}u of insulin over 4 hours. You might want to check the infusion site, the cannula might be bent!",
  "raw.weather_hot": "🌡️ High ambient temperature ({{temp}}°C) was included in the data context, as heat often coincides with faster changes in readings.",
  "raw.weather_cold": "❄️ Low ambient temperature ({{temp}}°C) was included in the data context, as cold weather often coincides with slower shifts in readings."
};

const i18n = { 
    t: (key: string, options?: any) => { 
        let str = (options && options.defaultValue) ? options.defaultValue : key;
        
        // Match key starting with 'auto.' but maybe worker uses longer keys, so let's match the prefix.
        if (i18n.language && i18n.language.startsWith('en')) {
            const matchKey = Object.keys(workerDictEN).find(k => key.startsWith(k));
            if (matchKey) {
                str = workerDictEN[matchKey];
            }
        }

        if (options) {
            for (const k in options) {
                if (k !== 'defaultValue') {
                    str = str.replace(new RegExp('\\{\\{' + k + '\\}\\}', 'g'), String(options[k]))
                             .replace(new RegExp('\\{\\{0\\}\\}', 'g'), String(options[k])); // fallback
                }
            }
        }
        return str;
    }, 
    language: 'pl' 
};


export interface GlikoWorkerInput {
    logs: any[];
    force: boolean;
    mode: 'quick' | 'full';
    rules: any;
    datasetSizeFromStorage: number;
    lastTrainTime: number;
    language?: string;
    engineMode?: 'v3_lstm' | 'v5_ultra' | 'v4_tcn';
    resetUltraModel?: boolean;
}

function calculateActiveAtTime(targetTime: number, pastLogs: any[], rules: any) {
    let iob = 0, cob = 0, fastCobActive = 0, slowCobActive = 0, pob = 0, fob = 0;
    const pizzaMult = rules.pizzaEffectMultiplier || 1.0;
    const pkFast = rules.pkParams?.fastCarbDuration || 1.5;
    const pkNormal = rules.pkParams?.normalCarbDuration || 3.0;
    const pkSlow = rules.pkParams?.slowCarbDuration || 5.0;
    const pkInsulin = rules.pkParams?.insulinTau || 1.25;

    const cutoffTime = targetTime - (8 * 60 * 60 * 1000);
    
    const classifyMealGlycemia = (meal: any) => {
        const text = ((meal.description || meal.notes || meal.note || meal.nameValue || "") + " " + (meal.linkedMeal?.name || "")).toLowerCase();
        let isFastCarb = 0, isSlowCarb = 0;
        const fastKeywords = ["sok", "cukier", "glukoza", "glucose", i18n.t('auto.zel', { defaultValue: i18n.t('auto.zel', { defaultValue: i18n.t('auto.zel', { defaultValue: "żel" }) }) }), "dextro", i18n.t('auto.miod', { defaultValue: i18n.t('auto.miod', { defaultValue: i18n.t('auto.miod', { defaultValue: "miód" }) }) }), "honey", "cola", i18n.t('auto.slodkie', { defaultValue: i18n.t('auto.slodkie', { defaultValue: i18n.t('auto.slodkie', { defaultValue: "słodkie" }) }) }), i18n.t('auto.slodki', { defaultValue: i18n.t('auto.slodki', { defaultValue: i18n.t('auto.slodki', { defaultValue: "słodki" }) }) }), i18n.t('auto.zelki', { defaultValue: i18n.t('auto.zelki', { defaultValue: i18n.t('auto.zelki', { defaultValue: "żelki" }) }) }), "banan", i18n.t('auto.dzem', { defaultValue: i18n.t('auto.dzem', { defaultValue: i18n.t('auto.dzem', { defaultValue: "dżem" }) }) }), "sprite", "fanta", i18n.t('auto.oranzada', { defaultValue: i18n.t('auto.oranzada', { defaultValue: i18n.t('auto.oranzada', { defaultValue: "oranżada" }) }) }), "herbata z cukrem", "cukierki", "czekolada", "owoce", "juice"];
        const slowKeywords = ["pizza", "kebab", "burger", "ser", "cheese", "orzechy", i18n.t('auto.mieso', { defaultValue: i18n.t('auto.mieso', { defaultValue: i18n.t('auto.mieso', { defaultValue: "mięso" }) }) }), "meat", "pasta", "spaghetti", "makaron", "boczek", "frytki", i18n.t('auto.maslo', { defaultValue: i18n.t('auto.maslo', { defaultValue: i18n.t('auto.maslo', { defaultValue: "masło" }) }) }), i18n.t('auto.tluszcz', { defaultValue: i18n.t('auto.tluszcz', { defaultValue: i18n.t('auto.tluszcz', { defaultValue: "tłuszcz" }) }) }), i18n.t('auto.bialko', { defaultValue: i18n.t('auto.bialko', { defaultValue: i18n.t('auto.bialko', { defaultValue: "białko" }) }) }), i18n.t('auto.karkowka', { defaultValue: i18n.t('auto.karkowka', { defaultValue: i18n.t('auto.karkowka', { defaultValue: "karkówka" }) }) }), i18n.t('auto.kielbasa', { defaultValue: i18n.t('auto.kielbasa', { defaultValue: i18n.t('auto.kielbasa', { defaultValue: "kiełbasa" }) }) }), "nuts", "chocolate"];
        if (fastKeywords.some(kw => text.includes(kw))) isFastCarb = 1;
        if (slowKeywords.some(kw => text.includes(kw))) isSlowCarb = 1;
        const protein = meal.protein || meal.linkedMeal?.protein || 0;
        const fat = meal.fat || meal.linkedMeal?.fat || 0;
        const carbs = meal.value || meal.carbs || meal.linkedMeal?.carbs || 0;
        if (protein > 15 || fat > 12) isSlowCarb = 1;
        if (carbs > 0 && (fat + protein) / carbs > 0.8) isSlowCarb = 1;
        if (carbs > 15 && (fat + protein) < 3) isFastCarb = 1;
        return { isFastCarb, isSlowCarb };
    };

    for (let i = pastLogs.length - 1; i >= 0; i--) {
        const log = pastLogs[i];
        const logTime = log.timestamp || new Date(log.createdAt).getTime();
        
        if (logTime < cutoffTime) break;
        const diffMs = targetTime - logTime;
        if (diffMs < 0) continue; 
        
        const diffHours = diffMs / (1000 * 60 * 60);
        
        const insulin = log.type === 'bolus' ? log.value : (log.insulin || 0);
        if (insulin && diffHours < 5.0) { 
            const tau = pkInsulin;
            const remaining = (1 + diffHours / tau) * Math.exp(-diffHours / tau);
            const adjustedRemaining = Math.max(0, remaining - 0.05);
            iob += insulin * adjustedRemaining;
        }
        
        const carbs = log.type === 'meal' ? log.value : (log.linkedMeal?.carbs || log.carbs || 0);
        if (carbs) {
            const { isFastCarb, isSlowCarb } = classifyMealGlycemia(log);
            let carbDuration = pkNormal * pizzaMult;
            if (isFastCarb) carbDuration = pkFast;
            else if (isSlowCarb) carbDuration = pkSlow * pizzaMult;
            
            if (diffHours < carbDuration) {
                const remaining = Math.max(0, (1 - (diffHours / carbDuration)));
                cob += carbs * remaining;
                if (isFastCarb) fastCobActive += carbs * remaining;
                else if (isSlowCarb) slowCobActive += carbs * remaining;
            }
        }

        const protein = log.type === 'meal' ? (log.protein || 0) : (log.linkedMeal?.protein || 0);
        const protDuration = pkSlow * pizzaMult;
        if (protein && diffHours < protDuration) {
            // GlikoSense 4.1: Dwufazowy rozkład uwalniania białek (szczyt w 2-4h)
            const protProgress = diffHours / protDuration;
            const dualWaveFactor = protProgress < 0.3 ? (protProgress / 0.3) : Math.max(0, (1 - protProgress) / 0.7);
            pob += protein * (0.4 * Math.max(0, 1 - protProgress) + 0.6 * dualWaveFactor);
        }

        const fat = log.type === 'meal' ? (log.fat || 0) : (log.linkedMeal?.fat || 0);
        const fatDuration = (pkSlow + 2.5) * pizzaMult;
        if (fat && diffHours < fatDuration) {
            // GlikoSense 4.1: Opóźniony wyrzut glikemii z tłuszczów (tzw. Pizza Effect / WBT peak w 3-6h)
            const fatProgress = diffHours / fatDuration;
            const pizzaPeakFactor = Math.exp(-Math.pow((diffHours - 3.5) / 1.5, 2));
            fob += fat * (0.3 * Math.max(0, 1 - fatProgress) + 0.7 * pizzaPeakFactor);
        }
    }
    
    return { 
        iob: Math.max(0, iob), cob: Math.max(0, cob), fastCobActive: Math.max(0, fastCobActive),
        slowCobActive: Math.max(0, slowCobActive), pob: Math.max(0, pob), fob: Math.max(0, fob)
    };
}

const physiologicalNormalize = (inputs: number[]): number[] => {
  const [
    bg = 120, trend = 0, acc = 0, cob = 0, fastCobActive = 0, slowCobActive = 0, iob = 0,
    timeSin = 0, timeCos = 0, pob = 0, fob = 0, isWeekend = 0, sinceMeal = 1440, sinceBolus = 1440, iobCobRatio = 0,
    roc15 = 0, roc30 = 0, sd30 = 0, bolusOffset = 0, temp = 20
  ] = inputs;

  const clamp = (val: number, min: number, max: number) => Math.max(min, Math.min(max, val));

  return [
    (clamp(bg, 40, 450) - 40) / 410,
    (clamp(trend, -15, 15) + 15) / 30,
    (clamp(acc, -5, 5) + 5) / 10,
    clamp(cob, 0, 150) / 150,
    clamp(fastCobActive, 0, 150) / 150,
    clamp(slowCobActive, 0, 150) / 150,
    clamp(iob, 0, 30) / 30,
    (clamp(timeSin, -1, 1) + 1) / 2,
    (clamp(timeCos, -1, 1) + 1) / 2,
    clamp(pob, 0, 100) / 100,
    clamp(fob, 0, 100) / 100,
    clamp(isWeekend, 0, 1),
    clamp(sinceMeal, 0, 1440) / 1440,
    clamp(sinceBolus, 0, 1440) / 1440,
    clamp(iobCobRatio, 0, 10) / 10,
    (clamp(roc15, -40, 40) + 40) / 80,
    (clamp(roc30, -80, 80) + 80) / 160,
    clamp(sd30, 0, 50) / 50,
    (clamp(bolusOffset, -120, 120) + 120) / 240,
    (clamp(temp, -10, 40) + 10) / 50
  ];
};

const generateSyntheticPhysiologyLSTM = (steps: number = 6) => {
  const synthetic: any[] = [];
  for (let s = 0; s < 150; s++) {
    const sequence = [];
    const bgStart = 80 + Math.random() * 220;
    const iobStart = Math.random() * 8;
    const cobStart = Math.random() * 60;
    let currentBg = bgStart;

    for(let t = steps - 1; t >= 0; t--) {
        const effectiveT = Math.min(t, 6);
        const bg = currentBg + (Math.random() * 4 - 2); 
        const iob = Math.max(0, iobStart - (effectiveT * 0.1));
        const cob = Math.max(0, cobStart - (effectiveT * 1.0));
        const fastCob = Math.random() > 0.5 ? cob * 0.8 : 0;
        const slowCob = cob - fastCob;
        const sinceMeal = cob > 0 ? 30 + Math.random() * 180 : 1440;
        const sinceBolus = iob > 0 ? 30 + Math.random() * 240 : 1440;
        const trend = (cob * 0.5) - (iob * 15.0); 
        const acc = 0;
        const pob = Math.random() * 30;
        const fob = Math.random() * 30;
        const ratio = (iob + 0.1) / (cob + 0.1);
        const roc15 = trend * 3;
        const roc30 = trend * 6;
        const sd30 = Math.random() * 10;
        const bolusOffset = sinceBolus - sinceMeal;
        const temp = 20;

        const inputs = [bg, trend, acc, cob, fastCob, slowCob, iob, 0, 0, pob, fob, 0, sinceMeal, sinceBolus, ratio, roc15, roc30, sd30, bolusOffset, temp];
        sequence.push(physiologicalNormalize(inputs));
    }

    const output = [
      (currentBg + (cobStart * 0.2) - (iobStart * 1.5)) / 400, 
      (currentBg + (cobStart * 0.4) - (iobStart * 3.0)) / 400,  
      (currentBg + (cobStart * 0.6) - (iobStart * 4.5)) / 400, 
      (currentBg + (cobStart * 0.8) - (iobStart * 6.0)) / 400, 
      (currentBg + (cobStart * 1.0) - (iobStart * 7.5)) / 400, 
      (currentBg + (cobStart * 0.8) - (iobStart * 6.0)) / 400, 
      (currentBg + (cobStart * 0.6) - (iobStart * 4.5)) / 400,  
      (currentBg + (cobStart * 0.4) - (iobStart * 3.0)) / 400  
    ];
    synthetic.push({ inputs: sequence, output });
  }
  return synthetic;
};

const REPLAY_DB_NAME = 'glikosense-replay-db';
const REPLAY_STORE_NAME = 'buffers';
const REPLAY_KEY_ULTRA = 'ultra_v2';

type ReplaySample = { inputs: number[][]; output: number[]; dayKey?: string };

const openReplayDb = (): Promise<IDBDatabase> => new Promise((resolve, reject) => {
  if (typeof indexedDB === 'undefined') {
    reject(new Error('IndexedDB unavailable'));
    return;
  }
  const req = indexedDB.open(REPLAY_DB_NAME, 1);
  req.onupgradeneeded = () => {
    const db = req.result;
    if (!db.objectStoreNames.contains(REPLAY_STORE_NAME)) {
      db.createObjectStore(REPLAY_STORE_NAME);
    }
  };
  req.onsuccess = () => resolve(req.result);
  req.onerror = () => reject(req.error);
});

const loadReplayBuffer = async (key: string): Promise<ReplaySample[]> => {
  try {
    const db = await openReplayDb();
    return await new Promise((resolve) => {
      const tx = db.transaction(REPLAY_STORE_NAME, 'readonly');
      const req = tx.objectStore(REPLAY_STORE_NAME).get(key);
      req.onsuccess = () => {
        db.close();
        resolve(Array.isArray(req.result) ? req.result : []);
      };
      req.onerror = () => {
        db.close();
        resolve([]);
      };
    });
  } catch {
    return [];
  }
};

const saveReplayBuffer = async (key: string, items: ReplaySample[]): Promise<void> => {
  try {
    const db = await openReplayDb();
    await new Promise<void>((resolve) => {
      const tx = db.transaction(REPLAY_STORE_NAME, 'readwrite');
      tx.objectStore(REPLAY_STORE_NAME).put(items, key);
      tx.oncomplete = () => { db.close(); resolve(); };
      tx.onerror = () => { db.close(); resolve(); };
    });
  } catch {}
};

const classifyUltraSample = (d: any): 'calm' | 'low' | 'high' => {
  const lastInput = d?.inputs?.[d.inputs.length - 1];
  const baseBg = (lastInput?.[0] ?? 0.3) * 400;
  const out: number[] = Array.isArray(d?.output) ? d.output : [];
  let minBg = baseBg;
  let maxBg = baseBg;
  for (let k = 0; k < out.length; k++) {
    const projected = baseBg + out[k] * 200;
    if (projected < minBg) minBg = projected;
    if (projected > maxBg) maxBg = projected;
  }
  if (minBg < 80) return 'low';
  if (maxBg > 175) return 'high';
  return 'calm';
};

const pickStratified = (pool: ReplaySample[], cap: number): ReplaySample[] => {
  if (pool.length <= cap) return pool;
  const stride = pool.length / cap;
  return Array.from({ length: cap }, (_, i) => pool[Math.floor(i * stride)]);
};

const updateStratifiedReplayBuffer = (prev: ReplaySample[], incoming: ReplaySample[]): ReplaySample[] => {
  const limits: Record<'calm' | 'low' | 'high', number> = { calm: 14, low: 11, high: 11 };
  const result: ReplaySample[] = [];
  for (const stratum of ['calm', 'low', 'high'] as const) {
    const cap = limits[stratum];
    const oldItems = prev.filter((s) => classifyUltraSample(s) === stratum);
    const newItems = incoming.filter((s) => classifyUltraSample(s) === stratum);
    const keepOld = Math.min(oldItems.length, Math.floor(cap * 0.5));
    const selectedOld = keepOld > 0 ? pickStratified(oldItems, keepOld) : [];
    const selectedNew = pickStratified(newItems, cap - selectedOld.length);
    result.push(...selectedOld, ...selectedNew);
  }
  return result.slice(0, 36).map((s) => ({
    inputs: s.inputs,
    output: s.output,
    ...(s.dayKey ? { dayKey: s.dayKey } : {}),
  }));
};

let _cachedModel: tf.LayersModel | null = null;
let _cachedModelType: string | null = null;
let isModelLoaded = false;

self.onmessage = async (e: MessageEvent<GlikoWorkerInput>) => {
  const { logs, force, mode, rules, datasetSizeFromStorage, lastTrainTime, language, engineMode = 'v3_lstm', resetUltraModel } = e.data;
    if (language) i18n.language = language;

    if (resetUltraModel) {
      try {
        await tf.io.removeModel('indexeddb://glikosense-ultra-v2');
      } catch {}
      try {
        await saveReplayBuffer(REPLAY_KEY_ULTRA, []);
      } catch {}
      if (_cachedModelType === 'v5_ultra') {
        _cachedModel = null;
        _cachedModelType = null;
        isModelLoaded = false;
      }
    }

  try {
    if (!logs || logs.length < 3) {
      self.postMessage({ type: 'result', payload: { predictedNextHour: 0, predictedNext2Hours: 0, riskOfHypo: false, insights: [i18n.t('auto.zbyt_malo_danych_dla_glikosens', { defaultValue: i18n.t('auto.zbyt_malo_danych_dla_glik', { defaultValue: i18n.t('auto.zbyt_malo_danych_dla_glik', { defaultValue: "Zbyt mało danych dla GlikoSense." }) }) })], accuracy: 0, analyzedPeriod: mode === 'quick' ? 'Ostatnie 4h' : 'Ostatnie 14 dni', engineMode, engineStatus: 'classic_lstm' } });
      return;
    }

    try {
      await tf.setBackend('cpu');
      await tf.ready();
    } catch (e) {
      console.warn("TF Worker backend set warning:", e);
    }
    const activeBackend = tf.getBackend() || 'cpu';
    self.postMessage({ type: 'storage_update', key: 'glikosense_active_backend', value: activeBackend });

    const now = Date.now();
    const cutoffTime = mode === 'quick' 
      ? Date.now() - (36 * 60 * 60 * 1000) 
      : Date.now() - (14 * 24 * 60 * 60 * 1000);
    
    let logsToAnalyze = logs.filter(l => (l.timestamp || new Date(l.createdAt).getTime()) >= cutoffTime);
    if (logsToAnalyze.filter(l => l.type === 'glucose').length < 5) {
      logsToAnalyze = logs.filter(l => l.type === 'glucose').slice(-20);
    }
    if (logsToAnalyze.length < 5) logsToAnalyze = logs.slice(0, 20);

    let sorted = [...logsToAnalyze].sort((a,b) => (a.timestamp || new Date(a.createdAt).getTime()) - (b.timestamp || new Date(b.createdAt).getTime()));
    if (mode === 'full' && sorted.length > 1500) {
      sorted = sorted.slice(-1500);
      logsToAnalyze = sorted;
    }
    const glucoseLogsOrig = sorted.filter(l => l.type === 'glucose' || l.bg);
    
    const glucoseCount = glucoseLogsOrig.length;
    const totalGlucoseCount = logs.filter(l => l.type === 'glucose' || l.bg).length;
    const requestedEngine = engineMode === 'v4_tcn' ? 'v5_ultra' : engineMode;
    const isColdStartGuardrail = requestedEngine === 'v5_ultra' && totalGlucoseCount < 300;
    const activeTopology: 'v3_lstm' | 'v5_ultra' = isColdStartGuardrail
      ? 'v3_lstm'
      : (requestedEngine as 'v3_lstm' | 'v5_ultra');
    const engineStatus = requestedEngine === 'v5_ultra'
      ? (isColdStartGuardrail ? 'ultra_calibrating' : 'ready_ultra')
      : 'classic_lstm';
    
    // HEURISTIC INSIGHTS
    let insights: string[] = [];
    const discoveredRules = { ...rules };
    const PATTERN_TTL_MS = 14 * 24 * 60 * 60 * 1000;
    const prevPatternMeta: Record<string, { lastSeenAt: number; count: number }> = { ...(rules.patternMeta || {}) };
    const nextPatternMeta: Record<string, { lastSeenAt: number; count: number }> = { ...prevPatternMeta };
    const detectedPatterns = new Set<string>();
    const markPattern = (key: string) => {
      detectedPatterns.add(key);
      const prev = prevPatternMeta[key];
      const shouldIncrement = mode === 'full' || !prev;
      nextPatternMeta[key] = {
        lastSeenAt: now,
        count: shouldIncrement ? ((prev?.count || 0) + 1) : (prev?.count || 1)
      };
    };
    const mealPatterns: { [key: string]: { spikes: number, count: number, totalCorrections?: number, totalReturnTime?: number, totalMaxBg?: number } } = {};
    const timeBlocks = {
      morning: { label: 'Poranek', starts: 6, ends: 11, sensitivity: 0, count: 0, drops: [] as number[] },
      afternoon: { label: i18n.t('auto.popoludnie', { defaultValue: i18n.t('auto.popoludnie', { defaultValue: i18n.t('auto.popoludnie', { defaultValue: "Popołudnie" }) }) }), starts: 11, ends: 17, sensitivity: 0, count: 0, drops: [] as number[] },
      evening: { label: i18n.t('auto.wieczor', { defaultValue: i18n.t('auto.wieczor', { defaultValue: i18n.t('auto.wieczor', { defaultValue: "Wieczór" }) }) }), starts: 17, ends: 23, sensitivity: 0, count: 0, drops: [] as number[] },
      night: { label: 'Noc', starts: 23, ends: 6, sensitivity: 0, count: 0, drops: [] as number[] }
    };

    const allMeals = logs.filter(l => l.type === 'meal' || (l.type === 'bolus' && l.linkedMeal?.carbs));
    const allBoluses = logs.filter(l => l.type === 'bolus' || l.type === 'insulin');
    const allGlucose = logs.filter(l => l.type === 'glucose' || l.bg).sort((a,b) => (a.timestamp || new Date(a.createdAt).getTime()) - (b.timestamp || new Date(b.createdAt).getTime()));
    
    allBoluses.forEach(b => {
      const bTime = b.timestamp || new Date(b.createdAt).getTime();
      const bHour = new Date(bTime).getHours();
      const bVal = b.value || b.insulin || 0;
      if (bVal <= 0) return;
      const targetSugar = allGlucose.find(g => {
        const gt = g.timestamp || new Date(g.createdAt).getTime();
        return gt > bTime + 110*60*1000 && gt < bTime + 190*60*1000;
      });
      const startSugar = allGlucose.find(g => {
        const gt = g.timestamp || new Date(g.createdAt).getTime();
        return gt > bTime - 15*60*1000 && gt < bTime + 15*60*1000;
      });
      if (targetSugar && startSugar) {
        const drop = (startSugar.value || startSugar.bg) - (targetSugar.value || targetSugar.bg);
        const block = Object.values(timeBlocks).find(tb => tb.starts <= tb.ends ? (bHour >= tb.starts && bHour < tb.ends) : (bHour >= tb.starts || bHour < tb.ends));
        if (block) block.drops.push(drop / bVal);
      }
    });

    Object.values(timeBlocks).forEach(tb => {
      if (tb.drops.length > 0) {
        tb.sensitivity = tb.drops.reduce((a, b) => a + b, 0) / tb.drops.length;
        tb.count = tb.drops.length;
      }
    });

    if (Object.values(timeBlocks).some(tb => tb.count > 0)) {
        const mostSensitive = Object.values(timeBlocks).reduce((prev, current) => (prev.sensitivity > current.sensitivity) ? prev : current);
        const leastSensitive = Object.values(timeBlocks).reduce((prev, current) => (prev.sensitivity < current.sensitivity && current.count > 0) ? prev : current);

        if (mostSensitive.count > 1 && leastSensitive.count > 1 && mostSensitive !== leastSensitive) {
          const ratio = mostSensitive.sensitivity / (leastSensitive.sensitivity || 1);
          if (ratio > 1.4) {
            insights.push(`🕰️ Pora dnia ma znaczenie. Na podstawie ostatnich dni widzę, że w fazie "${mostSensitive.label}" Twoja wrażliwość na insulinę jest o ${Math.round((ratio-1)*100)}% wyższa niż w fazie "${leastSensitive.label}". Pamiętaj o tym dobierając dawki!`);
          }
        }
    }

    const isSpecificMealName = (name: string): boolean => {
      if (!name || typeof name !== 'string') return false;
      const clean = name.trim().toLowerCase();
      if (clean.length < 3) return false;

      const genericPhrases = [
        "kalkulator bolusa", "bolus kalkulator", "kalkulator", "calculator",
        "posiłek", "posilek", "meal", "obiad", "śniadanie", "sniadanie",
        "kolacja", "przekąska", "przekaska", "breakfast", "lunch", "dinner",
        "snack", "korekta", "bolus", "jedzenie", "food", "brak opisu", "posiłek ai", "posilek ai"
      ];
      if (genericPhrases.includes(clean)) return false;

      const genericWords = [
        "kalkulator", "calculator", "korekta", "bolus", "dane z kalkulatora"
      ];
      
      const words = clean.split(/[\s,.:;_\-\(\)]+/).filter(Boolean);
      const nonGenericWords = words.filter(w => !genericWords.includes(w) && !/^\d+([\.,]\d+)?\s*(ww|wbt|g|j|j\.)?$/i.test(w));
      
      if (nonGenericWords.length === 0) return false;
      return true;
    };

    allMeals.forEach(m => {
      const mealTime = m.timestamp || new Date(m.createdAt).getTime();
      let mealName = m.note || m.name || m.description || m.linkedMeal?.name;
      if (!mealName && Array.isArray(m.linkedMeal?.items) && m.linkedMeal.items.length > 0) {
        mealName = m.linkedMeal.items.map((i: any) => i.name).filter(Boolean).join(", ");
      }
      if (!mealName && Array.isArray(m.products) && m.products.length > 0) {
        mealName = m.products.map((p: any) => p.name).filter(Boolean).join(", ");
      }

      if (!mealName || !isSpecificMealName(mealName)) return;
      const postMealBg = allGlucose.filter(g => {
        const gt = g.timestamp || new Date(g.createdAt).getTime();
        return gt > mealTime + 45*60*1000 && gt < mealTime + 180*60*1000;
      });
      if (postMealBg.length > 0) {
        const maxBg = Math.max(...postMealBg.map(g => g.value || g.bg));
        if (!mealPatterns[mealName]) mealPatterns[mealName] = { spikes: 0, count: 0, totalCorrections: 0, totalReturnTime: 0, totalMaxBg: 0 };
        mealPatterns[mealName].count++;
        mealPatterns[mealName].totalMaxBg = (mealPatterns[mealName].totalMaxBg || 0) + maxBg;
        if (maxBg > 180) mealPatterns[mealName].spikes++;
        
        if (activeTopology === 'v5_ultra') {
            const mealEnd = mealTime + 4 * 60 * 60 * 1000;
            const postBoluses = allBoluses.filter(b => {
                const bt = b.timestamp || new Date(b.createdAt).getTime();
                return bt > mealTime + 45 * 60 * 1000 && bt < mealEnd;
            });
            mealPatterns[mealName].totalCorrections! += postBoluses.length;
            
            if (maxBg > 140) {
                const peakLog = postMealBg.find(g => (g.value || g.bg) === maxBg);
                if (peakLog) {
                    const peakTime = peakLog.timestamp || new Date(peakLog.createdAt).getTime();
                    const normalizationLog = allGlucose.find(g => {
                        const gt = g.timestamp || new Date(g.createdAt).getTime();
                        return gt > peakTime && gt < mealEnd && (g.value || g.bg) <= 140;
                    });
                    if (normalizationLog) {
                        const normTime = normalizationLog.timestamp || new Date(normalizationLog.createdAt).getTime();
                        mealPatterns[mealName].totalReturnTime! += (normTime - mealTime) / 60000;
                    }
                }
            }
        }
      }
    });

    const problematicMeals = Object.entries(mealPatterns).filter(([_, stats]) => stats.spikes > 0 && (stats.spikes / stats.count) >= 0.5);
    if (problematicMeals.length > 0) {
        problematicMeals.sort((a,b) => (b[1].spikes/b[1].count) - (a[1].spikes/a[1].count));
        const mealNames = problematicMeals.slice(0, 2).map(([name]) => name).join(", ");
        
        const isEn = i18n.language && i18n.language.startsWith('en');
        let insightMsg = isEn 
            ? `🧠 From my 14-day observations: meals like: ${mealNames} repeated with higher sugar levels afterwards. You might consider an earlier bolus here.`
            : `🧠 Z moich obserwacji z 14 dni: pozycje takie jak: ${mealNames} powtarzały się z wyższymi poziomami cukru potem. Możesz tu rozważyć wcześniejszy bolus.`;
        
        if (activeTopology === 'v5_ultra') {
            const [wName, wStats] = problematicMeals[0];
            const avgCorrections = Math.round((wStats.totalCorrections! / wStats.count) * 10) / 10;
            const avgReturnTime = Math.round(wStats.totalReturnTime! / wStats.count);
            if (avgCorrections > 0 || avgReturnTime > 0) {
                if (isEn) {
                    insightMsg += ` GlikoSense Ultra detected that after "${wName}" you add an average of ${avgCorrections} correction(s), and sugar returns to normal (140) after approx. ${avgReturnTime > 0 ? avgReturnTime + ' min' : 'a long time'}.`;
                } else {
                    insightMsg += ` GlikoSense Ultra wykryło, że po "${wName}" dokładasz średnio ${avgCorrections} korekt(y), a cukier wraca do normy (140) po ok. ${avgReturnTime > 0 ? avgReturnTime + ' min' : 'długim czasie'}.`;
                }
            }
        }
        insights.push(insightMsg);
    }

    // --- AKTYWNE ODKRYWANIE WZORCÓW I REGUŁ METABOLICZNYCH ---
    // 1. Zjawisko Brzasku (Dawn Phenomenon)
    const morningDawnRises: number[] = [];
    const uniqueDays = new Set(allGlucose.map(g => new Date(g.timestamp || new Date(g.createdAt).getTime()).toDateString()));
    uniqueDays.forEach(dayStr => {
      const dayStart = new Date(dayStr).getTime();
      const morningLogs = allGlucose.filter(g => {
        const t = g.timestamp || new Date(g.createdAt).getTime();
        const hour = new Date(t).getHours();
        return hour >= 5 && hour < 9;
      });
      if (morningLogs.length >= 2) {
        const first = morningLogs[0].value || morningLogs[0].bg;
        const last = morningLogs[morningLogs.length - 1].value || morningLogs[morningLogs.length - 1].bg;
        if (last - first >= 12) {
          const hasEarlyMeal = allMeals.some(m => {
            const mt = m.timestamp || new Date(m.createdAt).getTime();
            return mt >= dayStart + 4 * 3600000 && mt <= dayStart + 9 * 3600000;
          });
          if (!hasEarlyMeal) morningDawnRises.push(last - first);
        }
      }
    });
    if (morningDawnRises.length >= 1) {
      discoveredRules.dawnPhenomenonEnabled = true;
      markPattern('dawn');
    }

    // 2. Efekt Somogyi (Odbicie po hipoglikemii)
    for (let i = 0; i < allGlucose.length - 1; i++) {
      const g = allGlucose[i];
      const val = g.value || g.bg;
      if (val < 70) {
        const t = g.timestamp || new Date(g.createdAt).getTime();
        const postHypo = allGlucose.filter(post => {
          const pt = post.timestamp || new Date(post.createdAt).getTime();
          return pt > t && pt <= t + 2.5 * 3600000;
        });
        if (postHypo.some(p => (p.value || p.bg) >= 170)) {
          discoveredRules.somogyiEnabled = true;
          markPattern('somogyi');
          break;
        }
      }
    }

    // 3. Efekt Pizzy / FPU (Tłuszcze & Białka)
    const hasFatProteinMeal = allMeals.some(m => {
      const desc = (m.description || m.note || m.name || m.linkedMeal?.name || "").toLowerCase();
      const f = m.fat || m.linkedMeal?.fat || 0;
      const p = m.protein || m.linkedMeal?.protein || 0;
      return f > 10 || p > 15 || ["pizza", "kebab", "burger", "ser", "frytki", "orzechy", "mięso", "mieso", "makaron"].some(kw => desc.includes(kw));
    });
    if (hasFatProteinMeal) {
      discoveredRules.pizzaEffectMultiplier = 1.2;
      markPattern('pizza');
    }

    // 4. Opóźniony Spadek Powysiłkowy
    const hasExercise = logs.some(l => {
      const desc = (l.description || l.note || l.name || "").toLowerCase();
      return l.activity || ["trening", "spacer", "sport", "bieg", "rower", "siłownia", "basen", "marsz"].some(kw => desc.includes(kw));
    });
    if (hasExercise) {
      discoveredRules.delayedExerciseEnabled = true;
      markPattern('exercise');
      insights.push(`🏃 Opóźniony Spadek Powysiłkowy: Wykryto odnotowaną aktywność fizyczną. Pamiętaj, że zwiększona wrażliwość po treningu utrzymuje się przez 6 do 12 godzin – zwróć uwagę na bazę nocną.`);
    }

    // 5. Bezwładność Weekendowa i Zmienność Dniowa
    let weekendSum = 0, weekendCount = 0, weekdaySum = 0, weekdayCount = 0;
    let weekdayMorningValues: number[] = [];
    allGlucose.forEach(g => {
      const d = new Date(g.timestamp || new Date(g.createdAt).getTime());
      const val = g.value || g.bg;
      if (d.getDay() === 0 || d.getDay() === 6) {
        weekendSum += val;
        weekendCount++;
      } else {
        weekdaySum += val;
        weekdayCount++;
        if (d.getHours() >= 6 && d.getHours() < 11) {
          weekdayMorningValues.push(val);
        }
      }
    });
    if (weekendCount >= 5 && weekdayCount >= 10) {
      const weekendAvg = weekendSum / weekendCount;
      const weekdayAvg = weekdaySum / weekdayCount;
      if (Math.abs(weekendAvg - weekdayAvg) > 10) {
        discoveredRules.weekendInertiaEnabled = true;
        markPattern('weekend');
        if (weekendAvg > weekdayAvg) {
          insights.push(`🏖️ Bezwładność Weekendowa: Twoja średnia glikemia w weekendy (${Math.round(weekendAvg)} mg/dL) jest wyższa niż w dni robocze (${Math.round(weekdayAvg)} mg/dL). Wskazuje to na opóźnione wchłanianie poranne lub inny rytm snu.`);
        } else {
          insights.push(`🏖️ Bezwładność Weekendowa: W weekendy wykazujesz o 15-25% większą wrażliwość na insulinę (${Math.round(weekendAvg)} mg/dL vs ${Math.round(weekdayAvg)} mg/dL w tygodniu).`);
        }
      }
    }

    if (weekdayMorningValues.length >= 10) {
      const mean = weekdayMorningValues.reduce((a,b) => a+b, 0) / weekdayMorningValues.length;
      const variance = weekdayMorningValues.reduce((a,b) => a + Math.pow(b - mean, 2), 0) / weekdayMorningValues.length;
      const stdDev = Math.sqrt(variance);
      if (stdDev / mean > 0.28) {
        discoveredRules.stressSensitivityEnabled = true;
        markPattern('stress');
        insights.push(`⚡ Wrażliwość Cykliczna (Stres/Rytm): Wykryto znaczne wahania porannej glikemii w dni robocze (zmienność ${Math.round((stdDev/mean)*100)}%). Może to wynikać ze zmiennego poziomu porannego kortyzolu i stresu.`);
      }
    }

    if (mode === 'full') {
      const expireIfStale = (key: string, clearFn: () => void) => {
        if (detectedPatterns.has(key)) return;
        const lastSeenAt = prevPatternMeta[key]?.lastSeenAt;
        if (!lastSeenAt || now - lastSeenAt > PATTERN_TTL_MS) {
          clearFn();
          delete nextPatternMeta[key];
        }
      };
      expireIfStale('dawn', () => { discoveredRules.dawnPhenomenonEnabled = false; });
      expireIfStale('somogyi', () => { discoveredRules.somogyiEnabled = false; });
      expireIfStale('pizza', () => { discoveredRules.pizzaEffectMultiplier = 1.0; });
      expireIfStale('exercise', () => { discoveredRules.delayedExerciseEnabled = false; });
      expireIfStale('weekend', () => { discoveredRules.weekendInertiaEnabled = false; });
      expireIfStale('stress', () => { discoveredRules.stressSensitivityEnabled = false; });
    }
    discoveredRules.patternMeta = nextPatternMeta;

    if (glucoseLogsOrig.length < 5) {
      self.postMessage({ type: 'result', payload: { predictedNextHour: 0, predictedNext2Hours: 0, riskOfHypo: false, insights: [...insights, i18n.t('auto.czekam_na_wiecej_odczytow_glik', { defaultValue: i18n.t('auto.czekam_na_wiecej_odczytow', { defaultValue: i18n.t('auto.czekam_na_wiecej_odczytow', { defaultValue: "Czekam na więcej odczytów glikemii..." }) }) })], accuracy: 0, analyzedPeriod: mode === 'quick' ? 'Ostatnie 4h' : 'Ostatnie 14 dni' } });
      return;
    }
    
    const resampledGlucose: { timestamp: number, value: number, trend: number, isRealCgm?: boolean }[] = [];
    let startTime = glucoseLogsOrig[0].timestamp || new Date(glucoseLogsOrig[0].createdAt).getTime();
    if (startTime < cutoffTime) startTime = cutoffTime;
    const endTime = glucoseLogsOrig[glucoseLogsOrig.length - 1].timestamp || new Date(glucoseLogsOrig[glucoseLogsOrig.length - 1].createdAt).getTime();
    const stepMs = 5 * 60 * 1000;

    let origIdx = 0;
    for (let t = startTime; t <= endTime; t += stepMs) {
      while (origIdx < glucoseLogsOrig.length - 1 && (glucoseLogsOrig[origIdx + 1].timestamp || new Date(glucoseLogsOrig[origIdx + 1].createdAt).getTime()) <= t) origIdx++;
      const before = glucoseLogsOrig[origIdx];
      const beforeTime = before.timestamp || new Date(before.createdAt).getTime();
      if (t < beforeTime) { t = beforeTime - stepMs; continue; }
      const after = (origIdx < glucoseLogsOrig.length - 1) ? glucoseLogsOrig[origIdx + 1] : null;

      if (before && after) {
        const t1 = beforeTime, t2 = after.timestamp || new Date(after.createdAt).getTime();
        const v1 = before.value || before.bg, v2 = after.value || after.bg;
        const gapMs = Math.min(Math.abs(t - t1), Math.abs(t2 - t));
        resampledGlucose.push({ timestamp: t, value: v1 + (v2 - v1) * ((t - t1) / (t2 - t1)), trend: 0, isRealCgm: gapMs <= 25 * 60 * 1000 });
      } else if (before) {
        const gapMs = Math.abs(t - beforeTime);
        resampledGlucose.push({ timestamp: t, value: before.value || before.bg, trend: 0, isRealCgm: gapMs <= 25 * 60 * 1000 });
      }
      const maxGridPoints = mode === 'full' ? 4032 : 2016;
      if (resampledGlucose.length > maxGridPoints) break;
    }
    
    if (resampledGlucose.length === 0) {
      self.postMessage({ type: 'result', payload: { predictedNextHour: 0, predictedNext2Hours: 0, riskOfHypo: false, insights: [i18n.t('auto.zbyt_malo_poprawnych_danych_gl', { defaultValue: i18n.t('auto.zbyt_malo_poprawnych_dany', { defaultValue: i18n.t('auto.zbyt_malo_poprawnych_dany', { defaultValue: "Zbyt mało poprawnych danych glikemii po przetworzeniu." }) }) })], accuracy: 0 } });
      return;
    }

    const rawGridBg = new Float32Array(resampledGlucose.length);
    for (let ri = 0; ri < resampledGlucose.length; ri++) {
      rawGridBg[ri] = resampledGlucose[ri].value;
    }

    let smoothedValue = resampledGlucose[0].value;
    const alpha = 0.4;
    resampledGlucose.forEach((p, idx) => {
      smoothedValue = (p.value * alpha) + (smoothedValue * (1 - alpha));
      p.value = smoothedValue;
      if (idx > 0) p.trend = p.value - resampledGlucose[idx-1].value;
    });
    
    const dataset = [];
    const treatmentLogs = sorted.filter(l =>
      l.type === 'meal' ||
      l.type === 'carbs' ||
      l.type === 'bolus' ||
      l.type === 'insulin' ||
      l.type === 'activity' ||
      l.type === 'exercise' ||
      l.type === 'training'
    );

    // BASAL-TEST (Nocny asystent bazy)
    if (activeTopology === 'v5_ultra' && resampledGlucose.length > 50) {
      const isEn = i18n.language && i18n.language.startsWith('en');
      let nightDriftCount = 0;
      let totalNightDrift = 0;

      for(let i=12; i<resampledGlucose.length; i++) {
         const p = resampledGlucose[i];
         const date = new Date(p.timestamp);
         const hour = date.getHours();
         if (hour >= 2 && hour < 5) {
            // Relies on calculateActiveAtTime, checking if no active carbs/bolus
            const { iob, cob } = calculateActiveAtTime(p.timestamp, treatmentLogs, rules);
            if (cob < 1 && iob < 0.2) {
               totalNightDrift += p.trend;
               nightDriftCount++;
            }
         }
      }
      if (nightDriftCount > 36) { // at least 3 hours of clean night data
         const avgDriftPerHour = (totalNightDrift / nightDriftCount) * 12; // 12 steps of 5 min = 1 hour
         if (avgDriftPerHour > 15) {
            insights.push(isEn ? `🌙 Nighttime observation (2:00–5:00): Baseline readings tend to drift UP (+${Math.round(avgDriftPerHour)} mg/dL/h) with low IOB/COB. Worth noting for your next review.` : `🌙 Obserwacja nocna (2:00–5:00): Krzywa odczytów ma tendencję wzrostową (+${Math.round(avgDriftPerHour)} mg/dL/h) przy niskim IOB/COB — warto odnotować ten wzorzec do omówienia na wizycie.`);
         } else if (avgDriftPerHour < -15) {
            insights.push(isEn ? `🌙 Nighttime observation (2:00–5:00): Baseline readings tend to drift DOWN (${Math.round(avgDriftPerHour)} mg/dL/h) with low IOB/COB. Worth noting for your next review.` : `🌙 Obserwacja nocna (2:00–5:00): Krzywa odczytów ma tendencję spadkową (${Math.round(avgDriftPerHour)} mg/dL/h) przy niskim IOB/COB — warto odnotować ten wzorzec do omówienia na wizycie.`);
         }
      }
    }
    
    // --- DEEP PHARMACOKINETIC ENCODER (SELF-LEARNING) ---
    if (mode === 'full' && resampledGlucose.length > 50 && treatmentLogs.length > 0) {
        const pkCandidates = [
            { label: "Bardzo szybki", fastCarbDuration: 1.0, normalCarbDuration: 2.0, slowCarbDuration: 4.0, insulinTau: 1.0 },
            { label: "Szybki", fastCarbDuration: 1.2, normalCarbDuration: 2.5, slowCarbDuration: 4.5, insulinTau: 1.15 },
            { label: "Standardowy", fastCarbDuration: 1.5, normalCarbDuration: 3.0, slowCarbDuration: 5.0, insulinTau: 1.25 },
            { label: "Wolny", fastCarbDuration: 1.8, normalCarbDuration: 3.5, slowCarbDuration: 6.0, insulinTau: 1.35 },
            { label: "Bardzo wolny", fastCarbDuration: 2.0, normalCarbDuration: 4.0, slowCarbDuration: 7.0, insulinTau: 1.5 },
        ];
        let bestParams = rules.pkParams || pkCandidates[2];
        let bestScore = Infinity;
        const evalPoints = resampledGlucose.slice(-400); // Ostatnie kilkanaście/dziesiąt godzin do ewaluacji

        for (const cand of pkCandidates) {
            let errorSum = 0;
            const testRules = { ...rules, pkParams: cand };
            let treatIdx = 0;
            for (let i = 5; i < evalPoints.length; i++) {
                const cur = evalPoints[i];
                while (treatIdx < treatmentLogs.length && (treatmentLogs[treatIdx].timestamp || new Date(treatmentLogs[treatIdx].createdAt).getTime()) <= cur.timestamp) treatIdx++;
                const relLogs = treatmentLogs.slice(0, treatIdx);
                const { iob, cob } = calculateActiveAtTime(cur.timestamp, relLogs, testRules);
                const expectedTrend = (cob * 0.4) - (iob * 15.0); // Uproszczona fizjologia (Heurystyka)
                errorSum += Math.abs(expectedTrend - cur.trend);
            }
            if (errorSum < bestScore) {
                bestScore = errorSum;
                bestParams = cand;
            }
        }
        rules.pkParams = bestParams; // Użyj wyuczonych wag do generowania wejść dla LSTM

        // GlikoSense 4.1: Pre-Bolus Latency Learner (Osobisty czas opóźnienia insuliny)
        let totalLagMinutes = 0;
        let lagSamplesCount = 0;
        const bolusesWithMeals = treatmentLogs.filter(l => (l.type === 'bolus' || l.type === 'insulin') && (l.value || l.insulin || 0) >= 1.0);
        
        for (const b of bolusesWithMeals.slice(-20)) {
            const bTime = b.timestamp || new Date(b.createdAt).getTime();
            const startBgObj = allGlucose.find(g => Math.abs((g.timestamp || new Date(g.createdAt).getTime()) - bTime) < 10 * 60 * 1000);
            if (!startBgObj) continue;
            const startVal = startBgObj.value || startBgObj.bg;

            // Szukamy momentu pierwszego zauważalnego spadku (o co najmniej 5 mg/dL lub zwrotu trendu)
            const postBg = allGlucose.filter(g => {
                const gt = g.timestamp || new Date(g.createdAt).getTime();
                return gt > bTime && gt <= bTime + 60 * 60 * 1000;
            });
            
            const dropPoint = postBg.find(g => (g.value || g.bg) <= startVal - 5);
            if (dropPoint) {
                const dropTime = dropPoint.timestamp || new Date(dropPoint.createdAt).getTime();
                const lagMin = (dropTime - bTime) / 60000;
                if (lagMin >= 5 && lagMin <= 45) {
                    totalLagMinutes += lagMin;
                    lagSamplesCount++;
                }
            }
        }

        let optimalLagMinutes = Math.round(bestParams.insulinTau * 10); // fallback na podstawie tau
        if (lagSamplesCount >= 3) {
            optimalLagMinutes = Math.round(totalLagMinutes / lagSamplesCount);
            rules.pkParams.optimalLagMinutes = optimalLagMinutes;
            const isEn = i18n.language && i18n.language.startsWith('en');
            insights.push(isEn
                ? `⏱️ Pre-Bolus Learner: GlikoSense observed initial glucose response approx. ${optimalLagMinutes} min after bolus. Pre-bolus timer guidance updated.`
                : `⏱️ Pre-Bolus Learner: GlikoSense zaobserwował początek reakcji glikemii po ok. ${optimalLagMinutes} min od podania. Zaktualizowano orientacyjny czas stopera przedposiłkowego.`);
        } else {
            rules.pkParams.optimalLagMinutes = optimalLagMinutes;
        }

        if (rules.pkParams.label !== "Standardowy") {
             let labelKey = '';
             switch(rules.pkParams.label) {
               case 'Bardzo szybki': labelKey = 'auto.metabolizm_label_bardzo_szybki'; break;
               case 'Szybki': labelKey = 'auto.metabolizm_label_szybki'; break;
               case 'Standardowy': labelKey = 'auto.metabolizm_label_standardowy'; break;
               case 'Wolny': labelKey = 'auto.metabolizm_label_wolny'; break;
               case 'Bardzo wolny': labelKey = 'auto.metabolizm_label_bardzo_wolny'; break;
               default: labelKey = rules.pkParams.label; break;
             }
             const translatedLabel = i18n.t(labelKey, { defaultValue: rules.pkParams.label });
             insights.push(i18n.t('auto.glikosense_wykryl_ze_twoj_metabolizm', { 
                 label: translatedLabel,
                 defaultValue: `🧬 GlikoSense wykrył, że Twój metabolizm węglowodanów i insuliny wpisuje się w profil: "${rules.pkParams.label}". Zaktualizowałem model krzywych trawienia!` 
             }));
        }
    }
    
    const isUltra = activeTopology === 'v5_ultra';
    const isTcnOrUltra = isUltra;
    const featureDim = isUltra ? 12 : 20;

    // GlikoSense Ultra: buduje dokładnie te same 12 cech i wygładzenie EMA co model z Colaba (okno 6h = 72 kroki)
    let ultraSeries: { smoothedBg: Float32Array; features: number[][] } | null = null;
    if (isUltra && resampledGlucose.length > 0) {
      const nU = resampledGlucose.length;
      const smoothedBg = new Float32Array(nU);
      smoothedBg[0] = rawGridBg[0];
      for (let k = 1; k < nU; k++) {
        smoothedBg[k] = 0.45 * rawGridBg[k] + 0.55 * smoothedBg[k - 1];
      }
      const fastCobArr = new Float32Array(nU);
      const slowCobArr = new Float32Array(nU);
      const iobArr = new Float32Array(nU);
      const actArr = new Float32Array(nU);
      const tStart = resampledGlucose[0].timestamp;
      const stepMs = 5 * 60 * 1000;
      const clipVal = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

      const pizzaMult = Math.min(1.3, Math.max(1.0, Number(discoveredRules.pizzaEffectMultiplier) || 1.0));
      const diaMin = Math.max(180, Math.min(360, Number(rules.pkParams?.insulinDurationMinutes) || 240));
      const diaSteps = Math.max(36, Math.round(diaMin / 5));

      for (const tr of treatmentLogs) {
        const ts = tr.timestamp || new Date(tr.createdAt || 0).getTime();
        if (!ts || isNaN(ts)) continue;
        const idx = Math.max(0, Math.round((ts - tStart) / stepMs));
        if (idx >= nU) continue;
        if (tr.type === 'meal' || tr.type === 'carbs' || (tr.type === 'bolus' && tr.linkedMeal)) {
          const carbs = Number((tr.type === 'meal' || tr.type === 'carbs') ? (tr.carbs ?? tr.value ?? tr.linkedMeal?.carbs ?? 0) : (tr.linkedMeal?.carbs ?? 0)) || 0;
          const fat = Number(tr.fat ?? tr.linkedMeal?.fat ?? 0) || 0;
          const protein = Number(tr.protein ?? tr.linkedMeal?.protein ?? 0) || 0;
          const gi = Number(tr.gi ?? tr.linkedMeal?.gi ?? 55) || 55;
          if (carbs > 0 || fat > 0) {
            const wbtFactor = 1.0 + Math.min(1.0, (fat * 9 + protein * 4) / 350.0);
            const fastShare = clipVal((gi - 30.0) / 50.0, 0.25, 0.85);
            const fastG = carbs * fastShare;
            const slowG = carbs * (1.0 - fastShare) + (fat * 0.35 + protein * 0.2);
            for (let k = 0; k < 24 && idx + k < nU; k++) fastCobArr[idx + k] += fastG * Math.max(0, 1.0 - k / 24.0);
            const slowSteps = Math.max(1, Math.floor(42 * wbtFactor * pizzaMult));
            for (let k = 0; k < slowSteps && idx + k < nU; k++) slowCobArr[idx + k] += slowG * Math.max(0, 1.0 - k / slowSteps);
          }
        }
        if (tr.type === 'bolus' || tr.type === 'insulin') {
          const units = Number(tr.value ?? tr.insulin ?? 0) || 0;
          if (units <= 0) continue;
          for (let k = 0; k < diaSteps && idx + k < nU; k++) {
            const tm = k * 5.0;
            const act = Math.max(0, (1.0 - tm / diaMin) * (1.0 + 0.35 * Math.exp(-Math.pow((tm - 50.0) / 35.0, 2))));
            iobArr[idx + k] += units * Math.min(1.0, act);
          }
        } else if (tr.type === 'training' || tr.type === 'exercise' || tr.type === 'activity') {
          const dur = Number(tr.duration ?? tr.value ?? 30) || 30;
          const mult = tr.intensity === 'high' ? 1.4 : tr.intensity === 'medium' ? 1.0 : 0.7;
          for (let k = 0; k < 36 && idx + k < nU; k++) {
            actArr[idx + k] += (dur / 30.0) * mult * Math.max(0, 1.0 - k / 36.0);
          }
        }
      }

      const features: number[][] = new Array(nU);
      for (let k = 0; k < nU; k++) {
        const curBg = smoothedBg[k];
        const roc5 = k >= 1 ? curBg - smoothedBg[k - 1] : 0;
        const roc15 = k >= 3 ? curBg - smoothedBg[k - 3] : 0;
        const roc30 = k >= 6 ? curBg - smoothedBg[k - 6] : 0;
        const winStart = Math.max(0, k - 5);
        let mean = 0;
        for (let w = winStart; w <= k; w++) mean += smoothedBg[w];
        mean /= (k - winStart + 1);
        let varSum = 0;
        for (let w = winStart; w <= k; w++) varSum += Math.pow(smoothedBg[w] - mean, 2);
        const sd30 = Math.sqrt(varSum / (k - winStart + 1));
        const d = new Date(resampledGlucose[k].timestamp);
        const hours = d.getHours() + d.getMinutes() / 60.0;
        const isWknd = (d.getDay() === 0 || d.getDay() === 6) ? 1.0 : 0.0;
        features[k] = [
          curBg / 400.0,
          clipVal(roc5 / 20.0, -1.5, 1.5),
          clipVal(roc15 / 40.0, -1.5, 1.5),
          clipVal(roc30 / 60.0, -1.5, 1.5),
          clipVal(sd30 / 30.0, 0.0, 2.0),
          clipVal(fastCobArr[k] / 80.0, 0.0, 2.0),
          clipVal(slowCobArr[k] / 80.0, 0.0, 2.0),
          clipVal(iobArr[k] / 15.0, 0.0, 2.0),
          clipVal(actArr[k] / 2.0, 0.0, 2.0),
          Math.sin((2 * Math.PI * hours) / 24.0),
          Math.cos((2 * Math.PI * hours) / 24.0),
          isWknd
        ];
      }
      ultraSeries = { smoothedBg, features };
    }

    let treatmentIdx = 0;
    const sequenceLength = isUltra ? 72 : 6;

    const temps = new Float32Array(resampledGlucose.length);
    let lastTemp = 20;
    let origIdxTemp = 0;
    for (let ri = 0; ri < resampledGlucose.length; ri++) {
        while (origIdxTemp < glucoseLogsOrig.length && (glucoseLogsOrig[origIdxTemp].timestamp || new Date(glucoseLogsOrig[origIdxTemp].createdAt).getTime()) <= resampledGlucose[ri].timestamp) {
            if (glucoseLogsOrig[origIdxTemp].weather?.temp !== undefined) {
                lastTemp = glucoseLogsOrig[origIdxTemp].weather!.temp;
            }
            origIdxTemp++;
        }
        temps[ri] = lastTemp;
    }

    for(let i=sequenceLength-1; i < resampledGlucose.length - 36; i++) {
      if (isUltra && ultraSeries) {
        if (i < 72) continue;
        const sequence = ultraSeries.features.slice(i - 72, i);
        const curBg = ultraSeries.smoothedBg[i];
        const sampleDate = new Date(resampledGlucose[i].timestamp);
        const dayKey = `${sampleDate.getFullYear()}-${String(sampleDate.getMonth() + 1).padStart(2, '0')}-${String(sampleDate.getDate()).padStart(2, '0')}`;
        const windowHasGap = resampledGlucose
          .slice(Math.max(0, i - 72), Math.min(resampledGlucose.length, i + 37))
          .some((pt) => pt.isRealCgm === false);
        const horizons = [3, 6, 9, 12, 18, 24, 30, 36];
        dataset.push({
          dayKey,
          hasGap: windowHasGap,
          inputs: sequence,
          output: horizons.map(h => (ultraSeries!.smoothedBg[i + h] - curBg) / 200.0)
        });
        continue;
      }
      const sequence = [];
      for(let step = sequenceLength - 1; step >= 0; step--) {
          const current = resampledGlucose[i - step];
          const currentTimeMs = current.timestamp;

          while (treatmentIdx < treatmentLogs.length && (treatmentLogs[treatmentIdx].timestamp || new Date(treatmentLogs[treatmentIdx].createdAt).getTime()) <= currentTimeMs) treatmentIdx++;
          const relevantLogs = treatmentLogs.slice(0, treatmentIdx);
          
          let trendNum = current.trend;
          let prevTrendNum = (i-step) > 0 ? resampledGlucose[i-step-1].trend : 0;
          let accelerationNum = trendNum - prevTrendNum;

          const { iob, cob, fastCobActive, slowCobActive, pob, fob } = calculateActiveAtTime(currentTimeMs, relevantLogs, rules);

          let timeSinceMeal = 1440;
          let timeSinceBolus = 1440;
          for (let j = relevantLogs.length - 1; j >= 0; j--) {
               const t = relevantLogs[j].timestamp || new Date(relevantLogs[j].createdAt).getTime();
               const minutes = (currentTimeMs - t) / 60000;
               if (relevantLogs[j].type === 'meal' && minutes < timeSinceMeal && timeSinceMeal === 1440) timeSinceMeal = minutes;
               if ((relevantLogs[j].type === 'bolus' || relevantLogs[j].type === 'insulin') && minutes < timeSinceBolus && timeSinceBolus === 1440) timeSinceBolus = minutes;
               if (minutes > 480) break;
          }

          const date = new Date(currentTimeMs);
          const hourDecimal = date.getHours() + (date.getMinutes() / 60);
          const timeSin = Math.sin((hourDecimal / 24) * Math.PI * 2);
          const timeCos = Math.cos((hourDecimal / 24) * Math.PI * 2);
          const isWeekend = (date.getDay() === 0 || date.getDay() === 6) ? 1 : 0;
          const iobCobRatio = (iob + 0.1) / (cob + 0.1);

          let roc15 = 0;
          let roc30 = 0;
          let sd30 = 0;
          const hist30 = [];
          for (let histStep = 0; histStep < 6; histStep++) {
              const histIdx = i - step - histStep;
              if (histIdx >= 0) {
                  const histVal = resampledGlucose[histIdx].value;
                  hist30.push(histVal);
                  if (histStep === 3) roc15 = current.value - histVal;
                  if (histStep === 5) roc30 = current.value - histVal;
              }
          }
          if (hist30.length > 0) {
              const mean = hist30.reduce((a, b) => a + b, 0) / hist30.length;
              sd30 = Math.sqrt(hist30.reduce((a, b) => a + Math.pow(b - mean, 2), 0) / hist30.length);
          }
          const bolusOffset = timeSinceBolus - timeSinceMeal;
          const temp = temps[i - step];

          sequence.push(physiologicalNormalize([
            current.value, trendNum, accelerationNum, cob, fastCobActive, slowCobActive, iob, 
            timeSin, timeCos, pob, fob, isWeekend, timeSinceMeal, timeSinceBolus, iobCobRatio,
            roc15, roc30, sd30, bolusOffset, temp
          ]));
      }

      const sampleDate = new Date(resampledGlucose[i].timestamp);
      const dayKey = `${sampleDate.getFullYear()}-${String(sampleDate.getMonth() + 1).padStart(2, '0')}-${String(sampleDate.getDate()).padStart(2, '0')}`;
      const windowHasGap = resampledGlucose
        .slice(Math.max(0, i - sequence.length), Math.min(resampledGlucose.length, i + 37))
        .some((pt) => pt.isRealCgm === false);
      dataset.push({
          dayKey,
          hasGap: windowHasGap,
          inputs: sequence, 
          output: [
              resampledGlucose[i + 3].value / 400, resampledGlucose[i + 6].value / 400, resampledGlucose[i + 9].value / 400,
              resampledGlucose[i + 12].value / 400, resampledGlucose[i + 18].value / 400, resampledGlucose[i + 24].value / 400,
              resampledGlucose[i + 30].value / 400, resampledGlucose[i + 36].value / 400
          ]
      });
    }

    let model: tf.LayersModel;
    const dbModelPath = isUltra
      ? 'indexeddb://glikosense-ultra-v2'
      : 'indexeddb://glikosense-lstm-v5-pro';
    const compileLr = isUltra ? 0.0003 : 0.005;
    const loadPretrainedUltraModel = async (): Promise<tf.LayersModel | null> => {
        try {
            const rawOrigin = typeof self !== 'undefined' && self.location ? self.location.origin : '';
            const baseOrigin = rawOrigin && rawOrigin !== 'null' ? rawOrigin : '';
            const [jsonResp, binResp] = await Promise.race([
                Promise.all([
                    fetch(`${baseOrigin}/models/glikosense-ultra/model.json`),
                    fetch(`${baseOrigin}/models/glikosense-ultra/group1-shard1of1.bin`),
                ]),
                new Promise<never>((_, reject) => setTimeout(() => reject(new Error("Timeout loading pretrained ultra")), 8000))
            ]);
            if (!jsonResp.ok || !binResp.ok) throw new Error(`HTTP error loading ultra model: ${jsonResp.status}/${binResp.status}`);
            const modelJson = await jsonResp.json();
            const binBuffer = await binResp.arrayBuffer();
            const weightsMap = tf.io.decodeWeights(binBuffer, modelJson.weightsManifest[0].weights);
            const loaded = buildUltraModel(weightsMap);
            Object.values(weightsMap).forEach((t) => { try { t.dispose(); } catch {} });
            loaded.compile({ optimizer: tf.train.adam(0.0003), loss: tf.losses.huberLoss });
            return loaded;
        } catch {
            return null;
        }
    };
    try {
        if (_cachedModel && _cachedModelType === activeTopology) {
            model = _cachedModel;
            isModelLoaded = true;
        } else {
            model = await Promise.race([
                tf.loadLayersModel(dbModelPath),
                new Promise<never>((_, reject) => setTimeout(() => reject(new Error("Timeout loading model")), 5000))
            ]) as tf.LayersModel;
            _cachedModel = model;
            _cachedModelType = activeTopology;
            isModelLoaded = true;
        }
        model.compile({ optimizer: tf.train.adam(compileLr), loss: tf.losses.huberLoss });
    } catch(e) {
        let loadedPretrainedUltra = false;
        if (isUltra) {
            const pretrained = await loadPretrainedUltraModel();
            if (pretrained) {
                model = pretrained;
                _cachedModel = model;
                _cachedModelType = activeTopology;
                loadedPretrainedUltra = true;
                // Zapisz bazowe wagi od razu do IndexedDB, aby wykres (quick) działał błyskawicznie, a douczanie ruszało w trybie full
                try { await model.save(dbModelPath); } catch {}
                isModelLoaded = true;
            }
        }
        if (!loadedPretrainedUltra) {
            if (isUltra) {
                model = buildUltraModel();
                model.compile({ optimizer: tf.train.adam(0.0005), loss: tf.losses.huberLoss });
            } else {
                model = tf.sequential();
                (model as tf.Sequential).add(tf.layers.lstm({ units: 32, inputShape: [6, 20], returnSequences: false }));
                (model as tf.Sequential).add(tf.layers.dense({ units: 24, activation: 'relu' })); 
                (model as tf.Sequential).add(tf.layers.dense({ units: 8, activation: 'linear' }));
                model.compile({ optimizer: tf.train.adam(0.005), loss: tf.losses.huberLoss });
            }
            _cachedModel = model;
            _cachedModelType = activeTopology;

            if (!isUltra) {
                try {
                    const syntheticData = generateSyntheticPhysiologyLSTM(6);
                    const synInputsTensor = tf.tensor3d(syntheticData.map(d => d.inputs), [syntheticData.length, 6, 20]);
                    const synOutputsTensor = tf.tensor2d(syntheticData.map(d => d.output));
                    await model.fit(synInputsTensor, synOutputsTensor, { epochs: mode === 'quick' ? 1 : 2, shuffle: true, verbose: 0 });
                    synInputsTensor.dispose();
                    synOutputsTensor.dispose();
                } catch (synErr) {}
            }
        }
    }

    // Selekcja jakości dni (Cure -> GlikoSense): preferuj dni z kompletnymi wpisami posiłków/bolusów
    const activeLoggedDays = new Set<string>();
    for (const l of logs) {
      if (l.type === 'meal' || l.type === 'bolus') {
        const ts = typeof l.timestamp === 'number' ? l.timestamp : new Date(l.createdAt || 0).getTime();
        if (ts > 0 && !isNaN(ts)) {
          const d = new Date(ts);
          activeLoggedDays.add(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`);
        }
      }
    }
    const noGapDataset = dataset.filter((d: any) => !d.hasGap);
    const basePool = noGapDataset.length >= 20 ? noGapDataset : dataset;
    const qualityFiltered = activeLoggedDays.size >= 3
      ? basePool.filter((d: any) => d.dayKey && activeLoggedDays.has(d.dayKey))
      : basePool;
    const trainLimit = isUltra ? (mode === 'full' ? 192 : 32) : (mode === 'full' ? 600 : 200);
    const candidatePool = qualityFiltered.length >= 30 ? qualityFiltered : basePool;
    let trainingDataset: any[];
    if (isUltra && mode === 'full' && candidatePool.length > trainLimit) {
      // Równomierne próbkowanie z całego okna (zamiast samych ostatnich 2,5h), żeby 1 zła noc nie zdominowała wag
      const stride = candidatePool.length / trainLimit;
      trainingDataset = Array.from({ length: trainLimit }, (_, idx) => candidatePool[Math.floor(idx * stride)]);
    } else {
      trainingDataset = candidatePool.slice(-trainLimit);
    }
    // W trybie 'quick' (wykres na Pulpicie) nigdy nie blokujemy rysowania linii długim treningiem, jeśli model bazowy/lokalny już jest
    let shouldTrain = isUltra
      ? (mode === 'full' && (force || !lastTrainTime || (Date.now() - lastTrainTime > 2 * 60 * 60 * 1000)))
      : (force || (mode === 'full' && (!isModelLoaded || (Date.now() - lastTrainTime > 2 * 60 * 60 * 1000))));
    let didTrain = false;
    let actualEpochsTrained = 0;
    let prevHoldoutMae: number | null = null;

    if (shouldTrain && trainingDataset.length > 0) {
        const outputScale = isUltra ? 200 : 400;
        const holdoutCount = mode === 'full' && (isModelLoaded || isUltra) && trainingDataset.length >= 25
          ? Math.max(5, Math.floor(trainingDataset.length * 0.2))
          : 0;
        const evalHoldout = holdoutCount > 0 ? trainingDataset.slice(-holdoutCount) : null;
        const fitDataset = holdoutCount > 0 ? trainingDataset.slice(0, trainingDataset.length - holdoutCount) : trainingDataset;
        const measureHoldoutMae = (): number | null => {
          if (!evalHoldout) return null;
          let mae: number | null = null;
          tf.tidy(() => {
            const holdInputs = tf.tensor3d(evalHoldout.map((d: any) => d.inputs), [evalHoldout.length, sequenceLength, featureDim]);
            const preds = model.predict(holdInputs, { batchSize: 32 }) as tf.Tensor;
            const arr = preds.dataSync();
            let errSum = 0;
            for (let j = 0; j < evalHoldout.length; j++) {
              errSum += Math.abs(arr[j * 8 + 3] - evalHoldout[j].output[3]);
            }
            mae = (errSum / evalHoldout.length) * outputScale;
          });
          return mae;
        };

        prevHoldoutMae = measureHoldoutMae();
        if (prevHoldoutMae !== null && Number.isFinite(prevHoldoutMae)) {
          self.postMessage({ type: 'storage_update', key: 'glikosense_unseen_mae', value: String(Math.round(prevHoldoutMae)) });
        }
        const replayBuffer = isUltra && mode === 'full'
          ? (await loadReplayBuffer(REPLAY_KEY_ULTRA)).filter(
              (s) => Array.isArray(s?.inputs) && s.inputs.length === sequenceLength &&
                     Array.isArray(s.inputs[0]) && s.inputs[0].length === featureDim &&
                     Array.isArray(s?.output) && s.output.length === 8
            )
          : [];
        const combinedFitDataset = replayBuffer.length > 0 ? [...fitDataset, ...replayBuffer] : fitDataset;
        const backupWeights = mode === 'full' && prevHoldoutMae !== null
          ? model.getWeights().map((w) => w.clone())
          : null;
        const disposeBackupWeights = () => {
          if (!backupWeights) return;
          backupWeights.forEach((w) => { try { w.dispose(); } catch {} });
        };
        let usedErrorFallbackModel = false;
        const inputsTensor = tf.tensor3d(combinedFitDataset.map(d => d.inputs), [combinedFitDataset.length, sequenceLength, featureDim]);
        const outputTensor = tf.tensor2d(combinedFitDataset.map(d => d.output));
        try {
            const ultraEpochs = 1;
            const trainEpochs = isUltra ? ultraEpochs : (mode === 'quick' ? (isModelLoaded ? 1 : 2) : (isModelLoaded ? 3 : 8));
            await model.fit(inputsTensor, outputTensor, { epochs: trainEpochs, batchSize: 32, shuffle: true, verbose: 0 });
            actualEpochsTrained = trainEpochs;
        } catch (fitErr) {
            try {
                if (isUltra) {
                    const pretrained = await loadPretrainedUltraModel();
                    if (pretrained) {
                        model = pretrained;
                    } else {
                        model = buildUltraModel();
                        model.compile({ optimizer: tf.train.adam(0.0005), loss: tf.losses.huberLoss });
                    }
                } else {
                    model = tf.sequential();
                    (model as tf.Sequential).add(tf.layers.lstm({ units: 32, inputShape: [6, 20], returnSequences: false }));
                    (model as tf.Sequential).add(tf.layers.dense({ units: 24, activation: 'relu' })); 
                    (model as tf.Sequential).add(tf.layers.dense({ units: 8, activation: 'linear' }));
                    model.compile({ optimizer: tf.train.adam(0.005), loss: tf.losses.huberLoss });
                }
                usedErrorFallbackModel = true;
                const retryEpochs = mode === 'quick' ? 1 : (isUltra ? 1 : 3);
                await model.fit(inputsTensor, outputTensor, { epochs: retryEpochs, shuffle: true, verbose: 0 });
                actualEpochsTrained = retryEpochs;
                _cachedModel = model;
                _cachedModelType = activeTopology;
            } catch (retryErr) {
                disposeBackupWeights();
                inputsTensor.dispose(); outputTensor.dispose();
                self.postMessage({ type: 'error', error: `Błąd treningu na realnych danych: ${retryErr}` });
                return;
            }
        }
        inputsTensor.dispose(); outputTensor.dispose();
        didTrain = true;
        
        self.postMessage({ type: 'storage_update', key: `glikosense_last_train_time_${engineMode}`, value: Date.now().toString() });
        self.postMessage({ type: 'storage_update', key: 'glikosense_last_train_time', value: Date.now().toString() });
        if (mode === 'full') {
          const nextHoldoutMae = measureHoldoutMae();
          const shouldSaveWeights = prevHoldoutMae === null || nextHoldoutMae === null || nextHoldoutMae <= prevHoldoutMae;
          if (shouldSaveWeights) {
            try { await model.save(dbModelPath); } catch(err) {}
            if (isUltra && fitDataset.length > 0) {
              const nextReplay = updateStratifiedReplayBuffer(replayBuffer, fitDataset);
              if (nextReplay.length > 0) {
                await saveReplayBuffer(REPLAY_KEY_ULTRA, nextReplay);
              }
            }
          } else if (backupWeights && !usedErrorFallbackModel) {
            // Przywróć poprzednie wagi również w pamięci RAM, aby bieżąca sesja nie używała odrzuconego modelu
            try { model.setWeights(backupWeights); } catch {}
          }
        }
        disposeBackupWeights();
    }


    let avgErrorInMgDl = 50;
    const evalOutputScale = isUltra ? 200 : 400;
    tf.tidy(() => {
      if (trainingDataset.length === 0) return;
      const evalInputs = tf.tensor3d(trainingDataset.map(d => d.inputs), [trainingDataset.length, sequenceLength, featureDim]);
      let predsArray: Float32Array | Int32Array | Uint8Array;
      try {
          const preds = model.predict(evalInputs, { batchSize: 32 }) as tf.Tensor;
          predsArray = preds.dataSync();
      } catch (evalErr) {
          self.postMessage({ type: 'error', error: `Błąd predykcji próbnej: ${evalErr}` });
          return;
      }
      let errorSum = 0;
      for(let j = 0; j < trainingDataset.length; j++) errorSum += Math.abs(predsArray[j * 8 + 3] - trainingDataset[j].output[3]); 
      avgErrorInMgDl = (errorSum / (trainingDataset.length || 1)) * evalOutputScale;
    });

    const predictValue = (mdl: tf.LayersModel, sequence: number[][]) => {
        return tf.tidy(() => {
            const pred = mdl.predict(tf.tensor3d([sequence], [1, sequence.length, featureDim])) as tf.Tensor;
            return (pred.arraySync() as number[][])[0];
        });
    };

    const latest = glucoseLogsOrig[glucoseLogsOrig.length-1];
    const latestBg = latest.value || latest.bg;
    const latestTimeMs = latest.timestamp || new Date(latest.createdAt).getTime();

    let lastTrendNum = 0;
    let prevLastTrendNum = 0;
    if(glucoseLogsOrig.length > 1) {
        const l1 = glucoseLogsOrig[glucoseLogsOrig.length-1], l2 = glucoseLogsOrig[glucoseLogsOrig.length-2];
        const tDiffMs = (l1.timestamp || new Date(l1.createdAt).getTime()) - (l2.timestamp || new Date(l2.createdAt).getTime());
        lastTrendNum = ((l1.value || l1.bg) - (l2.value || l2.bg)) / Math.max(1, (tDiffMs / 300000));
        if(glucoseLogsOrig.length > 2) {
             const l3 = glucoseLogsOrig[glucoseLogsOrig.length-3];
             const tDiffMs2 = (l2.timestamp || new Date(l2.createdAt).getTime()) - (l3.timestamp || new Date(l3.createdAt).getTime());
             prevLastTrendNum = ((l2.value || l2.bg) - (l3.value || l3.bg)) / Math.max(1, (tDiffMs2 / 300000));
        }
    }
    const lastAccelerationNum = lastTrendNum - prevLastTrendNum;
    const { iob: currentIob, cob: currentCob, fastCobActive: currentFastCob, slowCobActive: currentSlowCob, pob: currentPob, fob: currentFob } = calculateActiveAtTime(latestTimeMs, sorted, rules);

    let weatherTemp: number | null = null;
    let weatherCondition: string | null = null;
    for (let i = glucoseLogsOrig.length - 1; i >= Math.max(0, glucoseLogsOrig.length - 20); i--) {
      if (glucoseLogsOrig[i].weather?.temp !== undefined) {
        weatherTemp = glucoseLogsOrig[i].weather!.temp;
        weatherCondition = glucoseLogsOrig[i].weather!.condition;
        break;
      }
    }

    let weatherBgModifier = 0;
    if (!isTcnOrUltra && weatherTemp !== null && currentIob > 0) {
       if (weatherTemp > 25) weatherBgModifier = -((weatherTemp - 25) * 0.1 * currentIob); 
       else if (weatherTemp < 5) weatherBgModifier = ((5 - weatherTemp) * 0.05 * currentIob);
    }

    const sequenceForPrediction: number[][] = [];
    const currentSmoothedBg = (isUltra && ultraSeries && ultraSeries.smoothedBg.length > 0)
      ? ultraSeries.smoothedBg[ultraSeries.smoothedBg.length - 1]
      : latestBg;
    if (isUltra && ultraSeries) {
      const fLen = ultraSeries.features.length;
      for (let step = 72; step >= 1; step--) {
        const idx = fLen - step;
        if (idx >= 0) {
          sequenceForPrediction.push(ultraSeries.features[idx]);
        } else {
          sequenceForPrediction.push([latestBg / 400, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
        }
      }
    } else {
    const predSeqLen = 6;
    for(let step = predSeqLen - 1; step >= 0; step--) {
      const idx = resampledGlucose.length - 1 - step;
      if (idx >= 0) {
        const cur = resampledGlucose[idx];
        const { iob, cob, fastCobActive, slowCobActive, pob, fob } = calculateActiveAtTime(cur.timestamp, treatmentLogs, rules);
        const date = new Date(cur.timestamp);
        const hourDecimal = date.getHours() + (date.getMinutes() / 60);
        
        let roc15 = 0;
        let roc30 = 0;
        let sd30 = 0;
        const hist30 = [];
        for (let histStep = 0; histStep < 6; histStep++) {
            const histIdx = idx - histStep;
            if (histIdx >= 0) {
                const histVal = resampledGlucose[histIdx].value;
                hist30.push(histVal);
                if (histStep === 3) roc15 = cur.value - histVal;
                if (histStep === 5) roc30 = cur.value - histVal;
            }
        }
        if (hist30.length > 0) {
            const mean = hist30.reduce((a, b) => a + b, 0) / hist30.length;
            sd30 = Math.sqrt(hist30.reduce((a, b) => a + Math.pow(b - mean, 2), 0) / hist30.length);
        }

        let timeSinceMeal = 1440;
        let timeSinceBolus = 1440;
        for (let j = treatmentLogs.length - 1; j >= 0; j--) {
             const t = treatmentLogs[j].timestamp || new Date(treatmentLogs[j].createdAt).getTime();
             const minutes = (cur.timestamp - t) / 60000;
             if (treatmentLogs[j].type === 'meal' && minutes < timeSinceMeal && timeSinceMeal === 1440 && minutes >= 0) timeSinceMeal = minutes;
             if ((treatmentLogs[j].type === 'bolus' || treatmentLogs[j].type === 'insulin') && minutes < timeSinceBolus && timeSinceBolus === 1440 && minutes >= 0) timeSinceBolus = minutes;
             if (minutes > 480) break;
        }
        const bolusOffset = timeSinceBolus - timeSinceMeal;
        const temp = weatherTemp !== null ? weatherTemp : 20;

        sequenceForPrediction.push(physiologicalNormalize([
            cur.value, cur.trend, 0, cob, fastCobActive, slowCobActive, iob,
            Math.sin((hourDecimal / 24) * Math.PI * 2), Math.cos((hourDecimal / 24) * Math.PI * 2),
            pob, fob, (date.getDay() === 0 || date.getDay() === 6) ? 1 : 0, timeSinceMeal, timeSinceBolus, (iob + 0.1)/(cob + 0.1),
            roc15, roc30, sd30, bolusOffset, temp
        ]));
      } else {
        sequenceForPrediction.push(physiologicalNormalize([latestBg, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 20]));
      }
    }
    }

    const nextPredNormal = predictValue(model, sequenceForPrediction);
    const stepsArr = [3,6,9,12,18,24,30,36];
    
    let cv = 20;
    if (resampledGlucose.length > 0) {
        const vals = resampledGlucose.slice(-288).map(g => g.value);
        const mean = vals.reduce((a, b) => a + b, 0) / vals.length;
        const sd = Math.sqrt(vals.reduce((a, b) => a + Math.pow(b - mean, 2), 0) / vals.length);
        cv = (sd / mean) * 100;
    }
    const maxDeltaPerStep = isTcnOrUltra ? Math.max(8, Math.min(18, 8 + (cv - 15) * 0.4)) : 12;

    let ensembleRawPreds: number[][] = [];
    const ensembleRuns = isUltra ? (mode === 'quick' ? 0 : 2) : 5;
    if (isTcnOrUltra && ensembleRuns > 0) {
        tf.tidy(() => {
            for (let n = 0; n < ensembleRuns; n++) {
                const noisySeq = sequenceForPrediction.map(row => row.map((val, cIdx) => {
                  const isPerturbed = isUltra ? (cIdx === 0 || cIdx === 5 || cIdx === 7) : (cIdx === 0 || cIdx === 3 || cIdx === 6);
                  return isPerturbed ? val * (1 + (Math.random() * 0.08 - 0.04)) : val;
                }));
                ensembleRawPreds.push(predictValue(model, noisySeq));
            }
        });
    }

    const confUpper: number[] = [];
    const confLower: number[] = [];

    let previousVal = latestBg;
    let previousStep = 0;

    // GlikoSense 4.1: Szacowanie fizjologicznego korytarza na podstawie IOB, COB i wrażliwości
    const estimatedIsf = rules.targetGlucose ? Math.max(20, Math.min(80, (rules.targetGlucose * 0.35))) : 40;
    const estimatedCs = estimatedIsf / Math.max(5, rules.targetCarbsRatio || 10);

    const predValues = nextPredNormal.map((val, idx) => {
      let actualVal = isUltra ? (currentSmoothedBg + val * 200.0) : (val * 400);
      const currentStep = stepsArr[idx];
      
      if (isNaN(actualVal) || !isFinite(actualVal)) actualVal = latestBg + lastTrendNum * currentStep;
      
      // Smooth initial prediction by blending with the physical trend (Ultra has higher model weight)
      if (currentStep <= 6) {
         const trendPrediction = latestBg + (lastTrendNum * currentStep);
         const weight = isUltra ? (currentStep === 3 ? 0.75 : 1.0) : (currentStep / 6);
         actualVal = (actualVal * weight) + (trendPrediction * (1 - weight));

         // Physical momentum protection: when sugar is actively rising (lastTrendNum > 0), prevent instantaneous drop from current point
         if (lastTrendNum > 0) {
            const inertialFloor = latestBg + (lastTrendNum * currentStep * 0.35) - (currentIob * 3);
            actualVal = Math.max(actualVal, Math.min(latestBg + 5, inertialFloor));
         }
      }

      // Clamp physiologically impossible jumps
      const maxJump = (currentStep - previousStep) * maxDeltaPerStep;
      if (actualVal > previousVal + maxJump) actualVal = previousVal + maxJump;
      if (actualVal < previousVal - maxJump) actualVal = previousVal - maxJump;

      // GlikoSense 4.1 / Ultra Physics-Bounded Guardrail: Model nie może przewidzieć niemożliwej hipoglikemii bez aktywnej insuliny
      if (isTcnOrUltra) {
          const stepFraction = Math.min(1, currentStep / 24); // horyzont 2h
          const activeDropPotential = currentIob * estimatedIsf * stepFraction;
          const activeRisePotential = (currentCob + currentFastCob) * estimatedCs * stepFraction;
          const physicsMinBg = Math.max(45, latestBg - activeDropPotential - 25);
          const physicsMaxBg = Math.min(450, latestBg + activeRisePotential + 40);
          actualVal = Math.max(physicsMinBg, Math.min(physicsMaxBg, actualVal));
      }

      actualVal = Math.max(40, Math.min(450, actualVal));
      
      // Compute confidence bounds (Chmura Pewności) for ALL models
      let stdDev = 0;
      if (isTcnOrUltra && ensembleRawPreds.length > 0) {
          const variance = ensembleRawPreds.reduce((sum, p) => {
            const pVal = isUltra ? (currentSmoothedBg + p[idx] * 200.0) : (p[idx] * 400);
            return sum + Math.pow(pVal - actualVal, 2);
          }, 0) / ensembleRawPreds.length;
          stdDev = Math.sqrt(variance);
      }
      if (isNaN(stdDev) || !isFinite(stdDev) || stdDev === 0) {
          stdDev = Math.max(10, currentStep * 1.2);
      }
      stdDev = Math.max(stdDev, currentStep * 0.8);
      confUpper.push(Math.min(450, actualVal + stdDev * 1.4));
      confLower.push(Math.max(40, actualVal - stdDev * 1.4));

      previousVal = actualVal;
      previousStep = currentStep;

      return actualVal;
    });

    const predictionCurve: any[] = [{ timestamp: latestTimeMs, offsetMs: 0, value: latestBg, confidenceMin: latestBg, confidenceMax: latestBg }];

    const keypoints = [
      { step: 0, val: latestBg, min: latestBg, max: latestBg }, 
      { step: 3, val: predValues[0], min: confLower[0], max: confUpper[0] }, 
      { step: 6, val: predValues[1], min: confLower[1], max: confUpper[1] },
      { step: 9, val: predValues[2], min: confLower[2], max: confUpper[2] }, 
      { step: 12, val: predValues[3], min: confLower[3], max: confUpper[3] }, 
      { step: 18, val: predValues[4], min: confLower[4], max: confUpper[4] },
      { step: 24, val: predValues[5], min: confLower[5], max: confUpper[5] }, 
      { step: 30, val: predValues[6], min: confLower[6], max: confUpper[6] }, 
      { step: 36, val: predValues[7], min: confLower[7], max: confUpper[7] },
    ];

    const getInterpolatedValue = (s: number, key: 'val' | 'min' | 'max' = 'val') => {
      if (s >= keypoints[keypoints.length - 1].step) {
          const lastVal = (keypoints[keypoints.length - 1] as any)[key] || keypoints[keypoints.length - 1].val;
          const extraSteps = s - 36;
          const reversionRate = Math.min(1, extraSteps / 36);
          return lastVal + reversionRate * (110 - lastVal) * 0.45;
      }
      
      let idx = 0;
      while (idx < keypoints.length - 2 && s > keypoints[idx + 1].step) idx++;
      
      const p1 = keypoints[idx];
      const p2 = keypoints[idx + 1];
      const p0 = idx > 0 ? keypoints[idx - 1] : p1;
      const p3 = idx + 2 < keypoints.length ? keypoints[idx + 2] : p2;
      
      const t = (s - p1.step) / (p2.step - p1.step);
      const t2 = t * t;
      const t3 = t2 * t;
      
      const v0 = (p0 as any)[key];
      const v1 = (p1 as any)[key];
      const v2 = (p2 as any)[key];
      const v3 = (p3 as any)[key];
      
      if (!isTcnOrUltra) {
          // Linear for v3_lstm
          return v1 + t * (v2 - v1);
      }
      
      // Clamped Catmull-Rom cubic spline (cannot overshoot between keypoints)
      const rawSpline = 0.5 * (
        (2 * v1) +
        (-v0 + v2) * t +
        (2 * v0 - 5 * v1 + 4 * v2 - v3) * t2 +
        (-v0 + 3 * v1 - 3 * v2 + v3) * t3
      );
      const lo = Math.min(v1, v2);
      const hi = Math.max(v1, v2);
      return Math.max(lo, Math.min(hi, rawSpline));
    };

    const currentHour = new Date().getHours();
    // Ochrona nocna: wydłużamy przewidywanie do 6 godzin (72 kroki) między 20:00 a 4:00 rano
    const isNightApproaching = currentHour >= 20 || currentHour < 4;

    let maxSteps = 24; // Domyślnie 2 godziny (v3_lstm)
    if (isTcnOrUltra) {
        maxSteps = isNightApproaching ? 72 : 36; // 6h w nocy, 3h w dzień dla silników Pro / Ultra
    }

    // Kierunkowy błąd predykcji z ostatnich ~3h (avgBias) — służy zarówno do alertów, jak i delikatnej korekty na żywo
    let avgBias = 0;
    if (trainingDataset.length >= 10) {
        let signedBiasSum = 0;
        const biasScale = isUltra ? 200 : 400;
        const recentEval = trainingDataset.slice(-36);
        tf.tidy(() => {
            const evalIn = tf.tensor3d(recentEval.map(d => d.inputs), [recentEval.length, sequenceLength, featureDim]);
            const predRes = model.predict(evalIn) as tf.Tensor;
            const predArr = predRes.dataSync();
            for (let j = 0; j < recentEval.length; j++) {
                signedBiasSum += ((recentEval[j].output[3] * biasScale) - (predArr[j * 8 + 3] * biasScale));
            }
        });
        avgBias = signedBiasSum / recentEval.length;
    }

    const liveBiasBase = isTcnOrUltra && Math.abs(avgBias) > 6
        ? Math.max(-25, Math.min(25, avgBias * 0.5))
        : 0;

    for(let step = 1; step <= maxSteps; step++) {
        const biasWeight = liveBiasBase !== 0
            ? (step <= 6 ? step / 6 : Math.exp(-(step - 6) / 30))
            : 0;
        const liveBiasShift = liveBiasBase * biasWeight;
        const weatherShift = weatherBgModifier * (step / 12);

        let nextBg = getInterpolatedValue(step, 'val');
        nextBg += weatherShift + liveBiasShift;
        if (isTcnOrUltra) {
          const stepFraction = Math.min(1, step / 24);
          const activeDropPotential = currentIob * estimatedIsf * stepFraction;
          const activeRisePotential = (currentCob + currentFastCob) * estimatedCs * stepFraction;
          const physMin = Math.max(45, latestBg - activeDropPotential - 25);
          const physMax = Math.min(450, latestBg + activeRisePotential + 45);
          nextBg = Math.max(physMin, Math.min(physMax, nextBg));
        }
        nextBg = Math.max(40, Math.min(600, nextBg));
        
        let nextMin = getInterpolatedValue(step, 'min');
        let nextMax = getInterpolatedValue(step, 'max');
        nextMin += weatherShift + liveBiasShift;
        nextMax += weatherShift + liveBiasShift;
        let pObj: any = { 
          timestamp: latestTimeMs + (step * 5 * 60 * 1000), 
          offsetMs: step * 5 * 60 * 1000, 
          value: nextBg,
          confidenceMin: Math.max(40, Math.min(600, nextMin)),
          confidenceMax: Math.max(40, Math.min(600, nextMax))
        };
        predictionCurve.push(pObj);
    }

    if (isTcnOrUltra) {
        let currentCurve = predictionCurve.map(p => ({ ...p }));
        for (let iter = 0; iter < 5; iter++) {
            const nextCurve = currentCurve.map(p => ({ ...p }));
            for (let i = 1; i < currentCurve.length - 1; i++) {
                nextCurve[i].value = (currentCurve[i - 1].value * 0.25) + (currentCurve[i].value * 0.5) + (currentCurve[i + 1].value * 0.25);
                if (typeof currentCurve[i].confidenceMin === 'number') {
                    nextCurve[i].confidenceMin = (currentCurve[i - 1].confidenceMin * 0.25) + (currentCurve[i].confidenceMin * 0.5) + (currentCurve[i + 1].confidenceMin * 0.25);
                }
                if (typeof currentCurve[i].confidenceMax === 'number') {
                    nextCurve[i].confidenceMax = (currentCurve[i - 1].confidenceMax * 0.25) + (currentCurve[i].confidenceMax * 0.5) + (currentCurve[i + 1].confidenceMax * 0.25);
                }
            }
            currentCurve = nextCurve;
        }
        predictionCurve.splice(0, predictionCurve.length, ...currentCurve);
    }

    const predictedNextHour = predictionCurve[Math.min(12, predictionCurve.length - 1)]?.value || latestBg;
    const predictedNext2Hours = predictionCurve[Math.min(24, predictionCurve.length - 1)]?.value || latestBg;
    const predictedNext6Hours = predictionCurve[Math.min(72, predictionCurve.length - 1)]?.value || latestBg;
    
    // HEURISTIC: Calculate GMI & Avg Bias
    let sumGlucose = 0;
    let countGlucose = 0;
    logsToAnalyze.forEach(l => {
        if (l.type === 'glucose' || l.bg) {
            sumGlucose += (l.value || l.bg);
            countGlucose++;
        }
    });
    
    let gmiPercentage = 0;
    if (countGlucose > 50) {
        const meanGlucose = sumGlucose / countGlucose;
        gmiPercentage = 3.31 + (0.02392 * meanGlucose);
    }

    // SENSITIVITY CALCULATION
    let carbSensitivity = 0;
    let insulinSensitivity = 0;
    if (isUltra) {
      const sequenceMoreCarbs = sequenceForPrediction.map(r => [...r]);
      const lastC = sequenceMoreCarbs[sequenceMoreCarbs.length - 1];
      lastC[5] = Math.min(2.0, lastC[5] + 25 / 80);
      lastC[6] = Math.min(2.0, lastC[6] + 25 / 80);
      const nextPredCarbs = predictValue(model, sequenceMoreCarbs);
      carbSensitivity = (nextPredCarbs[3] - nextPredNormal[3]) * 200;

      const sequenceMoreInsulin = sequenceForPrediction.map(r => [...r]);
      const lastI = sequenceMoreInsulin[sequenceMoreInsulin.length - 1];
      lastI[7] = Math.min(2.0, lastI[7] + 5 / 15);
      const nextPredInsulin = predictValue(model, sequenceMoreInsulin);
      insulinSensitivity = (nextPredInsulin[5] - nextPredNormal[5]) * 200;
    } else {
      const sequenceMoreCarbs = [...sequenceForPrediction];
      sequenceMoreCarbs[sequenceMoreCarbs.length - 1] = physiologicalNormalize([latestBg, lastTrendNum, lastAccelerationNum, currentCob + 50, currentFastCob, currentSlowCob + 50, currentIob, 0, 0, currentPob, currentFob, 0, 120, 120, 0]);
      const nextPredCarbs = predictValue(model, sequenceMoreCarbs);
      carbSensitivity = (nextPredCarbs[3] * 400) - (nextPredNormal[3] * 400);

      const sequenceMoreInsulin = [...sequenceForPrediction];
      sequenceMoreInsulin[sequenceMoreInsulin.length - 1] = physiologicalNormalize([latestBg, lastTrendNum, lastAccelerationNum, currentCob, currentFastCob, currentSlowCob, currentIob + 5, 0, 0, currentPob, currentFob, 0, 120, 120, 0]);
      const nextPredInsulin = predictValue(model, sequenceMoreInsulin);
      insulinSensitivity = (nextPredInsulin[5] * 400) - (nextPredNormal[5] * 400);
    }

    // RESTORING 400 LINES OF INSIGHTS
    const accuracyPhrases = [
        i18n.t('auto.oparlem_sie_o_moje_doswia', { defaultValue: "🧠 Oparłem się o moje doświadczenie z Twoich ostatnich dni. Mój margines błędu to około {{0}} mg/dL.", var0: Math.round(avgErrorInMgDl) }).replace('{{0}}', String(Math.round(avgErrorInMgDl))),
        i18n.t('auto.wciaz_zbieram_dane_moje_o', { defaultValue: "🧠 Wciąż zbieram dane. Moje odchylenie na tę chwilę to ok. {{0}} mg/dL. Im więcej danych, tym mniejszy błąd.", var0: Math.round(avgErrorInMgDl) }).replace('{{0}}', String(Math.round(avgErrorInMgDl))),
        (activeTopology === 'v5_ultra' || requestedEngine === 'v5_ultra')
          ? i18n.t('auto.przeanalizowalem_twoje_wy_ultra', { defaultValue: "🧠 Przeanalizowałem Twoje wykresy używając silnika GlikoSense Ultra. Błąd w przewidywaniach to {{0}} mg/dL.", var0: Math.round(avgErrorInMgDl) }).replace('{{0}}', String(Math.round(avgErrorInMgDl)))
          : i18n.t('auto.przeanalizowalem_twoje_wy', { defaultValue: "🧠 Przeanalizowałem Twoje wykresy używając silnika LSTM (GlikoSense 3.0). Błąd w przewidywaniach to {{0}} mg/dL.", var0: Math.round(avgErrorInMgDl) }).replace('{{0}}', String(Math.round(avgErrorInMgDl)))
    ];
    insights.push(accuracyPhrases[Math.floor(Math.random() * accuracyPhrases.length)]);

    const predictionPhrases = [
        i18n.t('auto.jezeli_trend_sie_nie_zmie', { defaultValue: "🔮 Jeżeli trend się nie zmieni, w ciągu godziny powinniśmy dotrzeć do {{0}} mg/dL.", var0: Math.round(predictedNextHour) }).replace('{{0}}', String(Math.round(predictedNextHour))),
        i18n.t('auto.wybiegajac_do_przodu_prze', { defaultValue: "🔮 Wybiegając do przodu - przewiduję okolice {{0}} mg/dL za godzinkę.", var0: Math.round(predictedNextHour) }).replace('{{0}}', String(Math.round(predictedNextHour))),
        i18n.t('auto.analizujac_tempo_spodziew', { defaultValue: "🔮 Analizując tempo, spodziewam się poziomu ok. {{0}} mg/dL w ciągu 60 minut.", var0: Math.round(predictedNextHour) }).replace('{{0}}', String(Math.round(predictedNextHour)))
    ];
    insights.push(predictionPhrases[Math.floor(Math.random() * predictionPhrases.length)]);
    
    if (weatherTemp !== null && weatherBgModifier !== 0) {
        if (weatherTemp > 25) insights.push(i18n.t('raw.weather_hot', { temp: weatherTemp, defaultValue: `🌡️ Uwzględniłem wysoką temperaturę (${weatherTemp}°C) w kontekście danych – upał często zbiega się z szybszymi zmianami odczytów.` }));
        else if (weatherTemp < 5) insights.push(i18n.t('raw.weather_cold', { temp: weatherTemp, defaultValue: `❄️ Uwzględniłem niską temperaturę (${weatherTemp}°C) w kontekście danych – chłód często zbiega się z wolniejszymi zmianami odczytów.` }));
    }
    
    if (Math.round(currentCob) > 0 || currentIob > 0.05 || Math.round(currentPob) > 0 || Math.round(currentFob) > 0) {
        let text = `Twoje aktywne substancje w tle to teraz: `;
        const parts = [];
        if (Math.round(currentCob) > 0) parts.push(`🥪 ${Math.round(currentCob)}g węgli`);
        if (currentIob > 0.05) parts.push(`💉 ${currentIob.toFixed(1)}j insuliny`);
        if (Math.round(currentPob) > 0) parts.push(`🥩 ${Math.round(currentPob)}g białka`);
        if (Math.round(currentFob) > 0) parts.push(`🧀 ${Math.round(currentFob)}g tłuszczu`);
        insights.push(text + parts.join(', ') + '.');
    }

    if (carbSensitivity > 30) insights.push(i18n.t('auto.wydaje_mi_sie_ze_weglowodany_d', { defaultValue: i18n.t('auto.wydaje_mi_sie_ze_weglowod', { defaultValue: i18n.t('auto.wydaje_mi_sie_ze_weglowod', { defaultValue: "💡 Wydaje mi się, że węglowodany dość szybko wchłaniają się teraz u Ciebie do krwi. Porcja np. 50g może mieć duży wpływ!" }) }) }));
    else if (carbSensitivity > 10) insights.push(i18n.t('auto.to_co_zjadles_uwalnia_sie_moim', { defaultValue: i18n.t('auto.to_co_zjadles_uwalnia_sie', { defaultValue: i18n.t('auto.to_co_zjadles_uwalnia_sie', { defaultValue: "💡 To co zjadłeś, uwalnia się moim zdaniem bardzo spokojnie i bez skoków. Dobra nasza!" }) }) }));

    if (insulinSensitivity < -30) insights.push(i18n.t('auto.masz_w_tym_momencie_podwyzszon', { defaultValue: i18n.t('auto.masz_w_tym_momencie_podwy', { defaultValue: "💉 Bieżące dane w dzienniku pokazują silniejszą reakcję na aktywną insulinę w tle." }) }));

    if (avgBias > 15) {
        insights.push(i18n.t('raw.opor', { bias: Math.round(avgBias), defaultValue: `🚨 Z moich szacunków wynika, że wystąpiła lekka oporność lub niedoszacowanie (byłem o ${Math.round(avgBias)} mg/dL w błędzie w dół). Jakieś emocje, stres?` }));
    } else if (avgBias < -15 && latestBg < 140) {
        insights.push(i18n.t('auto.cukier_trzyma_sie_nizej_niz_pr', { defaultValue: i18n.t('auto.cukier_trzyma_sie_nizej_n', { defaultValue: i18n.t('auto.cukier_trzyma_sie_nizej_n', { defaultValue: "🏃‍♂️ Cukier trzyma się niżej niż przewidywałem! Miałeś ukryty wysiłek fizyczny, o którym mi nie powiedziałeś?" }) }) }));
    }

    const latestDate = new Date(latestTimeMs);
    const lastHourDec = latestDate.getHours() + (latestDate.getMinutes() / 60);

    if (discoveredRules.dawnPhenomenonEnabled && lastHourDec > 2 && lastHourDec < 9 && lastTrendNum > 3) {
         insights.push(i18n.t('auto.poranne_wstawanie_twoj_organiz', { defaultValue: i18n.t('auto.poranne_wstawanie_twoj_or', { defaultValue: i18n.t('auto.poranne_wstawanie_twoj_or', { defaultValue: "🌅 Poranne wstawanie... Twój organizm włącza Zjawisko Brzasku. Zapisuję, że w ostatnich dniach u Ciebie to częste." }) }) }));
    } else if (lastHourDec > 3 && lastHourDec < 8 && lastTrendNum > 5 && currentCob === 0 && currentPob === 0) {
        insights.push(i18n.t('auto.prawdopodobnie_organizm_budzi', { defaultValue: i18n.t('auto.prawdopodobnie_organizm_b', { defaultValue: i18n.t('auto.prawdopodobnie_organizm_b', { defaultValue: "🌅 Prawdopodobnie organizm budzi Cię właśnie hormonami porannymi. Tzw. zjawisko brzasku, rośniemy nawet bez jedzenia." }) }) }));
    }

    const twoHoursAgoMs = latestTimeMs - (2 * 60 * 60 * 1000);
    const recentHypos = sorted.filter(l => (l.type === 'glucose' && (l.value || l.bg) < 70 && (l.timestamp || new Date(l.createdAt).getTime()) >= twoHoursAgoMs));
    if (discoveredRules.somogyiEnabled && recentHypos.length > 0 && lastTrendNum > 3) {
        insights.push(i18n.t('auto.uwaga_ostatnio_miales_hipo_wie', { defaultValue: i18n.t('auto.uwaga_ostatnio_miales_hip', { defaultValue: "🔄 Po wcześniejszym niskim odczycie na wykresie widać wyraźniejszy trend wzrostowy (tzw. odbicie w danych historycznych)." }) }));
    } else if (recentHypos.length > 0 && lastTrendNum > 6) {
        insights.push(i18n.t('auto.miales_przed_chwila_gleboki_sp', { defaultValue: i18n.t('auto.miales_przed_chwila_glebo', { defaultValue: "🔄 Na wykresie odnotowano wcześniej głębszy spadek, po którym nastąpił szybki ruch odczytów w górę." }) }));
    }

    if (rules.insulinResistanceMultiplier && rules.insulinResistanceMultiplier > 1.1) insights.push(i18n.t('auto.w_moim_cenniku_twojego_uodporn', { defaultValue: i18n.t('auto.w_moim_cenniku_twojego_uo', { defaultValue: "💪 W ostatnich wpisach z dziennika widoczna jest nieco wolniejsza odpowiedź wykresu na zarejestrowane jednostki." }) }));
    else if (rules.insulinResistanceMultiplier && rules.insulinResistanceMultiplier < 0.9) insights.push(i18n.t('auto.moje_ukryte_wagi_mowia_ze_powi', { defaultValue: i18n.t('auto.moje_ukryte_wagi_mowia_ze', { defaultValue: "📉 Ostatnie wzorce w dzienniku wskazują na silniejszy spadek odczytów po zarejestrowanych wpisach." }) }));

    if (latestBg > 160 && currentIob > 1.5 && predictedNextHour > 160) {
        insights.push(i18n.t('auto.jest_wysoko_ale_uwaga_ustrzez', { defaultValue: i18n.t('auto.jest_wysoko_ale_uwaga_ust', { defaultValue: "📉 Odczyty utrzymują się wyżej, ale w dzienniku jest już zarejestrowana aktywna insulina w tle (IOB)." }) }));
    }

    if ((lastHourDec > 23 || lastHourDec < 5) && Math.abs(lastTrendNum) < 3 && latestBg > 90 && latestBg < 140) {
        insights.push(i18n.t('auto.widze_spokojna_i_udana_nocke_p', { defaultValue: i18n.t('auto.widze_spokojna_i_udana_no', { defaultValue: i18n.t('auto.widze_spokojna_i_udana_no', { defaultValue: "🌙 Widzę spokojną i udaną nockę. Parametry ucięte jak od sznurka do snu!" }) }) }));
    }

    let varianceSum = 0;
    if (countGlucose > 10) {
        const meanGlucose = sumGlucose / countGlucose;
        logsToAnalyze.forEach(l => {
            if (l.type === 'glucose' || l.bg) {
                varianceSum += Math.pow((l.value || l.bg) - meanGlucose, 2);
            }
        });
        const stdDev = Math.sqrt(varianceSum / countGlucose);
        const cv = (stdDev / meanGlucose) * 100;
        const bollingerUpper = Math.round(meanGlucose + (2 * stdDev));
        const bollingerLower = Math.max(40, Math.round(meanGlucose - (2 * stdDev)));

        if (latestBg > bollingerUpper && lastTrendNum > 3) insights.push(i18n.t('auto.oho_poszlismy_wyzej_niz_zaklad', { defaultValue: i18n.t('auto.oho_poszlismy_wyzej_niz_z', { defaultValue: i18n.t('auto.oho_poszlismy_wyzej_niz_z', { defaultValue: "📈 Oho, poszliśmy wyżej niż zakładałem! Cukier chyba poszukuje nowego miejsca żeby odpocząć, musisz zareagować." }) }) }));
        else if (latestBg < bollingerLower && lastTrendNum < -3) insights.push(i18n.t('auto.cukier_zapikowal_ostrzej_niz_m', { defaultValue: i18n.t('auto.cukier_zapikowal_ostrzej', { defaultValue: i18n.t('auto.cukier_zapikowal_ostrzej', { defaultValue: "📉 Cukier zapikował ostrzej niż można by sądzić! Polecam szybko zabezpieczyć się węglowodanami." }) }) }));

        if (cv > 33 && meanGlucose > 80 && countGlucose > 30) insights.push(i18n.t('auto.hej_jedziemy_na_sporym_roller', { defaultValue: i18n.t('auto.hej_jedziemy_na_sporym_ro', { defaultValue: i18n.t('auto.hej_jedziemy_na_sporym_ro', { defaultValue: "🎢 Hej, jedziemy na sporym roller-coasterze. Zwróć większą uwagę na wcześniejsze podanie insuliny by ograniczyć piki!" }) }) }));
        else if (cv < 15 && countGlucose > 30) insights.push(i18n.t('auto.chcialbym_ci_bardzo_podziekowa', { defaultValue: i18n.t('auto.chcialbym_ci_bardzo_podzi', { defaultValue: i18n.t('auto.chcialbym_ci_bardzo_podzi', { defaultValue: "🏆 Chciałbym Ci bardzo podziękować - Twoje wykresy trzymają tak mało huśtawek, to powód do zadowolenia!" }) }) }));
    }

    if (currentCob > 50 && latestBg > 150 && lastTrendNum > 4 && currentIob < Math.max(1, currentCob / 15)) {
         insights.push(i18n.t('raw.wegle', { cob: Math.round(currentCob), defaultValue: `🚀 Ostrzegam! Masz sporo węgli zgromadzonych do zjedzenia (${Math.round(currentCob)}g), ale brak ubezpieczenia insulinowego, i idzie do góry. Działaj!` }));
    }

    const threeHoursAgoForBasal = latestTimeMs - (3 * 60 * 60 * 1000);
    const recentMealsOrBoluses = sorted.filter(l => (l.type === 'meal' || l.type === 'bolus' || l.type === 'insulin') && (l.timestamp || new Date(l.createdAt).getTime()) >= threeHoursAgoForBasal);
    if (recentMealsOrBoluses.length === 0 && lastTrendNum > 3 && latestBg > 130 && latestBg < 200 && currentIob === 0 && currentCob === 0) {
        const isEnBasal = i18n.language && i18n.language.startsWith('en');
        insights.push(isEnBasal
            ? "🧗 Glucose is rising slowly without recent food or active insulin (fasting drift). Consider discussing baseline/basal settings with your doctor."
            : "🧗 Obserwuję powolny wzrost glikemii bez posiłku i aktywnej insuliny (luka metaboliczna). Warto skonsultować z lekarzem ustawienia przepływu podstawowego (bazy).");
    }

    if (currentFob > 15 || currentPob > 20) insights.push(i18n.t('auto.mam_u_siebie_zapisana_mase_tlu', { defaultValue: i18n.t('auto.mam_u_siebie_zapisana_mas', { defaultValue: i18n.t('auto.mam_u_siebie_zapisana_mas', { defaultValue: "⚠️ Mam u siebie zapisaną masę tłuszczów lub białek czekającą by się strawić! Zwracaj uwagę na ukryte wyskoki potraw za ok. 3-4 godziny - efekt pizzy wisi w powietrzu!" }) }) }));

    const last4h = sorted.filter(l => (l.timestamp || new Date(l.createdAt).getTime()) > (latestTimeMs - 4 * 3600000));
    const recentBolusesIn4h = last4h.filter(l => l.type === 'bolus' || l.type === 'insulin');
    const totalRecentBolus = recentBolusesIn4h.reduce((sum, b) => sum + (b.value || b.insulin || 0), 0);
    
    if (latestBg > 200 && totalRecentBolus > 1.5 && lastTrendNum >= -1 && currentIob > 0.5) {
        const highCounts = last4h.filter(l => (l.type === 'glucose' || l.bg) && (l.value || l.bg) > 180).length;
        const totalCounts = last4h.filter(l => l.type === 'glucose' || l.bg).length;
        if (highCounts > 0 && highCounts / (totalCounts || 1) > 0.8) {
            insights.push(i18n.t('raw.utknal', { bolus: totalRecentBolus, defaultValue: `🚨 UWAGA! Cukier utknął wysoko i nie idzie w dół nawet przy podanych ${totalRecentBolus}j insuliny od 4 godzin. Istnieje powód by zerknąć na miejsce wkłucia, mogła wygiąć się kaniula!` }));
        }
    } else if (isTcnOrUltra && avgBias > 28 && totalRecentBolus > 1.0 && latestBg > 160) {
        // GlikoSense Ultra Positive Bias Drift insight
        const isEn = i18n.language && i18n.language.startsWith('en');
        insights.push(isEn 
            ? `🚨 GlikoSense Ultra noted sustained readings above forecast (+${Math.round(avgBias)} mg/dL). Review recent entries and check infusion set status.`
            : `🚨 GlikoSense Ultra odnotowało utrzymujące się odczyty powyżej prognozy (+${Math.round(avgBias)} mg/dL). Przejrzyj ostatnie wpisy i sprawdź stan sprzętu / wkłucia.`);
    }

    if (currentIob > 3 && latestBg < 110 && lastTrendNum < -5 && currentCob < 10) {
        insights.push(i18n.t('auto.trend_leci_masz_solidny_ladune', { defaultValue: i18n.t('auto.trend_leci_masz_solidny_l', { defaultValue: i18n.t('auto.trend_leci_masz_solidny_l', { defaultValue: "🎯 Trend leci! Masz solidny ładunek aktywnej insuliny w ciele i ani trochę zabezpieczonych węglowodanów w żołądku. Koniecznie zjedz ok. 15g soku lub glukozy!" }) }) }));
    }

    // Calculate Peak & Trough in predictionCurve
    let peakObj = { value: Math.round(latestBg), timestamp: latestTimeMs };
    let troughObj = { value: Math.round(latestBg), timestamp: latestTimeMs };
    if (predictionCurve && predictionCurve.length > 0) {
      let maxVal = -1;
      let minVal = 999;
      predictionCurve.forEach(p => {
        if (p.value > maxVal) { maxVal = p.value; peakObj = { value: Math.round(p.value), timestamp: p.timestamp }; }
        if (p.value < minVal) { minVal = p.value; troughObj = { value: Math.round(p.value), timestamp: p.timestamp }; }
      });
    }

    // Guardrail medyczny Ochrony Hipo:
    // 1. Jeśli cukier jest wysoki (>130 mg/dL) i IOB nie pokrywa drastycznego spadku do normy, to NIE MA hipo
    // 2. Jeśli cukier jest już < 70, to jest AKTYWNA hipoglikemia
    // 3. Alert jest włączany tylko gdy min. punkt trajektorii lub prognoza 1h/2h faktycznie zagraża spadkiem < 75 mg/dL
    const userIsf = Number(rules.isf || rules.insulinSensitivityFactor) > 0 ? Number(rules.isf || rules.insulinSensitivityFactor) : 35;
    const isCurrentSugarHigh = latestBg > 130 && (latestBg - (currentIob * userIsf)) > 80 && lastTrendNum > -3;
    const isCurrentSugarLow = latestBg > 0 && latestBg < 70;
    const riskOfHypo = isCurrentSugarLow || (!isCurrentSugarHigh && (
      troughObj.value < 75 ||
      predictedNextHour < 75 ||
      predictedNext2Hours < 75 ||
      (latestBg <= 95 && lastTrendNum < -2.5 && predictedNextHour < 85)
    ));

    if (isCurrentSugarLow) {
        insights.push(i18n.t('auto.odczyt_ponizej_progu', { bg: Math.round(latestBg), defaultValue: `⚠️ Odczyt poniżej dolnego progu docelowego (${Math.round(latestBg)} mg/dL). Sprawdź bieżący pomiar.` }));
    } else if (riskOfHypo) {
        const hypoPhrases = [
            i18n.t('auto.prognoza_spadku_glikemii', { defaultValue: "⚠️ Przewidywany spadek w kierunku dolnej granicy zakresu docelowego. Zwróć uwagę na odczyty CGM." }),
            i18n.t('auto.odczyty_spadkowe_norma', { defaultValue: "⚠️ Odczyty wykazują tendencję spadkową. Monitoruj trend glikemii." }),
            i18n.t('auto.zblizanie_do_dolnego_progu', { defaultValue: "⚠️ Glikemia zbliża się do dolnego progu docelowego." })
        ];
        insights.push(hypoPhrases[Math.floor(Math.random() * hypoPhrases.length)]);
    } else if (predictedNextHour > 180 || latestBg > 180) {
        const hyperPhrases = [
            i18n.t('auto.trend_wzrostowy_powyzej_normy', { defaultValue: "📈 Trend wskazuje na wzrost powyżej górnej granicy zakresu docelowego." }),
            i18n.t('auto.odczyty_powyzej_celu', { defaultValue: "📈 Odczyty wykazują tendencję zwyżkową powyżej ustalonego zakresu." }),
            i18n.t('auto.przewidywany_wzrost_glikemii', { defaultValue: "📈 Przewidywany wzrost glikemii ponad docelowy zakres. Sprawdź zarejestrowane posiłki." })
        ];
        insights.push(hyperPhrases[Math.floor(Math.random() * hyperPhrases.length)]);
    } else {
        const normalPhrases = [
            i18n.t('auto.glikemia_w_normie_stabilna', { defaultValue: "✨ Glikemia utrzymuje się stabilnie w docelowym zakresie (TIR)." }),
            i18n.t('auto.stabilny_przebieg_odczytow', { defaultValue: "✨ Krok po kroku – stabilny i równomierny profil glikemii." }),
            i18n.t('auto.optymalna_strefa_docelowa', { defaultValue: "✨ Odczyty w optymalnej strefie docelowej. Stabilny trend." })
        ];
        insights.push(normalPhrases[Math.floor(Math.random() * normalPhrases.length)]);
    }

    // Mutual Exclusivity Guardrail dla Wniosków GlikoSense:
    const isStateHigh = latestBg > 160 || (latestBg > 130 && lastTrendNum > 1 && predictedNextHour > 160);
    const isStateLow = isCurrentSugarLow || riskOfHypo || latestBg < 75;

    insights = Array.from(new Set(insights));
    if (isStateHigh) {
        // Cukier jest wysoki - usuwamy sprzeczne wnioski o niedocukrzeniu, piciu soku, wysiłku fizycznym i ratunkowej glukozie
        insights = insights.filter(ins => {
            const lower = ins.toLowerCase();
            return !(
                lower.includes('hipo') || 
                lower.includes('soku') || 
                lower.includes('łyk') || 
                lower.includes('zlecieć') || 
                lower.includes('zapikował') || 
                lower.includes('wylatujesz na dół') || 
                lower.includes('niski poziom') ||
                lower.includes('trzyma się niżej') ||
                lower.includes('trzyma sie nizej') ||
                lower.includes('ukryty wysiłek') ||
                lower.includes('ukryty wysilek')
            );
        });
    } else if (isStateLow) {
        // Cukier jest niski - usuwamy sprzeczne wnioski o hiperglikemii, terenie wysokich cukrów czy homeostazie
        insights = insights.filter(ins => {
            const lower = ins.toLowerCase();
            return !(lower.includes('teren wysokich') || lower.includes('hiperglikemi') || lower.includes('utknął wysoko') || lower.includes('homeostaz') || lower.includes('wzrost powyżej') || lower.includes('równowagi'));
        });
    }

    // Stacking detection
    let stackingAlert: { isStacking: boolean; timeAgoMin?: number } | null = null;
    if (recentBolusesIn4h.length >= 2 && currentIob > 1.0) {
      const sortedB = [...recentBolusesIn4h].sort((a,b) => (b.timestamp || new Date(b.createdAt).getTime()) - (a.timestamp || new Date(a.createdAt).getTime()));
      const lastB = sortedB[0];
      const prevB = sortedB[1];
      const diffMin = Math.round(((lastB.timestamp || new Date(lastB.createdAt).getTime()) - (prevB.timestamp || new Date(prevB.createdAt).getTime())) / 60000);
      if (diffMin < 120) {
         stackingAlert = { isStacking: true, timeAgoMin: diffMin };
      }
    }

    const accuracyValue = Math.max(5, Math.round(100 * Math.exp(-avgErrorInMgDl / 80)));

    const nutriMeals = Object.entries(mealPatterns).map(([name, stats]: [string, any]) => {
      const spikes = stats.spikes || 0;
      const count = stats.count || 1;
      const avgMaxBg = stats.totalMaxBg ? stats.totalMaxBg / count : (spikes > 0 ? 185 : 140);
      const avgCorrections = stats.totalCorrections ? (stats.totalCorrections / count) : 0;
      const avgReturnTime = stats.totalReturnTime ? Math.round(stats.totalReturnTime / count) : 0;

      let baseScore = 100;
      if (avgMaxBg > 140 && avgMaxBg <= 180) {
        baseScore = 100 - ((avgMaxBg - 140) * 0.5);
      } else if (avgMaxBg > 180 && avgMaxBg <= 250) {
        baseScore = 80 - ((avgMaxBg - 180) * 0.57);
      } else if (avgMaxBg > 250) {
        baseScore = Math.max(10, 40 - ((avgMaxBg - 250) * 0.3));
      }

      const correctionPenalty = avgCorrections * 8;
      const toleranceScore = Math.max(5, Math.min(100, Math.round(baseScore - correctionPenalty)));
      
      let category: 'golden' | 'tricky' | 'neutral' = 'neutral';
      if (toleranceScore >= 75) category = 'golden';
      else category = 'tricky';

      let consistencyIndex = 85;
      if (count === 1) {
        if (spikes === 0 && avgMaxBg <= 150) {
          consistencyIndex = 92;
        } else if (spikes === 0) {
          consistencyIndex = 80;
        } else {
          consistencyIndex = 65;
        }
      } else {
        const successRatio = (count - spikes) / count;
        if (spikes === 0) {
          consistencyIndex = Math.min(98, 90 + Math.min(8, count * 2));
        } else if (spikes === count) {
          consistencyIndex = 85;
        } else {
          const variance = Math.abs(successRatio - 0.5);
          consistencyIndex = Math.round(50 + (variance * 70));
        }
      }

      return {
        name,
        count,
        spikes,
        avgMaxBg: Math.round(avgMaxBg),
        toleranceScore,
        consistencyIndex,
        category,
        avgCorrections: Math.round(avgCorrections * 10) / 10,
        avgReturnTime: avgReturnTime > 0 ? avgReturnTime : 90
      };
    });

    const goldenMeals = nutriMeals.filter(m => m.category === 'golden').sort((a, b) => b.toleranceScore - a.toleranceScore);
    const trickyMeals = nutriMeals.filter(m => m.category === 'tricky').sort((a, b) => a.toleranceScore - b.toleranceScore);
    const overallTolerance = nutriMeals.length > 0
      ? Math.round(nutriMeals.reduce((sum, m) => sum + m.toleranceScore, 0) / nutriMeals.length)
      : 100;

    const nutriProfile = {
      overallTolerance,
      goldenMeals,
      trickyMeals,
      allMeals: nutriMeals,
      updatedAt: Date.now()
    };

    self.postMessage({ 
      type: 'result', 
      payload: {
        predictedNextHour: Math.round(predictedNextHour),
        predictedNext2Hours: Math.round(predictedNext2Hours),
        predictedNext6Hours: Math.round(predictedNext6Hours),
        predictedPeak: peakObj,
        predictedTrough: troughObj,
        stackingAlert,
        riskOfHypo,
        insights,
        accuracy: accuracyValue,
        datasetSize: datasetSizeFromStorage || dataset.length,
        analyzedPeriod: mode === 'quick' ? 'Ostatnie 36h' : 'Ostatnie ~4–5 dni',
        predictionCurve: predictionCurve.map(p => ({ ...p, value: Math.round(p.value) })),
        metrics: { iob: currentIob, cob: currentCob, carbSensitivity: Math.round(carbSensitivity), insulinSensitivity: Math.round(insulinSensitivity), gmiPercentage: gmiPercentage > 0 ? parseFloat(gmiPercentage.toFixed(2)) : undefined, avgBias: Math.round(avgBias) },
        learnedPkParams: rules.pkParams,
        discoveredRules,
        nutriProfile,
        engineMode,
        engineStatus,
        glucoseCount: totalGlucoseCount,
        didTrain,
        modelParams: model ? model.countParams() : 0,
        epochsTrained: actualEpochsTrained,
        avgError: Math.round(avgErrorInMgDl),
        unseenMae: (typeof prevHoldoutMae === 'number' && Number.isFinite(prevHoldoutMae)) ? Math.round(prevHoldoutMae) : undefined
      } 
    });

  } catch (error: any) {
    if (error && error.message && (error.message.includes('dimension') || error.message.includes('shape'))) {
      // Shape mismatch due to old model version restore from backup. 
      // Delete the corrupted model from IndexedDB.
      try { tf.io.removeModel('indexeddb://glikosense-lstm-v5'); } catch(e) {}
      try { tf.io.removeModel('indexeddb://glikosense-tcn-v4-pad-fix'); } catch(e) {}
      try { tf.io.removeModel('indexeddb://glikosense-ultra-v2'); } catch(e) {}
    }
    self.postMessage({ type: 'error', error: error.message });
  }
};






