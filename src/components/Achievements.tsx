import React, { useState, useEffect, useMemo, useRef } from 'react';
import { useLogsStore } from '../stores/useLogsStore';
import { useAuthStore } from '../stores/useAuthStore';
import { useUserSettings, usePetStatus } from '../hooks/queries/useProfileData';
import { useQueryClient } from '@tanstack/react-query';
import { motion } from 'motion/react';
import { Medal, Trophy, Star, Target, Zap, ChevronLeft, Award, Clock, Coins, CheckCircle2, Lock, Sprout, Droplet, HelpCircle, Shield } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import i18n from '../i18n';
import { db } from '../lib/firebase';
import { doc, setDoc } from 'firebase/firestore';
import { getEffectiveUid, getTimestampMs, cn } from '../lib/utils';
import { SKINS } from '../data/petDatabase';
import { Haptics } from '../lib/haptics';
import toast from 'react-hot-toast';

interface AchievementsProps {
  user?: any;
  setTab: (t: string) => void;
  petData?: any;
}

interface RawAchievement {
  id: string;
  title: string;
  description: string;
  icon: React.ReactNode;
  barColor: string;
  iconBg: string;
  conditionMet: boolean;
  progress: number;
  max: number;
  requires?: string;
}

export default function Achievements({ user: propUser, setTab, petData: propPetData }: AchievementsProps) {
  const authUser = useAuthStore((state) => state.user);
  const user = propUser || authUser;
  const { data: userSettings } = useUserSettings(user) as any;
  const { data: fetchedPetData } = usePetStatus(user) as any;
  const petData = propPetData || fetchedPetData;
  const queryClient = useQueryClient();
  const logs = useLogsStore((state) => state.logs);
  const { t } = useTranslation();

  // Guard: Osiągnięcia i grywalizacja są dostępne wyłącznie w trybie dziecka
  useEffect(() => {
    if (userSettings && userSettings.childMode === false) {
      setTab('dashboard');
    }
  }, [userSettings, setTab]);

  // Trwałe osiągnięcia (zapisywane na stałe - raz odblokowane już nigdy nie znikają)
  const [persistedUnlocked, setPersistedUnlocked] = useState<string[]>(() => {
    try {
      const fromLocal = JSON.parse(localStorage.getItem('gliko_unlocked_achievements') || '[]');
      const fromPet = petData?.unlockedAchievements || [];
      return Array.from(new Set([...fromLocal, ...fromPet]));
    } catch {
      return petData?.unlockedAchievements || [];
    }
  });

  useEffect(() => {
    if (petData?.unlockedAchievements && Array.isArray(petData.unlockedAchievements)) {
      setPersistedUnlocked((prev) => {
        const merged = Array.from(new Set([...prev, ...petData.unlockedAchievements]));
        if (merged.length !== prev.length) {
          try {
            localStorage.setItem('gliko_unlocked_achievements', JSON.stringify(merged));
          } catch {
            // ignore
          }
          return merged;
        }
        return prev;
      });
    }
  }, [petData?.unlockedAchievements]);

  // Obliczenie statystyk z logów i zwierzaka (poprawne timestamp ms + WBT w linkedMeal + zakres TIR z ustawień)
  const stats = useMemo(() => {
    const mealLogs = logs.filter((l) => l.type === 'meal' || (l.type === 'bolus' && (l.linkedMeal?.carbs || (l as any).carbs)));
    const glucoseLogs = logs.filter((l) => l.type === 'glucose' && typeof l.value === 'number' && l.value > 0);
    const bolusLogs = logs.filter((l) => l.type === 'bolus');

    const targetMin = Number(userSettings?.targetMin) || 70;
    const targetMax = Number(userSettings?.targetMax) || 180;

    // Ocena TIR: liczymy z ostatnich 7 dni (jeśli jest min. 8 odczytów) lub z całości, aby historyczne dni nie blokowały postępu
    const sevenDaysAgo = Date.now() - 7 * 24 * 60 * 60 * 1000;
    const recentGlucose = glucoseLogs.filter((l) => getTimestampMs(l.timestamp) >= sevenDaysAgo);
    const tirSample = recentGlucose.length >= 8 ? recentGlucose : glucoseLogs;
    const inRange = tirSample.filter((l) => l.value >= targetMin && l.value <= targetMax).length;
    const tirRatio = tirSample.length > 0 ? (inRange / tirSample.length) * 100 : 0;

    // Pomiary nocne i poranne (poprawna konwersja ms)
    const nightReadings = glucoseLogs.filter((l) => {
      const h = new Date(getTimestampMs(l.timestamp)).getHours();
      return h >= 0 && h <= 4;
    }).length;

    const morningReadings = glucoseLogs.filter((l) => {
      const h = new Date(getTimestampMs(l.timestamp)).getHours();
      return h >= 5 && h <= 7;
    }).length;

    // Posiłki zaawansowane (z tłuszczem lub białkiem - zarówno na wpisie, jak i w linkedMeal/items)
    const detailedMeals = mealLogs.filter((l) => {
      const fat = (l.fat ?? 0) + (l.linkedMeal?.fat ?? 0);
      const protein = (l.protein ?? 0) + (l.linkedMeal?.protein ?? 0);
      const itemsHaveMacros = Array.isArray(l.items) && l.items.some((it: any) => (it.fat || 0) > 0 || (it.protein || 0) > 0);
      return fat > 0 || protein > 0 || itemsHaveMacros;
    }).length;

    const gardenHarvestedTotal = Math.max(
      Number(localStorage.getItem('gliko_garden_harvested_total') || 0),
      Number(petData?.gardenFood ?? (localStorage.getItem('gliko_garden_food') || 0))
    );
    const quizCompletedCount = Number(localStorage.getItem('gliko_quiz_completed_count') || 0);
    const todayKey = new Date().toISOString().split('T')[0];
    const todayWaterGlasses = Number(localStorage.getItem(`glikosense_hydration_${todayKey}`) || 0);

    return {
      totalMeals: mealLogs.length,
      totalBoluses: bolusLogs.length,
      totalGlucose: glucoseLogs.length,
      tirSampleCount: tirSample.length,
      tirRatio,
      nightReadings,
      morningReadings,
      detailedMeals,
      petLevel: Number(petData?.level || 1),
      petCoins: Number(petData?.coins || 0),
      gardenHarvestedTotal,
      quizCompletedCount,
      todayWaterGlasses,
    };
  }, [logs, petData, userSettings?.targetMin, userSettings?.targetMax]);

  // Lista osiągnięć (w tym kolejne etapy odblokowywane dopiero po zdobyciu wcześniejszych)
  const achievements = useMemo(() => {
    const rawList: RawAchievement[] = [
      {
        id: 'first_meal',
        title: 'Pierwsze Danie',
        description: i18n.t('auto.zapisz_swoj_pierwszy_posilek_w', { defaultValue: 'Zapisz swój pierwszy posiłek w aplikacji.' }),
        icon: <UtensilsIcon className="w-7 h-7 text-amber-500" />,
        barColor: 'bg-amber-500',
        iconBg: 'bg-amber-500/10',
        conditionMet: stats.totalMeals >= 1,
        progress: Math.min(stats.totalMeals, 1),
        max: 1,
      },
      {
        id: 'meal_explorer',
        title: 'Szef Kuchni',
        description: 'Zapisz 25 posiłków na talerzu lub w dzienniku.',
        icon: <UtensilsIcon className="w-7 h-7 text-orange-500" />,
        barColor: 'bg-orange-500',
        iconBg: 'bg-orange-500/10',
        conditionMet: stats.totalMeals >= 25,
        progress: Math.min(stats.totalMeals, 25),
        max: 25,
        requires: 'first_meal',
      },
      {
        id: 'detailed_meal',
        title: 'Dietetyk WBT',
        description: i18n.t('auto.oblicz_10_posilkow_z_uwzgledni', { defaultValue: 'Oblicz 10 posiłków z uwzględnieniem tłuszczów i białek (WBT).' }),
        icon: <Trophy className="w-7 h-7 text-orange-500" />,
        barColor: 'bg-orange-500',
        iconBg: 'bg-orange-500/10',
        conditionMet: stats.detailedMeals >= 10,
        progress: Math.min(stats.detailedMeals, 10),
        max: 10,
      },
      {
        id: 'tir_master',
        title: 'Snajper Glikemiczny',
        description: i18n.t('auto.osiagnij_ponad_65_czasu_w_norm', { defaultValue: 'Osiągnij ponad 65% czasu w normie (min. 8 pomiarów).' }),
        icon: <Target className="w-7 h-7 text-emerald-500" />,
        barColor: 'bg-emerald-500',
        iconBg: 'bg-emerald-500/10',
        conditionMet: stats.tirSampleCount >= 8 && stats.tirRatio >= 65,
        progress: stats.tirSampleCount > 0 ? Math.min(stats.tirRatio, 65) : 0,
        max: 65,
      },
      {
        id: 'tir_ninja',
        title: 'Cukrowy Ninja',
        description: i18n.t('auto.osiagnij_ponad_80_czasu_w_norm', { defaultValue: 'Osiągnij ponad 80% czasu w normie (min. 12 pomiarów).' }),
        icon: <Trophy className="w-7 h-7 text-teal-500" />,
        barColor: 'bg-teal-500',
        iconBg: 'bg-teal-500/10',
        conditionMet: stats.tirSampleCount >= 12 && stats.tirRatio >= 80,
        progress: stats.tirSampleCount >= 12 ? Math.min(stats.tirRatio, 80) : 0,
        max: 80,
        requires: 'tir_master',
      },
      {
        id: 'night_owl',
        title: 'Nocny Marek',
        description: i18n.t('auto.zarejestruj_5_pomiarow_w_nocy', { defaultValue: 'Zarejestruj 5 pomiarów w nocy (00:00 - 04:00).' }),
        icon: <Clock className="w-7 h-7 text-accent-500" />,
        barColor: 'bg-accent-500',
        iconBg: 'bg-accent-500/10',
        conditionMet: stats.nightReadings >= 5,
        progress: Math.min(stats.nightReadings, 5),
        max: 5,
      },
      {
        id: 'early_bird',
        title: 'Poranny Ptaszek',
        description: i18n.t('auto.zarejestruj_5_pomiarow_wczesny', { defaultValue: 'Zarejestruj 5 pomiarów wczesnym rankiem (05:00 - 07:00).' }),
        icon: <Clock className="w-7 h-7 text-sky-500" />,
        barColor: 'bg-sky-500',
        iconBg: 'bg-sky-500/10',
        conditionMet: stats.morningReadings >= 5,
        progress: Math.min(stats.morningReadings, 5),
        max: 5,
      },
      {
        id: 'glucose_tracker',
        title: i18n.t('auto.staly_monitoring', { defaultValue: 'Stały monitoring' }),
        description: i18n.t('auto.zaznacz_50_pomiarow_glikemii', { defaultValue: 'Zarejestruj 50 pomiarów glikemii.' }),
        icon: <Zap className="w-7 h-7 text-accent-500" />,
        barColor: 'bg-accent-500',
        iconBg: 'bg-accent-500/10',
        conditionMet: stats.totalGlucose >= 50,
        progress: Math.min(stats.totalGlucose, 50),
        max: 50,
      },
      {
        id: 'bolus_wizard',
        title: 'Mistrz Bolusa',
        description: 'Zarejestruj bolus 10 razy.',
        icon: <Medal className="w-7 h-7 text-violet-500" />,
        barColor: 'bg-violet-500',
        iconBg: 'bg-violet-500/10',
        conditionMet: stats.totalBoluses >= 10,
        progress: Math.min(stats.totalBoluses, 10),
        max: 10,
      },
      {
        id: 'bolus_cyborg',
        title: 'Cyber Trzustka',
        description: i18n.t('auto.kalkuluj_bolus_i_podaj_insulin', { defaultValue: 'Zarejestruj 50 wpisów bolusa.' }),
        icon: <Award className="w-7 h-7 text-fuchsia-500" />,
        barColor: 'bg-fuchsia-500',
        iconBg: 'bg-fuchsia-500/10',
        conditionMet: stats.totalBoluses >= 50,
        progress: Math.min(stats.totalBoluses, 50),
        max: 50,
        requires: 'bolus_wizard',
      },
      {
        id: 'consistent',
        title: 'Systematyczny',
        description: i18n.t('auto.dziennik_kompletny_glukoza_pos', { defaultValue: 'Dziennik kompletny: glukoza, posiłek i bolus.' }),
        icon: <Star className="w-7 h-7 text-amber-400" />,
        barColor: 'bg-amber-400',
        iconBg: 'bg-amber-400/10',
        conditionMet: stats.totalMeals > 0 && stats.totalGlucose > 0 && stats.totalBoluses > 0,
        progress: (stats.totalMeals > 0 ? 1 : 0) + (stats.totalGlucose > 0 ? 1 : 0) + (stats.totalBoluses > 0 ? 1 : 0),
        max: 3,
      },
      {
        id: 'rich_pet',
        title: i18n.t('auto.zamozny_gliko', { defaultValue: 'Zamożny Gliko' }),
        description: 'Zbierz 500 monet w grze i zadaniach.',
        icon: <Coins className="w-7 h-7 text-amber-500" />,
        barColor: 'bg-amber-500',
        iconBg: 'bg-amber-500/10',
        conditionMet: stats.petCoins >= 500,
        progress: Math.min(stats.petCoins, 500),
        max: 500,
      },
      {
        id: 'level_5',
        title: 'Mentor',
        description: i18n.t('auto.rozwin_swojego_stworka_do_5_po', { defaultValue: 'Rozwiń swojego zwierzaka do 5 poziomu.' }),
        icon: <Star className="w-7 h-7 text-accent-500" />,
        barColor: 'bg-accent-500',
        iconBg: 'bg-accent-500/10',
        conditionMet: stats.petLevel >= 5,
        progress: Math.min(stats.petLevel, 5),
        max: 5,
      },
      {
        id: 'level_10',
        title: t('auto.ach_level_10_title', { defaultValue: 'Opiekun Gliko' }),
        description: t('auto.ach_level_10_desc', { defaultValue: 'Rozwiń swojego zwierzaka do 10 poziomu.' }),
        icon: <Trophy className="w-7 h-7 text-emerald-500" />,
        barColor: 'bg-emerald-500',
        iconBg: 'bg-emerald-500/10',
        conditionMet: stats.petLevel >= 10,
        progress: Math.min(stats.petLevel, 10),
        max: 10,
        requires: 'level_5',
      },
      {
        id: 'level_15',
        title: t('auto.ach_level_15_title', { defaultValue: 'Strażnik Gliko' }),
        description: t('auto.ach_level_15_desc', { defaultValue: 'Rozwiń swojego zwierzaka do 15 poziomu (skrzydła!).' }),
        icon: <Shield className="w-7 h-7 text-accent-500" />,
        barColor: 'bg-accent-500',
        iconBg: 'bg-accent-500/10',
        conditionMet: stats.petLevel >= 15,
        progress: Math.min(stats.petLevel, 15),
        max: 15,
        requires: 'level_10',
      },
      {
        id: 'water_hero',
        title: t('auto.ach_water_hero_title', { defaultValue: 'Mistrz Nawodnienia' }),
        description: t('auto.ach_water_hero_desc', { defaultValue: 'Zarejestruj 8 szklanek wody (2000 ml) w ciągu dnia.' }),
        icon: <Droplet className="w-7 h-7 text-sky-500" />,
        barColor: 'bg-sky-500',
        iconBg: 'bg-sky-500/10',
        conditionMet: stats.todayWaterGlasses >= 8,
        progress: Math.min(stats.todayWaterGlasses, 8),
        max: 8,
      },
      {
        id: 'quiz_starter',
        title: t('auto.ach_quiz_starter_title', { defaultValue: 'Młody Odkrywca' }),
        description: t('auto.ach_quiz_starter_desc', { defaultValue: 'Ukończ swój pierwszy Quiz wiedzy Gliko.' }),
        icon: <HelpCircle className="w-7 h-7 text-amber-500" />,
        barColor: 'bg-amber-500',
        iconBg: 'bg-amber-500/10',
        conditionMet: stats.quizCompletedCount >= 1,
        progress: Math.min(stats.quizCompletedCount, 1),
        max: 1,
      },
      {
        id: 'quiz_master',
        title: t('auto.ach_quiz_master_title', { defaultValue: 'Profesor Gliko' }),
        description: t('auto.ach_quiz_master_desc', { defaultValue: 'Ukończ 5 Quizów wiedzy Gliko.' }),
        icon: <Award className="w-7 h-7 text-rose-500" />,
        barColor: 'bg-rose-500',
        iconBg: 'bg-rose-500/10',
        conditionMet: stats.quizCompletedCount >= 5,
        progress: Math.min(stats.quizCompletedCount, 5),
        max: 5,
        requires: 'quiz_starter',
      },
      {
        id: 'garden_keeper',
        title: t('auto.ach_garden_keeper_title', { defaultValue: 'Ogrodnik Gliko' }),
        description: t('auto.ach_garden_keeper_desc', { defaultValue: 'Zbierz przynajmniej 3 przekąski z Ogrodu TIR.' }),
        icon: <Sprout className="w-7 h-7 text-emerald-500" />,
        barColor: 'bg-emerald-500',
        iconBg: 'bg-emerald-500/10',
        conditionMet: stats.gardenHarvestedTotal >= 3,
        progress: Math.min(stats.gardenHarvestedTotal, 3),
        max: 3,
        requires: 'first_meal',
      },
      {
        id: 'garden_pro',
        title: t('auto.ach_garden_pro_title', { defaultValue: 'Mistrz Ogrodu' }),
        description: t('auto.ach_garden_pro_desc', { defaultValue: 'Zbierz łącznie 10 przekąsek z Ogrodu TIR.' }),
        icon: <Sprout className="w-7 h-7 text-teal-500" />,
        barColor: 'bg-teal-500',
        iconBg: 'bg-teal-500/10',
        conditionMet: stats.gardenHarvestedTotal >= 10,
        progress: Math.min(stats.gardenHarvestedTotal, 10),
        max: 10,
        requires: 'garden_keeper',
      },
    ];

    // Najpierw ustalamy, które osiągnięcia bez wymagań (lub już zapisane) są odblokowane
    const preliminaryUnlocked = new Set<string>(persistedUnlocked);
    let changed = true;
    while (changed) {
      changed = false;
      for (const item of rawList) {
        if (preliminaryUnlocked.has(item.id)) continue;
        const reqOk = !item.requires || preliminaryUnlocked.has(item.requires);
        if (reqOk && item.conditionMet) {
          preliminaryUnlocked.add(item.id);
          changed = true;
        }
      }
    }

    return rawList.map((item) => {
      const parentItem = item.requires ? rawList.find((r) => r.id === item.requires) : null;
      const isPrerequisiteMet = !item.requires || preliminaryUnlocked.has(item.requires);
      const isUnlocked = preliminaryUnlocked.has(item.id);
      return {
        ...item,
        unlocked: isUnlocked,
        isLockedByPrereq: !isPrerequisiteMet && !isUnlocked,
        prerequisiteTitle: parentItem?.title || null,
        progress: isUnlocked ? item.max : isPrerequisiteMet ? item.progress : 0,
      };
    });
  }, [stats, persistedUnlocked]);

  // Zapisywanie nowo odblokowanych osiągnięć i powiązanych skórek na stałe
  const isSyncingRef = useRef(false);
  useEffect(() => {
    const newlyUnlocked = achievements.filter((a) => a.unlocked && !persistedUnlocked.includes(a.id));
    if (newlyUnlocked.length === 0 || isSyncingRef.current) return;

    isSyncingRef.current = true;
    const newIds = newlyUnlocked.map((a) => a.id);
    const updatedUnlocked = Array.from(new Set([...persistedUnlocked, ...newIds]));

    setPersistedUnlocked(updatedUnlocked);
    try {
      localStorage.setItem('gliko_unlocked_achievements', JSON.stringify(updatedUnlocked));
    } catch {
      // ignore
    }

    const currentUnlockedSkins = petData?.unlockedSkins || ['default'];
    const newSkins = [...currentUnlockedSkins];
    for (const ach of newlyUnlocked) {
      const matchingSkin = SKINS.find((s) => s.unlockedBy === ach.id);
      if (matchingSkin && !newSkins.includes(matchingSkin.id)) {
        newSkins.push(matchingSkin.id);
        toast.success(t('auto.ach_skin_unlocked', { name: matchingSkin.name, defaultValue: `🎉 Odblokowano nową skórkę zwierzaka: ${matchingSkin.name}!` }), {
          icon: matchingSkin.icon || '🏆',
          duration: 5000,
        });
      }
    }

    if (user && !user.isAnonymous) {
      const petRef = doc(db, 'users', getEffectiveUid(user), 'pet', 'status');
      setDoc(
        petRef,
        {
          unlockedAchievements: updatedUnlocked,
          unlockedSkins: newSkins,
        },
        { merge: true }
      )
        .then(() => {
          queryClient.invalidateQueries({ queryKey: ['petStatus'] });
        })
        .catch((err) => {
          console.error('Error persisting unlocked achievements:', err);
        })
        .finally(() => {
          isSyncingRef.current = false;
        });
    } else {
      isSyncingRef.current = false;
    }

    Haptics.impact();
    for (const ach of newlyUnlocked) {
      toast.success(t('auto.ach_unlocked', { title: ach.title, defaultValue: `🏆 Nowe osiągnięcie: ${ach.title}!` }), { duration: 4000 });
    }
  }, [achievements, persistedUnlocked, petData, user, queryClient]);

  const unlockedCount = achievements.filter((a) => a.unlocked).length;

  return (
    <div className="pb-28 space-y-5 max-w-3xl mx-auto">
      <div className="bg-white/95 dark:bg-slate-900/75 rounded-[2rem] p-5 border border-slate-200/60 dark:border-white/[0.07] shadow-[0_10px_24px_-10px_rgba(15,23,42,0.12)] dark:shadow-[0_12px_26px_-10px_rgba(0,0,0,0.58)] flex items-center gap-3.5">
        <button
          onClick={() => setTab('profile')}
          className="w-10 h-10 bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 rounded-2xl flex items-center justify-center active:scale-95 transition-all cursor-pointer shrink-0"
        >
          <ChevronLeft size={18} />
        </button>
        <div className="flex-1 min-w-0">
          <h2 className="text-lg font-black dark:text-white leading-none">{t('auto.osiągnięcia', { defaultValue: 'Osiągnięcia' })}</h2>
          <p className="text-[10px] font-black text-accent-500 uppercase tracking-widest mt-1">
            {t('auto.odblokowano', { defaultValue: 'Odblokowano:' })} {unlockedCount} / {achievements.length}
          </p>
        </div>
      </div>

      <motion.div
        className="rounded-[2rem] p-6 text-white relative overflow-hidden shadow-lg"
        style={{ backgroundColor: 'color-mix(in srgb, var(--app-accent-600, #4f46e5) 86%, #0f172a)' }}
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
      >
        <Trophy className="absolute -right-4 -bottom-4 w-28 h-28 opacity-15 pointer-events-none" />
        <h3 className="text-xl font-black mb-1.5 relative z-10">
          {t('auto.poziom', { defaultValue: 'Poziom:' })} {Math.floor(unlockedCount / 2) + 1}
        </h3>
        <p className="text-white/85 font-medium relative z-10 text-xs sm:text-sm mb-4">
          {t('auto.każde_działanie_przybliża_cię_do_le', {
            defaultValue: 'Zdobywaj odznaki, aby odblokować kolejne etapy i nagrody dla zwierzaka!',
          })}
        </p>
        <div className="w-full bg-black/25 rounded-full h-2.5 overflow-hidden relative z-10">
          <motion.div
            className="bg-white h-full rounded-full"
            initial={{ width: 0 }}
            animate={{ width: `${(unlockedCount / achievements.length) * 100}%` }}
            transition={{ duration: 0.7 }}
          />
        </div>
      </motion.div>

      <div className="grid gap-3">
        {achievements.map((acc) => (
          <div
            key={acc.id}
            className={cn(
              'p-4 sm:p-5 rounded-[2rem] border relative overflow-hidden transition-colors bg-white/95 dark:bg-slate-900/75 shadow-[0_8px_20px_-10px_rgba(15,23,42,0.1)] dark:shadow-[0_10px_22px_-10px_rgba(0,0,0,0.55)]',
              acc.unlocked
                ? 'border-emerald-500/35'
                : acc.isLockedByPrereq
                  ? 'border-slate-200/50 dark:border-white/[0.05] opacity-60'
                  : 'border-slate-200/60 dark:border-white/[0.07]'
            )}
          >
            <div className="flex gap-3.5 items-center relative z-10">
              <div
                className={cn(
                  'w-14 h-14 rounded-2xl flex items-center justify-center shrink-0',
                  acc.unlocked ? acc.iconBg : 'bg-slate-100 dark:bg-slate-800/80'
                )}
              >
                {acc.isLockedByPrereq ? <Lock className="w-6 h-6 text-slate-400" /> : acc.icon}
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between gap-2">
                  <h4 className="font-black text-sm dark:text-white truncate">{acc.title}</h4>
                  {acc.unlocked ? (
                    <span className="flex items-center gap-1 text-[9px] font-black text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded-full shrink-0">
                      <CheckCircle2 size={11} strokeWidth={3} /> {t('auto.zdobyte', { defaultValue: 'Zdobyte' })}
                    </span>
                  ) : acc.isLockedByPrereq ? (
                    <span className="flex items-center gap-1 text-[9px] font-black text-slate-500 bg-slate-100 dark:bg-slate-800 px-2 py-0.5 rounded-full shrink-0">
                      <Lock size={10} /> Zablokowane
                    </span>
                  ) : null}
                </div>

                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 leading-relaxed">
                  {acc.isLockedByPrereq && acc.prerequisiteTitle
                    ? `Najpierw zdobądź: ${acc.prerequisiteTitle}`
                    : acc.description}
                </p>

                {!acc.isLockedByPrereq && (
                  <div className="mt-2.5 flex items-center gap-2">
                    <div className="flex-1 bg-slate-200/80 dark:bg-slate-800 rounded-full h-2 overflow-hidden">
                      <motion.div
                        initial={{ width: 0 }}
                        animate={{ width: `${(acc.progress / acc.max) * 100}%` }}
                        transition={{ duration: 0.6, ease: 'easeOut' }}
                        className={cn('h-full rounded-full', acc.barColor)}
                      />
                    </div>
                    <span className="text-[10px] font-black uppercase tracking-wider text-slate-400 tabular-nums">
                      {acc.unlocked ? `${acc.max}/${acc.max}` : `${Math.floor(acc.progress)}/${acc.max}`}
                    </span>
                  </div>
                )}
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function UtensilsIcon(props: any) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" {...props}>
      <path d="M3 2v7c0 1.1.9 2 2 2h4a2 2 0 0 0 2-2V2" />
      <path d="M7 2v20" />
      <path d="M21 15V2v0a5 5 0 0 0-5 5v6c0 1.1.9 2 2 2h3Zm0 0v7" />
    </svg>
  );
}
