import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  X, Activity, Dumbbell, Bike, Waves, Mountain, Wind, Play, Clock, Info, Footprints, Music, Trophy, Target, History, Calendar,
  Flame, CircleDot, Sun, Gamepad2, GraduationCap, Zap, Sparkles, PartyPopper, ArrowLeft
} from 'lucide-react';
import { cn, getEffectiveUid } from '../lib/utils';
import { Haptics } from '../lib/haptics';
import { cureBentoDirectional } from '../lib/cureMotion';
import SegmentedButton from './common/SegmentedButton';
import { db } from '../lib/firebase';
import { doc, setDoc, collection, addDoc, serverTimestamp, query, orderBy, limit, deleteDoc, getDocs } from 'firebase/firestore';
import { useQueryClient } from '@tanstack/react-query';
import { useGlikoTraining } from '../hooks/queries/useGlikoTraining';
import { LineChart, Line, XAxis, YAxis, ResponsiveContainer, Tooltip } from 'recharts';
import { Trash2, TrendingDown, TrendingUp, Minus } from 'lucide-react';
import { useTranslation } from "react-i18next";
import i18n from "../i18n";
import { toast } from "react-hot-toast";
import { dbService } from '../services/databaseService';
import { useLogsStore } from '../stores/useLogsStore';
import { CureWaveLoader } from './common/CureSkeleton';

interface GlikoTrainingProps {
  isOpen?: boolean;
  onClose?: () => void;
  isGlassmorphic?: boolean;
  user?: any;
  settings?: any;
  setSettings?: any;
  currentSugar?: number | null;
}

export const getSports = () => [
  {
    id: 'gym',
    name: i18n.t('auto.silownia_trening_silowy', { defaultValue: i18n.t('auto.silownia_trening_silowy', { defaultValue: "Siłownia (Trening Siłowy)" }) }),
    icon: Dumbbell,
    color: 'text-rose-500',
    bg: 'bg-rose-500/10',
    border: 'border-rose-500/20',
    effect: i18n.t('auto.czesto_podnosi_poziom_cukru', { defaultValue: i18n.t('auto.czesto_podnosi_poziom_cuk', { defaultValue: "Często podnosi poziom cukru" }) }),
    description: i18n.t('auto.krotki_intensywny_wysilek_uwal', { defaultValue: i18n.t('auto.krotki_intensywny_wysilek', { defaultValue: "Krótki, intensywny wysiłek uwalnia adrenalinę, która stymuluje wątrobę do wyrzutu glukozy. Często powoduje niespodziewane wzrosty glikemii w trakcie i po treningu." }) }),
    tips: [
      i18n.t('auto.mozesz_potrzebowac_malego_bolu', { defaultValue: "Wyrzut hormonów stresowych może podnosić cukier – skonsultuj z lekarzem strategię zabezpieczenia wysiłku beztlenowego." }),
      i18n.t('auto.uwazaj_na_opoznione_spadki_cuk', { defaultValue: i18n.t('auto.uwazaj_na_opoznione_spadk', { defaultValue: "Uważaj na opóźnione spadki cukru (nawet do 24h po)." }) }),
      i18n.t('auto.nie_zaczynaj_treningu_z_wysoki', { defaultValue: i18n.t('auto.nie_zaczynaj_treningu_z_w', { defaultValue: "Nie zaczynaj treningu z wysokim cukrem (powyżej 250 mg/dL)." }) })
    ]
  },
  {
    id: 'run',
    name: i18n.t('auto.bieganie_kardio', { defaultValue: 'Bieganie / Cardio' }),
    icon: Flame,
    color: 'text-blue-500',
    bg: 'bg-blue-500/10',
    border: 'border-blue-500/20',
    effect: i18n.t('auto.szybki_spadek_cukru', { defaultValue: 'Szybki spadek cukru' }),
    description: i18n.t('auto.wysilek_tlenowy_aerobowy_gwalt', { defaultValue: i18n.t('auto.wysilek_tlenowy_aerobowy', { defaultValue: "Wysiłek tlenowy (aerobowy) gwałtownie spala glukozę, zwiększając wrażliwość na insulinę. Cukier może spadać w trakcie całego treningu." }) }),
    tips: [
      i18n.t('auto.zmniejsz_dawke_insuliny_przed', { defaultValue: "Wysiłek tlenowy gwałtownie przyspiesza wchłanianie glukozy – omów z diabetologiem modyfikację dawek okołotreningowych." }),
      i18n.t('auto.miej_przy_sobie_szybko_przyswa', { defaultValue: i18n.t('auto.miej_przy_sobie_szybko_pr', { defaultValue: "Miej przy sobie szybko przyswajalne węglowodany (soki, żele)." }) }),
      'Kontroluj cukier co 20-30 minut w trakcie biegu.'
    ]
  },
  {
    id: 'bike',
    name: i18n.t('auto.jazda_na_rowerze', { defaultValue: 'Jazda na Rowerze' }),
    icon: Bike,
    color: 'text-emerald-700 dark:text-emerald-400',
    bg: 'bg-emerald-500/10',
    border: 'border-transparent',
    effect: i18n.t('auto.umiarkowany_spadek', { defaultValue: 'Umiarkowany spadek' }),
    description: i18n.t('auto.ciagly_wysilek_aerobowy_obniza', { defaultValue: i18n.t('auto.ciagly_wysilek_aerobowy_o', { defaultValue: "Ciągły wysiłek aerobowy obniża poziom glukozy, choć zazwyczaj nieco wolniej niż intensywne bieganie. Oczywiście zależy od intensywności (np. interwały mogą działać jak siłownia)." }) }),
    tips: [
      i18n.t('auto.jedz_male_porcje_weglowodanow', { defaultValue: i18n.t('auto.jedz_male_porcje_weglowod', { defaultValue: "Jedz małe porcje węglowodanów w trakcie jazdy (węglowodany złożone)." }) }),
      i18n.t('auto.zmniejsz_baze_o_30_50_min_1_5h', { defaultValue: "Wysiłek ciągły zwiększa wrażliwość na insulinę – omów z lekarzem stosowanie tymczasowej bazy pompy przed dłuższą trasą." }),
    ]
  },
  {
    id: 'swim',
    name: i18n.t('auto.plywanie', { defaultValue: i18n.t('auto.plywanie', { defaultValue: "Pływanie" }) }),
    icon: Waves,
    color: 'text-sky-700 dark:text-sky-400',
    bg: 'bg-sky-500/10',
    border: 'border-transparent',
    effect: i18n.t('auto.szybki_spadek_cukru', { defaultValue: 'Szybki spadek cukru' }),
    description: i18n.t('auto.jeden_z_trudniejszych_do_kontr', { defaultValue: i18n.t('auto.jeden_z_trudniejszych_do', { defaultValue: "Jeden z trudniejszych do kontroli sportów. Zimna woda, opór i angażowanie wszystkich partii ciała powodują szybkie spalanie energii." }) }),
    tips: [
      i18n.t('auto.sprawdzaj_cukier_przed_wejscie', { defaultValue: i18n.t('auto.sprawdzaj_cukier_przed_we', { defaultValue: "Sprawdzaj cukier przed wejściem i zaraz po wejściu z wody." }) }),
      i18n.t('auto.bezpieczny_poziom_do_rozpoczec', { defaultValue: i18n.t('auto.bezpieczny_poziom_do_rozp', { defaultValue: "Bezpieczny poziom do rozpoczęcia to często pow. 150 mg/dL." }) }),
      i18n.t('auto.sensory_i_pompy_moga_tracic_za', { defaultValue: i18n.t('auto.sensory_i_pompy_moga_trac', { defaultValue: "Sensory i pompy mogą tracić zasięg lub odklejać się pod wodą." }) })
    ]
  },
  {
    id: 'mountain',
    name: i18n.t('auto.spacer_po_gorach', { defaultValue: i18n.t('auto.spacer_po_gorach', { defaultValue: "Spacer po górach" }) }),
    icon: Mountain,
    color: 'text-amber-700 dark:text-amber-400',
    bg: 'bg-amber-500/10',
    border: 'border-transparent',
    effect: i18n.t('auto.dlugotrwaly_spadek', { defaultValue: i18n.t('auto.dlugotrwaly_spadek', { defaultValue: "Długotrwały spadek" }) }),
    description: i18n.t('auto.wysilek_o_niskiej_do_sredniej', { defaultValue: i18n.t('auto.wysilek_o_niskiej_do_sred', { defaultValue: "Wysiłek o niskiej do średniej intensywności rozłożony na wiele godzin. Prowadzi do wyczerpania zapasów glikogenu wegetatywnego i nocnych spadków cukru." }) }),
    tips: [
      i18n.t('auto.zmniejsz_baze_na_czas_wedrowki', { defaultValue: "Wielogodzinny marsz wyczerpuje rezerwy glikogenu – skonsultuj z lekarzem bezpieczne ustawienia bazy na czas wędrówek." }),
      i18n.t('auto.podjadaj_regularnie_weglowodan', { defaultValue: i18n.t('auto.podjadaj_regularnie_weglo', { defaultValue: "Podjadaj regularnie węglowodany złożone (np. batony owsiane)." }) }),
      i18n.t('auto.zabezpiecz_insuline_przed_skra', { defaultValue: i18n.t('auto.zabezpiecz_insuline_przed', { defaultValue: "Zabezpiecz insulinę przed skrajnymi temperaturami." }) })
    ]
  },
  {
    id: 'football',
    name: i18n.t('auto.pilka_nozna', { defaultValue: i18n.t('auto.pilka_nozna', { defaultValue: "Piłka Nożna" }) }),
    icon: CircleDot,
    color: 'text-emerald-700 dark:text-emerald-400',
    bg: 'bg-emerald-500/10',
    border: 'border-transparent',
    effect: i18n.t('auto.mieszany_spadek_wzrost', { defaultValue: 'Mieszany (spadek/wzrost)' }),
    description: i18n.t('auto.wysilek_interwalowy_sprinty_mo', { defaultValue: i18n.t('auto.wysilek_interwalowy_sprin', { defaultValue: "Wysiłek interwałowy. Sprinty mogą powodować wyrzuty adrenaliny (wzrosty), ale ogólny bilans często prowadzi do spadku cukru po meczu." }) }),
    tips: [
      'Kontroluj cukier w przerwie meczu.',
      i18n.t('auto.miej_zel_pod_reka_przy_linii_b', { defaultValue: i18n.t('auto.miej_zel_pod_reka_przy_li', { defaultValue: "Miej żel pod ręką przy linii bocznej." }) }),
      i18n.t('auto.uwazaj_na_hipoglikemie_po_zako', { defaultValue: i18n.t('auto.uwazaj_na_hipoglikemie_po', { defaultValue: "Uważaj na hipoglikemię po zakończonym wysiłku." }) })
    ]
  },
  {
    id: 'basketball',
    name: i18n.t('auto.koszykowka', { defaultValue: i18n.t('auto.koszykowka', { defaultValue: "Koszykówka" }) }),
    icon: Target,
    color: 'text-amber-700 dark:text-amber-400',
    bg: 'bg-amber-500/10',
    border: 'border-transparent',
    effect: i18n.t('auto.wysoka_intensywnosc', { defaultValue: i18n.t('auto.wysoka_intensywnosc', { defaultValue: "Wysoka intensywność" }) }),
    description: i18n.t('auto.dynamiczny_sport_z_duza_ilosci', { defaultValue: i18n.t('auto.dynamiczny_sport_z_duza_i', { defaultValue: "Dynamiczny sport z dużą ilością skoków i sprintów. Bardzo szybko zużywa zapasy energii." }) }),
    tips: [
      i18n.t('auto.zredukuj_bolus_do_posilku_prze', { defaultValue: "Zwróć uwagę na ilość aktywnej insuliny (IOB) przed rozpoczęciem dynamicznej gry." }),
      i18n.t('auto.uzupelniaj_plyny_i_elektrolity', { defaultValue: i18n.t('auto.uzupelniaj_plyny_i_elektr', { defaultValue: "Uzupełniaj płyny i elektrolity." }) }),
    ]
  },
  {
    id: 'tennis',
    name: i18n.t('auto.tenis', { defaultValue: 'Tenis' }),
    icon: Zap,
    color: 'text-teal-700 dark:text-teal-400',
    bg: 'bg-teal-500/10',
    border: 'border-transparent',
    effect: i18n.t('auto.dlugotrwaly_wysilek', { defaultValue: i18n.t('auto.dlugotrwaly_wysilek', { defaultValue: "Długotrwały wysiłek" }) }),
    description: i18n.t('auto.mecz_moze_trwac_od_godziny_do', { defaultValue: i18n.t('auto.mecz_moze_trwac_od_godzin', { defaultValue: "Mecz może trwać od godziny do trzech. Wymaga stałego dopływu energii i skupienia." }) }),
    tips: [
      i18n.t('auto.podjadaj_male_porcje_w_trakcie', { defaultValue: i18n.t('auto.podjadaj_male_porcje_w_tr', { defaultValue: "Podjadaj małe porcje w trakcie przerw między gemami." }) }),
      i18n.t('auto.emocje_stres_meczowy_moga_podn', { defaultValue: i18n.t('auto.emocje_stres_meczowy_moga', { defaultValue: "Emocje (stres meczowy) mogą podnosić cukier." }) })
    ]
  },
  {
    id: 'yoga',
    name: i18n.t('auto.joga', { defaultValue: 'Joga / Pilates' }),
    icon: Sun,
    color: 'text-violet-700 dark:text-violet-400',
    bg: 'bg-violet-500/10',
    border: 'border-transparent',
    effect: i18n.t('auto.stabilizacja_spadek', { defaultValue: 'Stabilizacja / Lekki spadek' }),
    description: i18n.t('auto.wysilek_statyczny_skupiony_na', { defaultValue: i18n.t('auto.wysilek_statyczny_skupion', { defaultValue: "Wysiłek statyczny, skupiony na oddechu i rozciąganiu. Zazwyczaj działa stabilizująco na poziom cukru." }) }),
    tips: [
      i18n.t('auto.idealny_sport_przy_wahaniach', { defaultValue: 'Idealny sport przy lekkich wahaniach glikemii.' }),
      i18n.t('auto.pamietaj_ze_niektore_pozycje_n', { defaultValue: i18n.t('auto.pamietaj_ze_niektore_pozy', { defaultValue: "Pamiętaj, że niektóre pozycje (np. odwrócone) wymagają stabilnego cukru." }) })
    ]
  },
  {
    id: 'walk',
    name: i18n.t('auto.marsz_spacer', { defaultValue: 'Spacer / Marsz' }),
    icon: Footprints,
    color: 'text-slate-500',
    bg: 'bg-slate-500/10',
    border: 'border-slate-500/20',
    effect: i18n.t('auto.delikatny_spadek', { defaultValue: 'Delikatny spadek' }),
    description: i18n.t('auto.najbezpieczniejsza_forma_ruchu', { defaultValue: i18n.t('auto.najbezpieczniejsza_forma', { defaultValue: "Najbezpieczniejsza forma ruchu. Pomaga obniżyć cukier po posiłku bez ryzyka gwałtownej hipoglikemii." }) }),
    tips: [
      i18n.t('auto.swietny_sposob_na_zbicie_wysok', { defaultValue: i18n.t('auto.swietny_sposob_na_zbicie', { defaultValue: "Świetny sposób na zbicie \"wysokiego\" po kolacji." }) }),
      i18n.t('auto.wystarczy_15_20_minut_by_zauwa', { defaultValue: i18n.t('auto.wystarczy_15_20_minut_by', { defaultValue: "Wystarczy 15-20 minut, by zauważyć różnicę." }) })
    ]
  },
  {
    id: 'dance',
    name: i18n.t('auto.taniec', { defaultValue: 'Taniec' }),
    icon: Music,
    color: 'text-pink-500',
    bg: 'bg-pink-500/10',
    border: 'border-pink-500/20',
    effect: i18n.t('auto.spalanie_cardio', { defaultValue: 'Spalanie cardio' }),
    description: i18n.t('auto.pol_godziny_intensywnego_tanca', { defaultValue: i18n.t('auto.pol_godziny_intensywnego', { defaultValue: "Pół godziny intensywnego tańca to duży wysiłek energetyczny." }) }),
    tips: [
      i18n.t('auto.baw_sie_dobrze_ale_zerkaj_na_s', { defaultValue: i18n.t('auto.baw_sie_dobrze_ale_zerkaj', { defaultValue: "Baw się dobrze, ale zerkaj na sensor!" }) }),
      i18n.t('auto.alkohol_przy_tancu_np_na_impre', { defaultValue: i18n.t('auto.alkohol_przy_tancu_np_na', { defaultValue: "Alkohol przy tańcu (np. na imprezie) drastycznie zwiększa ryzyko hipo." }) })
    ]
  },
  {
    id: 'playroom',
    name: i18n.t('auto.bawialnia_plac_zabaw', { defaultValue: 'Bawialnia / Plac zabaw' }),
    icon: PartyPopper,
    color: 'text-indigo-500',
    bg: 'bg-indigo-500/10',
    border: 'border-indigo-500/20',
    effect: i18n.t('auto.bardzo_szybki_spadek', { defaultValue: 'Bardzo szybki spadek' }),
    description: i18n.t('auto.szalenstwo_dzieci_w_bawialni', { defaultValue: 'Szaleństwo w małpim gaju, skakanie na trampolinach czy bieganie po placu zabaw to gigantyczny wydatek energetyczny dla dzieci.' }),
    tips: [
      i18n.t('auto.zdejmij_pompe_lub_zabezpiecz', { defaultValue: 'Zdejmij pompę (jeśli to możliwe) lub solidnie zabezpiecz wkłucie przed wyrwaniem.' }),
      i18n.t('auto.prowadz_profilaktyczne_podjada', { defaultValue: 'Profilaktycznie podjadaj małe przekąski bez insuliny (np. chrupki, sok).' }),
      i18n.t('auto.uwaga_na_adrenalina_plac', { defaultValue: 'Emocje mogą maskować objawy hipoglikemii - sprawdzaj cukier częściej!' })
    ]
  },
  {
    id: 'pe_class',
    name: i18n.t('auto.lekcja_wf', { defaultValue: 'Lekcja W-F' }),
    icon: GraduationCap,
    color: 'text-sky-500',
    bg: 'bg-sky-500/10',
    border: 'border-sky-500/20',
    effect: i18n.t('auto.umiarkowany_do_szybkiego_spade', { defaultValue: 'Umiarkowany/Szybki spadek' }),
    description: i18n.t('auto.szkolne_zajecia_sportowe', { defaultValue: 'Szkolne zajęcia sportowe o zmiennej intensywności (od rozgrzewki po gry zespołowe).' }),
    tips: [
      i18n.t('auto.zmniejsz_bolus_sniadaniowy', { defaultValue: 'Przed porannym wysiłkiem fizycznym omów z lekarzem prowadzącym plan zabezpieczenia posiłku przedlekcyjnego.' }),
      i18n.t('auto.zawsze_glukoza_w_plecaku', { defaultValue: 'Zawsze miej przy sobie w plecaku glukozę lub sok.' })
    ]
  },
  {
    id: 'rollerblades',
    name: i18n.t('auto.rolki_lyzwy', { defaultValue: 'Rolki / Łyżwy' }),
    icon: Wind,
    color: 'text-teal-500',
    bg: 'bg-teal-500/10',
    border: 'border-teal-500/20',
    effect: i18n.t('auto.staly_spadek', { defaultValue: 'Stały spadek' }),
    description: i18n.t('auto.angazuje_cale_cialo_szczegolni', { defaultValue: 'Angażuje całe ciało, szczególnie nogi i tułów. Spala dużo glukozy podobnie do jazdy na rowerze.' }),
    tips: [
      i18n.t('auto.uwazaj_na_urazy_sensorow_przy_', { defaultValue: 'Uważaj na urazy sensorów przy ewentualnych upadkach.' }),
      i18n.t('auto.podjadaj_weglowodany_zlozone_c', { defaultValue: 'Podjadaj węglowodany złożone co 40 minut jazdy.' })
    ]
  }
];

export const SPORTS = getSports();

const TrainingChart = ({ user, startTime, endTime, startSugar, endSugar }: { user: any, startTime: number, endTime?: number, startSugar?: number, endSugar?: number }) => {
  const { t } = useTranslation();
  const [data, setData] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    let isMounted = true;
    const fetchData = async () => {
      try {
        const tMin = startTime - (15 * 60 * 1000);
        const tMax = (endTime || Date.now()) + (15 * 60 * 1000);

        // 1. Sprawdź najpierw pamięć podręczną Zustand / SQLite store (błyskawiczne i offline)
        const storeLogs = useLogsStore.getState().logs || [];
        const localMatches = storeLogs.filter((l: any) => 
          l.type === 'glucose' && 
          typeof l.value === 'number' && 
          l.timestamp >= tMin && 
          l.timestamp <= tMax
        );

        if (localMatches.length >= 2) {
          const sorted = [...localMatches].sort((a, b) => a.timestamp - b.timestamp);
          const timeLocale = i18n.language?.startsWith('en') ? 'en-US' : 'pl-PL';
          const points = sorted.map((doc: any) => ({
            time: new Date(doc.timestamp).toLocaleTimeString(timeLocale, { hour: '2-digit', minute: '2-digit' }),
            value: doc.value
          }));
          if (isMounted) {
            setData(points);
            setIsLoading(false);
          }
          return;
        }

        // 2. Fallback do Firestore bez konieczności tworzenia indeksu kompozytowego (filtrowanie w pamięci)
        if (user) {
          const logsRef = collection(db, 'users', getEffectiveUid(user), 'logs');
          const q = query(
            logsRef,
            orderBy('timestamp', 'desc'),
            limit(150)
          );
          const snapshot = await getDocs(q);
          const matchingDocs = snapshot.docs
            .map(d => d.data())
            .filter((d: any) => d.type === 'glucose' && typeof d.value === 'number' && d.timestamp >= tMin && d.timestamp <= tMax)
            .sort((a: any, b: any) => a.timestamp - b.timestamp);

          const timeLocale = i18n.language?.startsWith('en') ? 'en-US' : 'pl-PL';
          const points = matchingDocs.map((doc: any) => ({
            time: new Date(doc.timestamp).toLocaleTimeString(timeLocale, { hour: '2-digit', minute: '2-digit' }),
            value: doc.value
          }));

          if (isMounted) {
            setData(points);
          }
        }
      } catch (err) {
        console.warn("Błąd ładowania punktów glikemii dla treningu:", err);
      } finally {
        if (isMounted) {
          setIsLoading(false);
        }
      }
    };

    fetchData();
    return () => {
      isMounted = false;
    };
  }, [user, startTime, endTime]);

 if (isLoading) return <div className="h-20 flex items-center justify-center"><CureWaveLoader /></div>;
 if (data.length < 2) return null;

 const isRising = endSugar && startSugar ? endSugar > startSugar : false;
 const isFalling = endSugar && startSugar ? endSugar < startSugar : false;

 return (
 <div className="mt-4 pt-4 border-t border-slate-100 dark:border-white/5">
 <div className="flex items-center justify-between mb-2">
 <span className="text-[9px] font-black text-slate-400">{t('auto.przebieg_glikemii', { defaultValue: 'Przebieg Glikemii' })}</span>
 <div className="flex items-center gap-1">
 {isRising && <TrendingUp size={12} className="text-rose-500" />}
 {isFalling && <TrendingDown size={12} className="text-emerald-500" />}
 {!isRising && !isFalling && <Minus size={12} className="text-slate-400" />}
 <span className={cn("text-[10px] font-bold", isRising ? "text-rose-500" : isFalling ? "text-emerald-500" : "text-slate-400")}>
 {endSugar && startSugar ? `${(endSugar - startSugar) > 0 ? '+' : ''}${Math.round(endSugar - startSugar)} mg/dL` : '---'}
 </span>
 </div>
 </div>
 <div className="h-24 w-full">
 <ResponsiveContainer width="100%" height="100%" initialDimension={{ width: 300, height: 150 }}>
 <LineChart data={data}>
 <Line 
 type="monotone" 
 dataKey="value" 
 stroke={isFalling ? "#10b981" : isRising ? "#f43f5e" : "#6366f1"} 
 strokeWidth={3} 
 dot={false}
 animationDuration={1000}
 />
 <YAxis hide domain={['dataMin - 10', 'dataMax + 10']} />
 <XAxis dataKey="time" hide />
 <Tooltip 
 contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 4px 12px rgba(0,0,0,0.1)', fontSize: '10px', fontWeight: 'bold' }}
 labelStyle={{ display: 'none' }}
 />
 </LineChart>
 </ResponsiveContainer>
 </div>
 </div>
 );
};

export default function GlikoTraining({ isOpen, onClose, isGlassmorphic, user, settings, setSettings, currentSugar }: GlikoTrainingProps) {
  const { t, i18n: activeI18n } = useTranslation();
  const sportsList = React.useMemo(() => getSports(), [activeI18n.language]);
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState<'log' | 'info' | 'history'>('log');
  const [selectedSportInfo, setSelectedSportInfo] = useState<string | null>(null);
  const { data: trainingHistory = [] } = useGlikoTraining(user);

 const [selectedSportLog, setSelectedSportLog] = useState<string>(SPORTS[0].id);
 const [duration, setDuration] = useState('30');
 const [intensity, setIntensity] = useState<'low' | 'medium' | 'high'>('medium');

 const [localActiveTraining, setLocalActiveTraining] = useState<any>(() => {
   try {
     const s = localStorage.getItem('gliko_active_training');
     return s ? JSON.parse(s) : null;
   } catch (e) {
     return null;
   }
 });

 const activeTraining = settings?.activeTraining || localActiveTraining;
 const [nowTick, setNowTick] = useState(() => Date.now());

 useEffect(() => {
   if (!activeTraining?.startTime) return;
   setNowTick(Date.now());
   const id = setInterval(() => setNowTick(Date.now()), 30000);
   return () => clearInterval(id);
 }, [activeTraining?.startTime]);

 const getTrainingAdvice = () => {
 if (currentSugar === null || currentSugar === undefined) return null;
 const sport = sportsList.find(s => s.id === selectedSportLog);
 if (!sport) return null;

 const isAerobic = ['run', 'bike', 'swim', 'mountain', 'walk', 'dance', 'football', 'basketball', 'tennis', 'playroom', 'pe_class', 'rollerblades'].includes(selectedSportLog);
 const isStrength = selectedSportLog === 'gym';

 if (currentSugar < 100) {
 return {
 text: i18n.t('auto.cukier_jest_niski_zjedz_15_20g', { defaultValue: i18n.t('auto.cukier_jest_niski_zjedz_1', { defaultValue: "Cukier jest niski. Zjedz 15-20g węglowodanów prostych przed startem!" }) }),
 type: 'warning'
 };
 }

 if (isAerobic) {
 if (currentSugar > 250) return { text: i18n.t('auto.wysoki_cukier_sprawdz_ketony_p', { defaultValue: i18n.t('auto.wysoki_cukier_sprawdz_ket', { defaultValue: "Wysoki cukier. Sprawdź ketony przed intensywnym cardio!" }) }), type: 'danger' };
 if (currentSugar < 130) return { text: i18n.t('auto.dobry_moment_na_start_ale_miej', { defaultValue: i18n.t('auto.dobry_moment_na_start_ale', { defaultValue: "Dobry moment na start, ale miej pod ręką żel lub sok." }) }), type: 'info' };
 } else if (isStrength) {
 // Strength/Gym
 if (currentSugar > 230) return { text: i18n.t('auto.wysoka_glikemia_trening_silowy', { defaultValue: i18n.t('auto.wysoka_glikemia_trening_s', { defaultValue: "Wysoka glikemia. Trening siłowy może ją chwilowo podnieść przez adrenalinę." }) }), type: 'warning' };
 if (currentSugar >= 100 && currentSugar <= 180) return { text: i18n.t('auto.idealny_poziom_na_trening_silo', { defaultValue: i18n.t('auto.idealny_poziom_na_trening', { defaultValue: "Idealny poziom na trening siłowy." }) }), type: 'success' };
 }

 return { text: i18n.t('auto.glikemia_stabilna_pamietaj_o_m', { defaultValue: i18n.t('auto.glikemia_stabilna_pamieta', { defaultValue: "Glikemia stabilna. Pamiętaj o monitorowaniu w trakcie wysiłku." }) }), type: 'info' };
 };

  const handleStartTraining = async () => {
    Haptics.success();
    
    const now = Date.now();
    const trainingData = {
      sportId: selectedSportLog,
      startTime: now,
      duration: parseInt(duration) || 30,
      intensity,
      startSugar: currentSugar
    };

    // 1. Natychmiastowa aktualizacja stanu lokalnego (Optimistic UI)
    setLocalActiveTraining(trainingData);
    if (setSettings) {
      setSettings((prev: any) => ({
        ...(prev || {}),
        activeTraining: trainingData
      }));
    }
    try {
      localStorage.setItem('gliko_active_training', JSON.stringify(trainingData));
    } catch (e) {}

    const sportName = sportsList.find(s => s.id === selectedSportLog)?.name || 'Trening';

    const startLog = {
      id: 'training_' + now,
      type: 'activity',
      value: parseInt(duration) || 30,
      timestamp: now,
      createdAt: new Date(now).toISOString(),
      notes: i18n.t('auto.start_treningu_var0_inten', { 
        defaultValue: "Start treningu: {{var0}} (Intensywność: {{var1}}). Cukier: {{var2}} mg/dL", 
        var0: sportName, 
        var1: intensity === 'low' ? 'Lekka' : intensity === 'medium' ? i18n.t('auto.srednia', { defaultValue: "Średnia" }) : 'Wysoka', 
        var2: currentSugar || '---' 
      }),
      sportId: selectedSportLog,
      intensity: intensity,
      source: 'glikotrening'
    };

    // 2. Dodaj wpis do głównej bazy lokalnej (SQLite) i wyślij event
    try {
      await dbService.saveLog(startLog);
    } catch (e) {}
    window.dispatchEvent(new CustomEvent('localLogAdd', { detail: startLog }));

    toast.success(t('auto.tr_started', { defaultValue: "Rozpoczęto trening! 🏃‍♂️" }));

    // 3. Synchronizacja z chmurą jeśli użytkownik jest zalogowany
    if (user) {
      try {
        const uid = getEffectiveUid(user);
        const historyRef = collection(db, 'users', uid, 'trainings');
        const docRef = await addDoc(historyRef, {
          ...trainingData,
          timestamp: serverTimestamp(),
          isCompleted: false
        });

        // Natychmiast zaktualizuj lokalny stan o trainingId, aby zakończenie nie zostawiało wiszącego wpisu LIVE
        const withId = { ...trainingData, trainingId: docRef.id };
        setLocalActiveTraining(withId);
        if (setSettings) {
          setSettings((prev: any) => ({
            ...(prev || {}),
            activeTraining: withId
          }));
        }
        try {
          localStorage.setItem('gliko_active_training', JSON.stringify(withId));
        } catch (e) {}

        const settingsRef = doc(db, 'users', uid, 'settings', 'profile');
        await setDoc(settingsRef, {
          activeTraining: withId
        }, { merge: true });

        const logsRef = collection(db, 'users', uid, 'logs');
        await addDoc(logsRef, {
          ...startLog,
          createdAt: serverTimestamp()
        });

        queryClient.invalidateQueries({ queryKey: ['glikoTraining'] });
        queryClient.invalidateQueries({ queryKey: ['fbLogs'] });
      } catch (err) {
        console.warn("Błąd zapisu treningu w chmurze:", err);
      }
    }
  };

  const handleEndTraining = async () => {
    Haptics.success();
    const now = Date.now();
    const currentActive = activeTraining || localActiveTraining;
    
    const actualDuration = currentActive?.startTime 
      ? Math.max(1, Math.round((now - currentActive.startTime) / 60000))
      : (currentActive?.duration || 30);
    
    const sportName = sportsList.find(s => s.id === currentActive?.sportId)?.name || 'Trening';
    const startSugarVal = currentActive?.startSugar ? `${currentActive.startSugar}` : '---';
    const endSugarVal = currentSugar ? `${currentSugar}` : '---';

    const endLog = {
      id: 'training_end_' + now,
      type: 'activity',
      value: actualDuration,
      timestamp: now,
      createdAt: new Date(now).toISOString(),
      notes: `Trening ukończony: ${sportName} (${actualDuration} min). Cukier: ${startSugarVal} ➔ ${endSugarVal} mg/dL`,
      sportId: currentActive?.sportId,
      intensity: currentActive?.intensity,
      isCompleted: true,
      source: 'glikotrening'
    };

    // 1. Zapisz wpis ukończenia w SQLite i wyślij zdarzenie
    try {
      await dbService.saveLog(endLog);
    } catch (e) {}
    window.dispatchEvent(new CustomEvent('localLogAdd', { detail: endLog }));

    // 2. Czyść stan aktywnego treningu
    setLocalActiveTraining(null);
    if (setSettings) {
      setSettings((prev: any) => ({
        ...(prev || {}),
        activeTraining: null
      }));
    }
    try {
      localStorage.removeItem('gliko_active_training');
    } catch (e) {}

    toast.success(t('auto.tr_finished', { defaultValue: "Trening zakończony i zapisany w historii! 🏆" }));

    // 3. Zaktualizuj chmurę
    if (user && currentActive) {
      try {
        const uid = getEffectiveUid(user);
        if (currentActive.trainingId) {
          const trainingRef = doc(db, 'users', uid, 'trainings', currentActive.trainingId);
          await setDoc(trainingRef, {
            endTime: now,
            endSugar: currentSugar,
            isCompleted: true,
            actualDuration
          }, { merge: true });
        }

        const settingsRef = doc(db, 'users', uid, 'settings', 'profile');
        await setDoc(settingsRef, {
          activeTraining: null
        }, { merge: true });

        const logsRef = collection(db, 'users', uid, 'logs');
        await addDoc(logsRef, {
          ...endLog,
          createdAt: serverTimestamp()
        });

        queryClient.invalidateQueries({ queryKey: ['glikoTraining'] });
        queryClient.invalidateQueries({ queryKey: ['fbLogs'] });
      } catch (err) {
        console.warn("Błąd zakończenia treningu w chmurze:", err);
      }
    }
  };

  const handleDeleteTraining = async (trainingId: string) => {
    if (!user) return;
    Haptics.warning();
    try {
      const uid = getEffectiveUid(user);
      
      // Natychmiastowa aktualizacja interfejsu (Optimistic UI)
      queryClient.setQueryData(['glikoTraining', uid], (old: any[]) => {
        return (old || []).filter(item => item.id !== trainingId);
      });

      const trainingRef = doc(db, 'users', uid, 'trainings', trainingId);
      await deleteDoc(trainingRef);
      queryClient.invalidateQueries({ queryKey: ['glikoTraining'] });
      toast.success(t('auto.usunieto_trening', { defaultValue: "Usunięto trening z historii!" }));
    } catch (error) {
      console.error("Error deleting training:", error);
      queryClient.invalidateQueries({ queryKey: ['glikoTraining'] });
      toast.error(t('auto.blad_usuwania', { defaultValue: "Nie udało się usunąć treningu" }));
    }
  };

 if (isOpen === false) return null;

 const motionEnabled = !settings?.ecoMode;

 return (
 <div className="pb-20 space-y-4">
 <div
   style={cureBentoDirectional('scale', 0, motionEnabled).style}
   className={cn("flex items-center justify-between mb-2 mt-2 px-2", cureBentoDirectional('scale', 0, motionEnabled).className)}
 >
 <div>
 <h2 className="text-xl font-black text-slate-800 dark:text-white flex items-center gap-2">
 <Activity className="text-emerald-500" size={24} /> {t('auto.glikotrening', { defaultValue: 'GlikoTrening' })}
 </h2>
 <p className="text-sm font-medium text-slate-500">{t('auto.zarządzaj_aktywnością', { defaultValue: i18n.t('auto.zarzadzaj_aktywnoscia', { defaultValue: "Zarządzaj aktywnością" }) })}</p>
 </div>
 {onClose && (
 <button
 onClick={() => {
 Haptics.light();
 onClose();
 }}
 className="p-2 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 transition-colors"
 >
 <X size={20} />
 </button>
 )}
 </div>

 {/* MDR_DISCLAIMER_TRAINING */}
      <div
        style={cureBentoDirectional('left', 70, motionEnabled).style}
        className={cn("mx-2 mb-2 p-3 rounded-2xl bg-sky-500/10 border-0 text-[9.5px] text-sky-800 dark:text-sky-200 flex items-start gap-2.5", cureBentoDirectional('left', 70, motionEnabled).className)}
      >
        <Info size={15} className="text-sky-500 shrink-0 mt-0.5" />
        <p className="leading-relaxed">
          <strong>{t('mdr.educational_module', { defaultValue: 'Moduł edukacyjno-rejestracyjny' })}:</strong> {t('mdr.training_disclaimer', { defaultValue: 'Porady dotyczące sportu mają charakter wyłącznie ogólnoinformacyjny. Aplikacja nie oblicza dawek leków ani nie instruuje o zmianach terapii. Zawsze stosuj się do indywidualnych zaleceń Twojego diabetologa.' })}
        </p>
      </div>
      <div
        style={cureBentoDirectional('right', 110, motionEnabled).style}
        className={cn("px-2", cureBentoDirectional('right', 110, motionEnabled).className)}
      >
        <SegmentedButton
          size="sm"
          value={activeTab}
          onChange={(val) => { Haptics.selection(); setActiveTab(val as 'log' | 'info' | 'history'); }}
          options={[
            { value: 'log', label: t('auto.rejestruj', { defaultValue: 'Rejestruj' }), icon: <Play size={14} /> },
            { value: 'info', label: t('auto.wiedza', { defaultValue: 'Wiedza' }), icon: <Info size={14} /> },
            { value: 'history', label: t('auto.historia', { defaultValue: 'Historia' }), icon: <History size={14} /> },
          ]}
        />
      </div>

 <div className="px-2">
 <AnimatePresence mode="wait">
 {activeTab === 'log' && (
 <motion.div
 key="log"
 initial={false}
 animate={{ opacity: 1 }}
 exit={{ opacity: 0 }}
 transition={{ duration: 0.12 }}
 className="space-y-6"
 >
 {activeTraining ? (
 <div className="p-6 rounded-[2.25rem] border-0 bg-emerald-500/10 dark:bg-emerald-500/12 space-y-6 text-center">
 <div className="w-20 h-20 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 rounded-full flex items-center justify-center mx-auto relative">
 <Activity className="animate-pulse" size={40} />
 <div className="absolute inset-0 rounded-full border-4 border-emerald-500/20 border-t-emerald-600 dark:border-t-emerald-400 animate-spin" />
 </div>
 <div>
 <h3 className="text-xl font-black text-slate-800 dark:text-white uppercase tracking-tight">{t('auto.trwa_trening', { defaultValue: 'Trwa Trening' })}</h3>
 <p className="text-sm font-bold text-emerald-700 dark:text-emerald-400">
 {sportsList.find(s => s.id === activeTraining.sportId)?.name || i18n.t('auto.aktywnosc', { defaultValue: i18n.t('auto.aktywnosc', { defaultValue: "Aktywność" }) })}
 </p>
 </div>
 <div className="flex justify-center items-center gap-6 text-slate-500 dark:text-slate-400">
 <div className="flex flex-col items-center">
 <span className="text-[10px] font-black opacity-60">{t('auto.czas', { defaultValue: 'Czas' })}</span>
 <span className="text-lg font-black text-slate-700 dark:text-slate-200 tabular-nums">
 {activeTraining.startTime ? `${Math.max(0, Math.floor((nowTick - activeTraining.startTime) / 60000))}m` : `${activeTraining.duration}m`}
 </span>
 <span className="text-[9px] font-bold opacity-60 tabular-nums">/{activeTraining.duration}m</span>
 </div>
 <div className="w-px h-8 bg-slate-200 dark:bg-white/10" />
 <div className="flex flex-col items-center">
 <span className="text-[10px] font-black opacity-60">{t('auto.intensywność', { defaultValue: i18n.t('auto.intensywnosc', { defaultValue: "Intensywność" }) })}</span>
 <span className="text-lg font-black text-slate-700 dark:text-slate-200 capitalize">
 {activeTraining.intensity === 'low' ? 'Lekka' : activeTraining.intensity === 'medium' ? i18n.t('auto.srednia', { defaultValue: i18n.t('auto.srednia', { defaultValue: "Średnia" }) }) : 'Wysoka'}
 </span>
 </div>
 </div>
 <button
 onClick={handleEndTraining}
 className="w-full sm:w-auto sm:px-10 mx-auto bg-rose-500 text-white rounded-full py-4 font-black text-sm shadow-xl shadow-rose-500/20 active:scale-95 transition-transform flex items-center justify-center"
 >
 
 {t('auto.zakończ_trening', { defaultValue: i18n.t('auto.zakoncz_trening', { defaultValue: "Zakończ trening" }) })}
 </button>
 </div>
 ) : (
 <>
 <div className="space-y-4 lg:grid lg:grid-cols-12 lg:gap-5 lg:space-y-0 lg:items-start">
 <div
   style={cureBentoDirectional('left', 140, motionEnabled).style}
   className={cn(
     "lg:col-span-7 min-w-0 glass p-5 rounded-[2.5rem] border-0 shadow-[0_10px_24px_-10px_rgba(15,23,42,0.12)] dark:shadow-[0_12px_26px_-10px_rgba(0,0,0,0.55)] space-y-4",
     cureBentoDirectional('left', 140, motionEnabled).className
   )}
 >
 <h3 className="text-sm font-black text-slate-800 dark:text-white">{t('auto.wybierz_dyscyplinę', { defaultValue: i18n.t('auto.wybierz_dyscypline', { defaultValue: "Wybierz dyscyplinę" }) })}</h3>
 <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 items-stretch">
 {sportsList.map(sport => {
 const Icon = sport.icon;
 const isSelected = selectedSportLog === sport.id;
 return (
 <motion.div
 key={sport.id}
 layout
 role="button"
 tabIndex={0}
 onClick={() => {
 Haptics.light();
 setSelectedSportLog(sport.id);
 }}
 onKeyDown={(e) => {
 if (e.key === 'Enter' || e.key === ' ') {
 e.preventDefault();
 Haptics.light();
 setSelectedSportLog(sport.id);
 }
 }}
 transition={{
 layout: { duration: 0.38, ease: [0.22, 1, 0.36, 1] },
 }}
 className={cn(
 "p-3 rounded-[1.5rem] border-0 text-left cursor-pointer transition-colors duration-200 flex flex-col gap-2 overflow-hidden",
 isSelected
 ? cn("col-span-2 sm:col-span-2 bg-white dark:bg-slate-900 ring-1 ring-emerald-500/35 shadow-sm")
 : "bg-slate-100/85 dark:bg-slate-800/60 text-slate-700 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800"
 )}
 >
 <motion.div layout="position" className="flex items-center justify-between gap-2">
 <div className={cn("w-8 h-8 rounded-xl flex items-center justify-center shrink-0", isSelected ? cn(sport.bg, sport.color) : "bg-white/70 dark:bg-slate-900/50 text-slate-500 dark:text-slate-400")}>
 <Icon size={17} />
 </div>
 <span className={cn("text-[9px] font-bold px-2 py-0.5 rounded-full truncate max-w-[130px]", isSelected ? cn(sport.bg, sport.color) : "bg-white/60 dark:bg-slate-900/40 text-slate-500 dark:text-slate-400")}>
 {sport.effect}
 </span>
 </motion.div>

 <motion.div layout="position" className="min-w-0">
 <span className={cn("font-bold leading-tight block truncate", isSelected ? "text-sm text-slate-900 dark:text-white" : "text-xs")}>
 {sport.name}
 </span>
 </motion.div>

 <AnimatePresence initial={false}>
 {isSelected && (
 <motion.div
 key={`log-desc-${sport.id}`}
 initial={{ opacity: 0, height: 0 }}
 animate={{ opacity: 1, height: 'auto', transition: { duration: 0.34, ease: [0.22, 1, 0.36, 1] } }}
 exit={{ opacity: 0, height: 0, transition: { duration: 0.22, ease: [0.32, 0.72, 0, 1] } }}
 className="overflow-hidden"
 >
 <p className="text-[11.5px] text-slate-600 dark:text-slate-300 leading-relaxed pt-0.5">
 {sport.description}
 </p>
 {sport.tips?.length > 0 && (
 <ul className={cn("mt-2 p-2.5 rounded-2xl space-y-1.5", sport.bg)}>
 {sport.tips.slice(0, 2).map((tip, tipIdx) => (
 <li key={tipIdx} className="flex items-start gap-1.5 text-[10.5px] font-medium text-slate-700 dark:text-slate-200 leading-snug">
 <span className={cn("font-black shrink-0", sport.color)}>•</span>
 <span>{tip}</span>
 </li>
 ))}
 </ul>
 )}
 </motion.div>
 )}
 </AnimatePresence>
 </motion.div>
 );
 })}
 </div>
 </div>

 <div
   style={cureBentoDirectional('right', 220, motionEnabled).style}
   className={cn("lg:col-span-5 min-w-0 space-y-4", cureBentoDirectional('right', 220, motionEnabled).className)}
 >
 <div className="glass p-5 rounded-[2.5rem] border-0 shadow-[0_10px_24px_-10px_rgba(15,23,42,0.12)] dark:shadow-[0_12px_26px_-10px_rgba(0,0,0,0.55)] space-y-4">
 <h3 className="text-sm font-black text-slate-800 dark:text-white uppercase tracking-tight flex items-center gap-2">
 <Clock size={16} className="text-slate-400" /> {t('auto.czas_trwania', { defaultValue: 'Czas trwania' })}
 </h3>
 <div className="flex items-center gap-3">
 {['15', '30', '45', '60'].map(mins => (
 <button
 key={mins}
 onClick={() => { Haptics.light(); setDuration(mins); }}
 className={cn(
 "flex-1 py-3 rounded-2xl border-0 text-center transition-all font-bold text-sm shadow-xs",
 duration === mins 
 ? "bg-emerald-600 text-white shadow-sm" 
 : "bg-slate-100/85 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-700"
 )}
 >
 {mins}m
 </button>
 ))}
 </div>
 <div className="pt-2">
 <h3 className="text-sm font-black text-slate-800 dark:text-white uppercase tracking-tight mb-3">{t('auto.intensywność', { defaultValue: i18n.t('auto.intensywnosc', { defaultValue: "Intensywność" }) })}</h3>
 <div className="flex gap-2">
 <button
 onClick={() => { Haptics.light(); setIntensity('low'); }}
 className={cn("flex-1 py-2 rounded-xl text-xs font-black transition-all border-0", intensity === 'low' ? "bg-amber-100 text-amber-700 dark:bg-amber-900/35 dark:text-amber-300 shadow-xs" : "bg-slate-100/80 dark:bg-slate-800/60 text-slate-500")}
 >{t('auto.lekka', { defaultValue: 'Lekka' })}</button>
 <button
 onClick={() => { Haptics.light(); setIntensity('medium'); }}
 className={cn("flex-1 py-2 rounded-xl text-xs font-black transition-all border-0", intensity === 'medium' ? "bg-orange-100 text-orange-700 dark:bg-orange-900/35 dark:text-orange-300 shadow-xs" : "bg-slate-100/80 dark:bg-slate-800/60 text-slate-500")}
 >{t('auto.umiarkowana', { defaultValue: 'Umiarkowana' })}</button>
 <button
 onClick={() => { Haptics.light(); setIntensity('high'); }}
 className={cn("flex-1 py-2 rounded-xl text-xs font-black transition-all border-0", intensity === 'high' ? "bg-rose-100 text-rose-700 dark:bg-rose-900/35 dark:text-rose-300 shadow-xs" : "bg-slate-100/80 dark:bg-slate-800/60 text-slate-500")}
 >{t('auto.wysoka', { defaultValue: 'Wysoka' })}</button>
 </div>
 </div>
 </div>

 {getTrainingAdvice() && (
 <motion.div 
 initial={{ opacity: 0, scale: 0.9 }}
 animate={{ opacity: 1, scale: 1 }}
 className={cn(
 "p-4 rounded-2xl border-0 shadow-xs text-xs font-bold leading-relaxed flex items-start gap-3",
 getTrainingAdvice()?.type === 'warning' ? "bg-amber-50/90 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300" :
 getTrainingAdvice()?.type === 'danger' ? "bg-rose-50/90 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300" :
 getTrainingAdvice()?.type === 'success' ? "bg-emerald-50/90 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300" :
 "bg-blue-50/90 text-blue-700 dark:bg-blue-500/15 dark:text-blue-300"
 )}
 >
 <Info size={16} className="shrink-0 mt-0.5" />
 <span>{getTrainingAdvice()?.text}</span>
 </motion.div>
 )}

 <button
 onClick={handleStartTraining}
 className="w-full bg-emerald-600 hover:bg-emerald-700 text-white rounded-full py-3.5 font-bold text-sm shadow-sm active:scale-95 transition-transform flex items-center justify-center gap-2 cursor-pointer"
 >
 <Play size={18} fill="currentColor" /> {t('auto.rozpocznij_trening', { defaultValue: 'Rozpocznij trening' })}
 </button>
 </div>
 </div>
 </>
 )}

 </motion.div>
 )}
 
 {activeTab === 'history' && (
 <motion.div
 key="history"
 initial={false}
 animate={{ opacity: 1 }}
 exit={{ opacity: 0 }}
 transition={{ duration: 0.12 }}
 className="space-y-4 pb-12 md:grid md:grid-cols-2 md:gap-3 md:space-y-0 md:items-start"
 >
 {trainingHistory.length === 0 ? (
 <div className="md:col-span-2 text-center py-12 opacity-50 space-y-4">
 <div className="w-16 h-16 bg-slate-100 dark:bg-slate-800 rounded-full flex items-center justify-center mx-auto">
 <History size={32} />
 </div>
 <p className="text-sm font-bold uppercase tracking-tight">{t('auto.brak_zapisanych_treningów', { defaultValue: i18n.t('auto.brak_zapisanych_treningow', { defaultValue: "Brak zapisanych treningów" }) })}</p>
 </div>
 ) : (
 trainingHistory.map((item, idx) => {
 const sport = sportsList.find(s => s.id === item.sportId);
 const Icon = sport?.icon || Activity;
 const dir = idx % 2 === 0 ? 'left' : 'right';
 const anim = cureBentoDirectional(dir, 80 + Math.min(idx, 8) * 55, motionEnabled);
 return (
 <motion.div 
 layout
 key={item.id} 
 style={anim.style}
 className={cn("glass p-4 rounded-3xl border-0 shadow-[0_8px_20px_-8px_rgba(15,23,42,0.1)] dark:shadow-[0_10px_22px_-8px_rgba(0,0,0,0.5)] relative overflow-hidden", anim.className)}
 >
 <div className="flex items-center gap-4">
 <div className={cn("w-12 h-12 rounded-2xl flex items-center justify-center shadow-sm", sport?.bg || "bg-slate-100")}>
 <Icon className={sport?.color || "text-slate-500"} size={20} />
 </div>
 <div className="flex-1 min-w-0">
 <div className="flex items-center gap-2">
 <h4 className="font-black text-sm text-slate-800 dark:text-white truncate uppercase tracking-tight">
 {sport?.name || 'Trening'}
 </h4>
 {!item.isCompleted && (
 <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
 )}
 </div>
 <div className="flex items-center gap-3 text-[10px] font-bold text-slate-500">
 <span className="flex items-center gap-1"><Clock size={10} /> {item.actualDuration || item.duration} {t('auto.min', { defaultValue: 'min' })}</span>
 <span className="flex items-center gap-1 uppercase tracking-tighter">
 {item.intensity === 'low' ? 'Lekka' : item.intensity === 'medium' ? i18n.t('auto.srednia', { defaultValue: i18n.t('auto.srednia', { defaultValue: "Średnia" }) }) : 'Wysoka'}
 </span>
 </div>
 </div>
 <div className="text-right flex flex-col items-end gap-1">
 <div className="flex items-center gap-2">
 <button 
 onClick={() => handleDeleteTraining(item.id)}
 className="p-1.5 rounded-lg text-slate-300 hover:text-rose-500 hover:bg-rose-500/10 transition-all"
 >
 <Trash2 size={14} />
 </button>
 </div>
 <div className="text-[9px] font-bold text-slate-400 capitalize">
 {item.timestamp?.toDate ? new Date(item.timestamp.toDate()).toLocaleDateString(i18n.language?.startsWith('en') ? 'en-US' : 'pl-PL', { day: 'numeric', month: 'short' }) : '---'}
 </div>
 </div>
 </div>

 <div className="grid grid-cols-2 gap-2 mt-4">
 <div className="bg-slate-50 dark:bg-white/5 p-2 rounded-2xl">
 <div className="text-[8px] font-black uppercase text-slate-400 mb-0.5">{t('auto.start', { defaultValue: 'Start' })}</div>
 <div className="text-xs font-black text-slate-700 dark:text-slate-200">{item.startSugar || '---'} <span className="text-[9px] opacity-60">{t('auto.mg_dl', { defaultValue: 'mg/dL' })}</span></div>
 </div>
 <div className="bg-slate-50 dark:bg-white/5 p-2 rounded-2xl">
 <div className="text-[8px] font-black uppercase text-slate-400 mb-0.5">{t('auto.koniec', { defaultValue: 'Koniec' })}</div>
 <div className="text-xs font-black text-slate-700 dark:text-slate-200">{item.endSugar || '---'} <span className="text-[9px] opacity-60">{t('auto.mg_dl', { defaultValue: 'mg/dL' })}</span></div>
 </div>
 </div>

 <TrainingChart 
 user={user}
 startTime={item.startTime}
 endTime={item.endTime} 
 startSugar={item.startSugar} 
 endSugar={item.endSugar} 
 />
 </motion.div>
 );
 })
 )}
 </motion.div>
 )}

 {activeTab === 'info' && (
 <motion.div
 key="info"
 initial={false}
 animate={{ opacity: 1 }}
 exit={{ opacity: 0 }}
 transition={{ duration: 0.12 }}
 className="space-y-4"
 >
 <div className="grid grid-cols-2 lg:grid-cols-3 gap-2.5 sm:gap-3 items-stretch">
 <div
   style={cureBentoDirectional('scale', 0, motionEnabled).style}
   className={cn("col-span-full mb-1", cureBentoDirectional('scale', 0, motionEnabled).className)}
 >
 <p className="text-xs sm:text-sm font-medium text-slate-500 dark:text-slate-400">
 {t('auto.rozmaite_wysiłki_fizyczne_mają_różn', { defaultValue: i18n.t('auto.rozmaite_wysilki_fizyczne', { defaultValue: "Rozmaite wysiłki fizyczne mają różny wpływ na poziom glukozy. Wybierz dyscyplinę, aby rozwinąć szczegóły." }) })}
 </p>
 </div>

 {sportsList.map((sport, idx) => {
 const Icon = sport.icon;
 const isExpanded = selectedSportInfo === sport.id;
 const colDir = idx % 2 === 0 ? 'left' : 'right';
 const anim = cureBentoDirectional(colDir, 50 + (idx % 3) * 45 + Math.floor(idx / 3) * 55, motionEnabled);
 return (
 <motion.div
 key={sport.id}
 layout
 role="button"
 tabIndex={0}
 onClick={() => {
 Haptics.light();
 setSelectedSportInfo(isExpanded ? null : sport.id);
 }}
 onKeyDown={(e) => {
 if (e.key === 'Enter' || e.key === ' ') {
 e.preventDefault();
 Haptics.light();
 setSelectedSportInfo(isExpanded ? null : sport.id);
 }
 }}
 transition={{
 layout: { duration: 0.42, ease: [0.22, 1, 0.36, 1] },
 }}
 style={anim.style}
 className={cn(
 "p-3.5 sm:p-4 rounded-[1.5rem] border-0 cursor-pointer group transition-colors duration-200 flex flex-col justify-between gap-2.5 overflow-hidden",
 isExpanded
 ? "col-span-2 lg:col-span-2 bg-white dark:bg-slate-900 shadow-sm ring-1 ring-slate-200/80 dark:ring-white/10"
 : isGlassmorphic
 ? "bg-white/45 dark:bg-white/5 hover:bg-white/65 dark:hover:bg-white/10"
 : "bg-slate-100/85 dark:bg-slate-800/55 hover:bg-slate-200/70 dark:hover:bg-slate-800/80",
 anim.className
 )}
 >
 <motion.div layout="position" className="flex items-start justify-between gap-2">
 <div className={cn("w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 transition-transform group-hover:scale-105", sport.bg, sport.color)}>
 <Icon size={20} />
 </div>
 <span className={cn("text-[9.5px] font-bold px-2.5 py-0.5 rounded-full truncate max-w-[130px] sm:max-w-[160px]", sport.bg, sport.color)}>
 {sport.effect}
 </span>
 </motion.div>

 <motion.div layout="position" className="min-w-0">
 <div className="flex items-center justify-between gap-2">
 <h3 className={cn("font-bold text-slate-800 dark:text-white leading-tight truncate", isExpanded ? "text-base sm:text-lg" : "text-[13px] sm:text-sm")}>
 {sport.name}
 </h3>
 {isExpanded && (
 <span className="text-[10px] font-bold text-slate-400 shrink-0">
 {t('auto.zwin', { defaultValue: 'Zwiń' })}
 </span>
 )}
 </div>

 {/* Na PC/tablecie opis widoczny od razu; na telefonie pojawia się po rozwinięciu */}
 <p className={cn(
 "text-xs text-slate-600 dark:text-slate-300 leading-relaxed mt-1.5",
 isExpanded ? "block" : "hidden md:line-clamp-3"
 )}>
 {sport.description}
 </p>
 </motion.div>

 <AnimatePresence initial={false}>
 {isExpanded && (
 <motion.div
 key={`tips-${sport.id}`}
 initial={{ opacity: 0, height: 0 }}
 animate={{ opacity: 1, height: 'auto', transition: { duration: 0.36, ease: [0.22, 1, 0.36, 1] } }}
 exit={{ opacity: 0, height: 0, transition: { duration: 0.24, ease: [0.32, 0.72, 0, 1] } }}
 className="overflow-hidden"
 >
 <div className={cn("mt-2 p-3.5 rounded-[1.25rem]", sport.bg)}>
 <h4 className={cn("text-[11px] font-bold mb-2", sport.color)}>
 {t('auto.praktyczne_wskazówki', { defaultValue: i18n.t('auto.praktyczne_wskazowki', { defaultValue: "Praktyczne wskazówki" }) })}
 </h4>
 <ul className="space-y-2">
 {sport.tips.map((tip, tipIdx) => (
 <li key={tipIdx} className="flex items-start gap-2">
 <div className={cn("w-5 h-5 rounded-full flex items-center justify-center shrink-0 mt-0.5 bg-white/85 dark:bg-slate-900/70", sport.color)}>
 <span className="text-[10px] font-bold">{tipIdx + 1}</span>
 </div>
 <span className="text-xs font-medium text-slate-700 dark:text-slate-200 leading-snug">{tip}</span>
 </li>
 ))}
 </ul>
 </div>
 </motion.div>
 )}
 </AnimatePresence>
 </motion.div>
 );
 })}
 </div>
 </motion.div>
 )}
 </AnimatePresence>
 </div>

 </div>
 );
}
