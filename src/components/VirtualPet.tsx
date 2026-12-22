import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'motion/react';
import {
  Heart,
  Sparkles,
  Coins,
  Utensils,
  Compass,
  BookOpen,
  Moon,
  Sun,
  X,
  Wrench,
  Flower2,
  Gamepad2,
  Maximize2,
  Minimize2,
} from 'lucide-react';
import { doc, setDoc } from 'firebase/firestore';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'react-hot-toast';
import { useTranslation } from 'react-i18next';

import { db } from '../lib/firebase';
import { useAuthStore } from '../stores/useAuthStore';
import { useLogsStore } from '../stores/useLogsStore';
import { usePetStatus } from '../hooks/queries/useProfileData';
import { getEffectiveUid, cn } from '../lib/utils';
import { Haptics } from '../lib/haptics';
import {
  playPetSound,
  playFeedSound,
  playLevelUpSound,
  playBuySound,
} from '../lib/audioUtils';

import { BACKGROUNDS, PetBackground } from '../data/petDatabase';
import {
  EXPEDITIONS,
  PetExpedition,
  getPetEvolution,
  calculateLevelProgress,
  calculateExpeditionDurationMs,
  isExpeditionUnlocked,
  PetColorDef,
  PetAuraDef,
  PetWingDef,
  PetTailDef,
  PetGearAccessoryDef,
  ExpeditionGearDef,
  EXPEDITION_GEAR,
  PetEvolutionStage,
} from '../data/petWorldData';

import GlikoPetAvatar, { GlikoPetMood } from './GlikoPetAvatar';
import GlikoGarden from './GlikoGarden';
import BottomSheet from './common/BottomSheet';
import { GlikoAlbumView, ActiveExpeditionState } from './GlikoWorldModals';
import PetWorkshopModal from './PetWorkshopModal';
import PetAdventureModal from './PetAdventureModal';

interface PetDataState {
  type: string;
  name: string;
  level: number;
  xp: number;
  happiness: number;
  hunger: number;
  lastFed: number;
  lastDecay?: number;
  coins: number;
  colorId?: string;
  unlockedColors?: string[];
  auraId?: string;
  unlockedAuras?: string[];
  wingId?: string;
  unlockedWings?: string[];
  tailId?: string;
  unlockedTails?: string[];
  currentAccessory?: string;
  unlockedAccessories?: string[];
  currentBackground?: string;
  unlockedBackgrounds?: string[];
  unlockedDecors?: string[];
  activeDecors?: string[];
  unlockedGear?: string[];
  discoveredGear?: string[];
  equippedGearId?: string;
  preferredStage?: PetEvolutionStage | null;
  petCountToday?: number;
  lastPettedDate?: string;
  gardenFood?: number;
  unlockedStickers?: string[];
  activeExpedition?: ActiveExpeditionState | null;
  unlockedAchievements?: string[];
}

const DEFAULT_PET: PetDataState = {
  type: 'gliko',
  name: 'Gliko',
  level: 1,
  xp: 0,
  happiness: 65,
  hunger: 60,
  lastFed: Date.now(),
  coins: 50,
  colorId: 'accent',
  unlockedColors: ['accent'],
  auraId: 'none',
  unlockedAuras: ['none'],
  wingId: 'none',
  unlockedWings: ['none'],
  tailId: 'none',
  unlockedTails: ['none'],
  currentAccessory: 'none',
  unlockedAccessories: ['none'],
  currentBackground: 'room',
  unlockedBackgrounds: ['room'],
  unlockedDecors: ['house'],
  activeDecors: ['house'],
  unlockedGear: [],
  discoveredGear: [],
  equippedGearId: 'none',
  preferredStage: null,
  gardenFood: 1,
};

export default function VirtualPet({
  glucose,
  setTab,
  embedded = false,
}: {
  user: any;
  glucose: number | null;
  setTab?: (t: string) => void;
  embedded?: boolean;
  pumpStatus?: any;
}) {
  const { t, i18n } = useTranslation();
  const isEn = i18n.language?.startsWith('en');
  const user = useAuthStore((state) => state.user);
  const { logs } = useLogsStore();
  const queryClient = useQueryClient();

  const { data: fetchedPetData, isFetched: isPetFetched } = usePetStatus(user);
  const isPetHydrated = !user || user.isAnonymous || isPetFetched;

  const [petData, setPetData] = useState<PetDataState | null>(null);
  const [reaction, setReaction] = useState<'idle' | 'happy' | 'eating'>('idle');
  const [customBubble, setCustomBubble] = useState<string | null>(null);
  const [messageSeed, setMessageSeed] = useState(0);
  const [isGoodnight, setIsGoodnight] = useState(false);
  const [particles, setParticles] = useState<{ id: string; x: number }[]>([]);
  const [expNow, setExpNow] = useState(Date.now());
  const [supportTimerEnd, setSupportTimerEnd] = useState<number | null>(null);

  // Podokna v2 (tylko 3 przejrzyste modale)
  const [adventureModal, setAdventureModal] = useState<'quiz' | 'games' | 'expeditions' | null>(null);
  const [showWorkshop, setShowWorkshop] = useState(false);
  const [gardenAlbumTab, setGardenAlbumTab] = useState<'garden' | 'album' | null>(null);
  const [isFullScreen, setIsFullScreen] = useState(false);
  const [celebrationModal, setCelebrationModal] = useState<{
    badge: string;
    title: string;
    subtitle: string;
    isEvolution?: boolean;
  } | null>(null);
  const notifiedExpIdRef = useRef<string | null>(null);

  const [activeExpedition, setActiveExpedition] = useState<ActiveExpeditionState | null>(() => {
    try {
      const saved = localStorage.getItem('gliko_active_expedition');
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });

  const [unlockedStickers, setUnlockedStickers] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem('gliko_album_stickers');
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  const prevLogsLenRef = useRef<number | null>(null);

  // Bezpieczna hydracja stanu zwierzaka (bez nadpisywania poziomu przed pobraniem z Firestore)
  useEffect(() => {
    if (fetchedPetData) {
      const merged: PetDataState = {
        ...DEFAULT_PET,
        ...(fetchedPetData as Partial<PetDataState>),
      };
      setPetData(merged);

      // Scalanie naklejek albumu z chmury i localStorage
      try {
        const localStickers: string[] = JSON.parse(localStorage.getItem('gliko_album_stickers') || '[]');
        const cloudStickers = Array.isArray(merged.unlockedStickers) ? merged.unlockedStickers : [];
        const combinedStickers = Array.from(new Set([...(Array.isArray(localStickers) ? localStickers : []), ...cloudStickers]));
        if (combinedStickers.length > 0) {
          setUnlockedStickers(combinedStickers);
          localStorage.setItem('gliko_album_stickers', JSON.stringify(combinedStickers));
        }

        // Odtworzenie aktywnej wyprawy z chmury, jeśli lokalnie brak
        if (merged.activeExpedition && !localStorage.getItem('gliko_active_expedition')) {
          setActiveExpedition(merged.activeExpedition);
          localStorage.setItem('gliko_active_expedition', JSON.stringify(merged.activeExpedition));
        }

        // Scalanie odblokowanych osiągnięć
        const localAch: string[] = JSON.parse(localStorage.getItem('gliko_unlocked_achievements') || '[]');
        const cloudAch = Array.isArray(merged.unlockedAchievements) ? merged.unlockedAchievements : [];
        const combinedAch = Array.from(new Set([...(Array.isArray(localAch) ? localAch : []), ...cloudAch]));
        if (combinedAch.length > 0) {
          localStorage.setItem('gliko_unlocked_achievements', JSON.stringify(combinedAch));
        }
      } catch {
        // ignore
      }

      try {
        localStorage.setItem('gliko_pet_local_backup', JSON.stringify(merged));
      } catch {
        // ignore
      }
      return;
    }

    if (!isPetHydrated) return;

    try {
      const backupRaw = localStorage.getItem('gliko_pet_local_backup');
      if (backupRaw) {
        const parsed = JSON.parse(backupRaw);
        if (parsed && typeof parsed.level === 'number') {
          setPetData({ ...DEFAULT_PET, ...parsed });
          return;
        }
      }
    } catch {
      // ignore
    }

    setPetData(DEFAULT_PET);
  }, [fetchedPetData, isPetHydrated]);

  const safeUpdateDoc = async (data: Partial<PetDataState>) => {
    setPetData((prev) => {
      if (!prev) return prev;
      const updated = { ...prev, ...data };
      if (isPetHydrated) {
        try {
          localStorage.setItem('gliko_pet_local_backup', JSON.stringify(updated));
        } catch {
          // ignore
        }
      }
      return updated;
    });

    if (user && !user.isAnonymous && isPetHydrated) {
      try {
        const petRef = doc(db, 'users', getEffectiveUid(user), 'pet', 'status');
        await setDoc(petRef, data, { merge: true });
        queryClient.invalidateQueries({ queryKey: ['petStatus'] });
      } catch (e) {
        console.error('safeUpdateDoc failed', e);
      }
    }
  };

  const unlockSticker = (stickerId: string) => {
    setUnlockedStickers((prev) => {
      if (prev.includes(stickerId)) return prev;
      const next = [...prev, stickerId];
      try {
        localStorage.setItem('gliko_album_stickers', JSON.stringify(next));
      } catch {
        // ignore
      }
      if (isPetHydrated) {
        safeUpdateDoc({ unlockedStickers: next });
      }
      return next;
    });
  };

  const triggerParticles = () => {
    const newParticles = Array.from({ length: 6 }).map((_, i) => ({
      id: `part-${Date.now()}-${i}-${Math.random().toString(36).slice(2, 6)}`,
      x: Math.random() * 44 - 22,
    }));
    setParticles(newParticles);
    setTimeout(() => setParticles([]), 1200);
  };

  const showTimedBubble = (text: string) => {
    setCustomBubble(text);
    setTimeout(() => setCustomBubble(null), 5000);
  };

  // Odświeżanie dymka co 20 sekund
  useEffect(() => {
    const id = setInterval(() => setMessageSeed((prev) => prev + 1), 20000);
    return () => clearInterval(id);
  }, []);

  // Odliczanie aktywnej wyprawy i timera wsparcia 15 min
  useEffect(() => {
    if (!activeExpedition && !supportTimerEnd) return;
    setExpNow(Date.now());
    const timer = setInterval(() => setExpNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [activeExpedition, supportTimerEnd]);

  // Naklejki za poziom i kolekcję
  useEffect(() => {
    if (!petData) return;
    if (petData.level >= 5) unlockSticker('level_5_friend');
    if (petData.level >= 10) unlockSticker('level_10_legend');
  }, [petData?.level]);

  useEffect(() => {
    const nonLegendCount = unlockedStickers.filter((id) => id !== 'collector_legend').length;
    if (nonLegendCount >= 10 && !unlockedStickers.includes('collector_legend')) {
      unlockSticker('collector_legend');
    }
  }, [unlockedStickers]);

  // Wspólny rytuał picia wody z pulpitu
  useEffect(() => {
    const todayKey = new Date().toISOString().split('T')[0];
    let lastWater = Number(localStorage.getItem(`glikosense_hydration_${todayKey}`) || 0);
    const onHydration = () => {
      const currentWater = Number(localStorage.getItem(`glikosense_hydration_${todayKey}`) || 0);
      if (currentWater > lastWater && petData && isPetHydrated) {
        lastWater = currentWater;
        unlockSticker('water_drop');
        safeUpdateDoc({
          xp: (petData.xp || 0) + 10,
          happiness: Math.min(100, (petData.happiness || 50) + 5),
        });
        toast.success(t('auto.pet_drink_water', { name: petData.name, defaultValue: `${petData.name} pije wodę razem z Tobą! (+10 XP)` }), { icon: '💧', duration: 2200 });
      } else {
        lastWater = currentWater;
      }
    };
    window.addEventListener('hydration_updated', onHydration);
    return () => window.removeEventListener('hydration_updated', onHydration);
  }, [petData?.name, petData?.xp, petData?.happiness, isPetHydrated]);

  // Nagrody monet i XP z gier w Arkadzie
  useEffect(() => {
    const onArcadeReward = (e: Event) => {
      const detail = (e as CustomEvent<{ coins: number; xp: number; gameName: string }>).detail;
      if (!detail || !petData || !isPetHydrated) return;
      applyProgress(detail.xp || 0, detail.coins || 0, 8);
      toast.success(
        `${detail.gameName}: +${detail.coins} 🪙, +${detail.xp} XP!`,
        { icon: '🎮', duration: 2400 }
      );
    };
    window.addEventListener('gliko_arcade_reward', onArcadeReward);
    return () => window.removeEventListener('gliko_arcade_reward', onArcadeReward);
  }, [petData, isPetHydrated]);

  // Nagroda za regularność (samo zapisanie wpisu niezależnie od wyniku)
  useEffect(() => {
    const currentLen = logs?.length || 0;
    if (prevLogsLenRef.current === null) {
      prevLogsLenRef.current = currentLen;
      return;
    }
    if (currentLen > prevLogsLenRef.current && petData && isPetHydrated) {
      prevLogsLenRef.current = currentLen;
      const progress = calculateLevelProgress(petData.level || 1, petData.xp || 0, 15);
      if (progress.leveledUp) {
        playLevelUpSound();
      }
      const nextFood = (petData.gardenFood ?? Number(localStorage.getItem('gliko_garden_food') || 0)) + 1;
      try {
        localStorage.setItem('gliko_garden_food', String(nextFood));
      } catch {
        // ignore
      }
      safeUpdateDoc({
        xp: progress.nextXp,
        level: progress.nextLevel,
        gardenFood: nextFood,
        happiness: Math.min(100, (petData.happiness || 50) + 8),
      });
    } else {
      prevLogsLenRef.current = currentLen;
    }
  }, [logs?.length, isPetHydrated]);

  // Delikatny spadek nasycenia i humoru z czasem (chroniony przez Tarczę Spokoju)
  useEffect(() => {
    if (!petData || !isPetHydrated) return;
    const hasShield = (petData.unlockedGear || []).includes('peace_shield');
    const checkDecay = () => {
      if (hasShield) return;
      const now = Date.now();
      const lastDecay = petData.lastDecay || petData.lastFed || now;
      const hoursPassed = (now - lastDecay) / (1000 * 60 * 60);
      if (hoursPassed >= 1) {
        const decay = Math.floor(hoursPassed);
        safeUpdateDoc({
          hunger: Math.max(0, (petData.hunger ?? 50) - decay * 6),
          happiness: Math.max(10, (petData.happiness ?? 50) - decay * 4),
          lastDecay: now,
        });
      }
    };
    checkDecay();
    const interval = setInterval(checkDecay, 60000);
    return () => clearInterval(interval);
  }, [petData?.lastDecay, petData?.lastFed, petData?.unlockedGear, isPetHydrated]);

  const applyProgress = (addXp: number, addCoins: number, addHappiness: number) => {
    if (!petData) return;
    const progress = calculateLevelProgress(petData.level || 1, petData.xp || 0, addXp);
    if (progress.leveledUp) {
      playLevelUpSound();
      const newEvo = progress.nextEvolution;
      setCelebrationModal({
        badge: progress.evolved
          ? `✨ ${isEn ? 'EVOLUTION!' : 'EWOLUCJA!'}`
          : `${newEvo.icon} ${isEn ? 'Level Up!' : 'Awans!'}`,
        title: progress.evolved
          ? isEn
            ? `${petData.name} evolved into ${newEvo.nameEn}!`
            : `${petData.name} ewoluował w: ${newEvo.name}!`
          : isEn
            ? `${petData.name} reached Level ${progress.nextLevel}!`
            : `${petData.name} osiągnął poziom ${progress.nextLevel}!`,
        subtitle: isEn
          ? `${newEvo.descriptionEn}`
          : `${newEvo.description}`,
        isEvolution: progress.evolved,
      });
    }
    safeUpdateDoc({
      xp: progress.nextXp,
      level: progress.nextLevel,
      coins: (petData.coins || 0) + addCoins,
      happiness: Math.min(100, (petData.happiness || 50) + addHappiness),
    });
  };

  // Karmienie z Ogrodu (energia + XP, z limitem 100% nasycenia)
  const handleFeed = async () => {
    if (!petData) return;
    if ((petData.hunger ?? 0) >= 100) {
      Haptics.error();
      toast(
        t('pet_world.full_stomach_toast', {
          name: petData.name,
          defaultValue: `${petData.name} jest już najedzony do syta (100%)!`,
        }),
        { icon: '😋', duration: 2500 }
      );
      return;
    }

    const gardenStock = petData.gardenFood ?? Number(localStorage.getItem('gliko_garden_food') || 0);
    if (gardenStock <= 0) {
      Haptics.error();
      setGardenAlbumTab('garden');
      toast(
        t('pet_v2.need_garden_food', {
          defaultValue: 'Zbierz plony z Ogrodu TIR, aby nakarmić przyjaciela!',
        }),
        { icon: '🌿', duration: 3000 }
      );
      return;
    }

    Haptics.medium();
    playFeedSound();
    unlockSticker('tasty_meal');
    setReaction('eating');
    triggerParticles();
    setTimeout(() => setReaction('idle'), 2000);

    const nextGardenFood = gardenStock - 1;
    try {
      localStorage.setItem('gliko_garden_food', String(nextGardenFood));
    } catch {
      // ignore
    }

    const progress = calculateLevelProgress(petData.level || 1, petData.xp || 0, 30);
    if (progress.leveledUp) {
      playLevelUpSound();
      if (progress.evolved) {
        const newEvo = progress.nextEvolution;
        setCelebrationModal({
          badge: `✨ ${isEn ? 'EVOLUTION!' : 'EWOLUCJA!'}`,
          title: isEn
            ? `${petData.name} evolved into ${newEvo.nameEn}!`
            : `${petData.name} ewoluował w: ${newEvo.name}!`,
          subtitle: isEn ? newEvo.descriptionEn : newEvo.description,
          isEvolution: true,
        });
      }
    }

    await safeUpdateDoc({
      gardenFood: nextGardenFood,
      hunger: Math.min(100, (petData.hunger || 0) + 45),
      happiness: Math.min(100, (petData.happiness || 50) + 25),
      xp: progress.nextXp,
      level: progress.nextLevel,
      lastFed: Date.now(),
    });
    showTimedBubble(
      t('pet_v2.fed_bubble', { defaultValue: 'Pyszna przekąska z naszego ogrodu! +30 XP 🌿' })
    );
  };

  // Głaskanie po kliknięciu w Gliko na scenie
  const handlePet = async () => {
    if (!petData) return;
    const todayStr = new Date().toISOString().split('T')[0];
    const petCount = petData.lastPettedDate === todayStr ? petData.petCountToday || 0 : 0;

    Haptics.light();
    playPetSound();
    unlockSticker('first_pet');
    setReaction('happy');
    triggerParticles();
    setTimeout(() => setReaction('idle'), 1500);

    if (petCount < 5) {
      await safeUpdateDoc({
        happiness: Math.min(100, (petData.happiness || 50) + 15),
        petCountToday: petCount + 1,
        lastPettedDate: todayStr,
      });
    } else {
      await safeUpdateDoc({
        happiness: Math.min(100, (petData.happiness || 50) + 5),
      });
    }
  };

  // Zbiory z Ogrodu -> darmowe przekąski
  const handleGardenHarvest = async (amount: number, plantName: string, icon: string) => {
    if (!petData) return;
    const currentFood = petData.gardenFood ?? Number(localStorage.getItem('gliko_garden_food') || 0);
    const nextFood = currentFood + amount;
    try {
      localStorage.setItem('gliko_garden_food', String(nextFood));
    } catch {
      // ignore
    }
    unlockSticker('garden_basket');
    await safeUpdateDoc({ gardenFood: nextFood });
    toast.success(t('auto.pet_harvested', { plant: plantName, amount, defaultValue: `Zebrano ${plantName}! +${amount} przekąsek z ogrodu` }), { icon });
  };

  // Wyprawy (uwzględniają 1 wyekwipowany przedmiot ułatwiający wyprawę!)
  const handleStartExpedition = (exp: PetExpedition) => {
    if (activeExpedition) return;
    if (!isExpeditionUnlocked(exp, petData?.level || 1)) {
      Haptics.error();
      toast.error(t('auto.pet_exp_req_lvl', { level: exp.minLevel, defaultValue: `Wymagany poziom ${exp.minLevel}, aby wyruszyć na tę wyprawę!` }));
      return;
    }
    Haptics.medium();
    const gearId = petData?.equippedGearId || 'none';
    const duration = calculateExpeditionDurationMs(exp.durationMs, gearId);
    const next: ActiveExpeditionState = {
      id: exp.id,
      startedAt: Date.now(),
      endsAt: Date.now() + duration,
      gearId,
    };
    setActiveExpedition(next);
    try {
      localStorage.setItem('gliko_active_expedition', JSON.stringify(next));
    } catch {
      // ignore
    }
    safeUpdateDoc({ activeExpedition: next });
    toast.success(
      t('pet_world.expedition_started', {
        name: petData?.name || 'Gliko',
        title: t(`pet_world.exp_${exp.id}_title`, { defaultValue: exp.title }),
        defaultValue: `${petData?.name || 'Gliko'} wyruszył na wyprawę: ${exp.title}!`,
      }),
      { icon: exp.icon }
    );
  };

  const handleClaimExpedition = async (exp: PetExpedition) => {
    if (!petData) return;
    Haptics.success();
    playBuySound();
    const usedGearId = activeExpedition?.gearId || petData.equippedGearId || 'none';
    const usedGear = EXPEDITION_GEAR.find((g) => g.id === usedGearId);
    setActiveExpedition(null);
    try {
      localStorage.removeItem('gliko_active_expedition');
    } catch {
      // ignore
    }

    unlockSticker(exp.stickerId);

    const rareBonusCoins =
      usedGear?.rareLootBonusPct && Math.random() * 100 < usedGear.rareLootBonusPct ? 30 : 0;
    const bonusCoins =
      (usedGear?.coinMultiplier ? Math.round(exp.rewardCoins * usedGear.coinMultiplier) : exp.rewardCoins) +
      rareBonusCoins;
    const bonusFood = exp.rewardGardenFood + (usedGear?.extraGardenFood || 0);
    const bonusXp = usedGear?.xpBonus || 0;

    const currentFood = petData.gardenFood ?? Number(localStorage.getItem('gliko_garden_food') || 0);
    const nextFood = currentFood + bonusFood;
    try {
      localStorage.setItem('gliko_garden_food', String(nextFood));
    } catch {
      // ignore
    }

    const nextAcc = [...(petData.unlockedAccessories || ['none'])];
    if (exp.unlockAccessoryId && !nextAcc.includes(exp.unlockAccessoryId)) {
      nextAcc.push(exp.unlockAccessoryId);
    }
    const nextBgs = [...(petData.unlockedBackgrounds || ['room'])];
    if (exp.unlockBackgroundId && !nextBgs.includes(exp.unlockBackgroundId)) {
      nextBgs.push(exp.unlockBackgroundId);
    }
    const nextWings = [...(petData.unlockedWings || ['none'])];
    if (exp.unlockWingId && !nextWings.includes(exp.unlockWingId)) {
      nextWings.push(exp.unlockWingId);
    }
    const nextTails = [...(petData.unlockedTails || ['none'])];
    if (exp.unlockTailId && !nextTails.includes(exp.unlockTailId)) {
      nextTails.push(exp.unlockTailId);
    }
    const nextAuras = [...(petData.unlockedAuras || ['none'])];
    if (exp.unlockAuraId && !nextAuras.includes(exp.unlockAuraId)) {
      nextAuras.push(exp.unlockAuraId);
    }
    const nextColors = [...(petData.unlockedColors || ['accent'])];
    if (exp.unlockColorId && !nextColors.includes(exp.unlockColorId)) {
      nextColors.push(exp.unlockColorId);
    }
    const nextDecors = [...(petData.unlockedDecors || ['house'])];
    if (exp.unlockDecorId && !nextDecors.includes(exp.unlockDecorId)) {
      nextDecors.push(exp.unlockDecorId);
    }
    const nextDiscoveredGear = [...(petData.discoveredGear || [])];
    if (exp.unlockGearId && !nextDiscoveredGear.includes(exp.unlockGearId)) {
      nextDiscoveredGear.push(exp.unlockGearId);
    }

    const progress = calculateLevelProgress(petData.level || 1, petData.xp || 0, bonusXp);
    if (progress.leveledUp) {
      playLevelUpSound();
    }

    await safeUpdateDoc({
      coins: (petData.coins || 0) + bonusCoins,
      xp: progress.nextXp,
      level: progress.nextLevel,
      gardenFood: nextFood,
      unlockedAccessories: nextAcc,
      unlockedBackgrounds: nextBgs,
      unlockedWings: nextWings,
      unlockedTails: nextTails,
      unlockedAuras: nextAuras,
      unlockedColors: nextColors,
      unlockedDecors: nextDecors,
      discoveredGear: nextDiscoveredGear,
      activeExpedition: null,
      happiness: Math.min(100, (petData.happiness || 50) + 15),
    });

    triggerParticles();
    setReaction('happy');
    setTimeout(() => setReaction('idle'), 2000);
    setAdventureModal(null);
    setCelebrationModal({
      badge: progress.evolved
        ? `✨ ${isEn ? 'EVOLUTION!' : 'EWOLUCJA!'}`
        : `${exp.icon} ${isEn ? 'Expedition Complete!' : 'Powrót z wyprawy!'}`,
      title: progress.evolved
        ? isEn
          ? `${petData.name} evolved into ${progress.nextEvolution.nameEn}!`
          : `${petData.name} ewoluował w: ${progress.nextEvolution.name}!`
        : t(`pet_world.exp_${exp.id}_title`, { defaultValue: exp.title }),
      subtitle: `+${bonusCoins} 🪙, +${bonusFood} 🌿${bonusXp > 0 ? `, +${bonusXp} XP` : ''}${rareBonusCoins > 0 ? (isEn ? ' • Rare treasure!' : ' • Rzadki skarb!') : ''}`,
      isEvolution: progress.evolved,
    });
  };

  const handleWalkBoost = () => {
    if (!activeExpedition) return;
    Haptics.success();
    const boostMs = 15 * 60 * 1000;
    const next: ActiveExpeditionState = {
      ...activeExpedition,
      endsAt: Math.max(Date.now(), activeExpedition.endsAt - boostMs),
    };
    setActiveExpedition(next);
    try {
      localStorage.setItem('gliko_active_expedition', JSON.stringify(next));
    } catch {
      // ignore
    }
    safeUpdateDoc({ activeExpedition: next });
    toast.success(
      t('pet_v2.walk_boost_toast', { defaultValue: 'Spacer dodany! Wyprawa przyspieszona o 15 minut 🚶' }),
      { duration: 2800 }
    );
  };

  // Nagrody z Quizu
  const handleQuizComplete = (rewardCoins: number, rewardXp: number) => {
    unlockSticker('quiz_genius');
    applyProgress(rewardXp, rewardCoins, 20);
    setReaction('happy');
    triggerParticles();
    setAdventureModal(null);
    setTimeout(() => setReaction('idle'), 2400);
    const greatResult = rewardCoins >= 80;
    showTimedBubble(
      greatResult
        ? t('pet_v2.quiz_great_bubble', {
            coins: rewardCoins,
            xp: rewardXp,
            defaultValue: `Świetny wynik w quizie! +${rewardCoins} monet i +${rewardXp} XP! 🌟`,
          })
        : t('pet_v2.quiz_try_bubble', {
            coins: rewardCoins,
            xp: rewardXp,
            defaultValue: `Dobra robota! Uczymy się razem dalej (+${rewardCoins} monet, +${rewardXp} XP) 💡`,
          })
    );
  };


  // Obsługa Warsztatu i Garderoby
  const handleSelectColor = async (color: PetColorDef) => {
    if (!petData) return;
    const unlocked = petData.unlockedColors || ['accent'];
    if (unlocked.includes(color.id)) {
      Haptics.light();
      await safeUpdateDoc({ colorId: color.id });
      return;
    }
    if (EXPEDITIONS.some((e) => e.unlockColorId === color.id)) return;
    if ((petData.coins || 0) < color.price) return;
    Haptics.impact();
    playBuySound();
    unlockSticker('fashion_star');
    await safeUpdateDoc({
      coins: (petData.coins || 0) - color.price,
      unlockedColors: [...unlocked, color.id],
      colorId: color.id,
    });
  };

  const handleSelectAura = async (aura: PetAuraDef) => {
    if (!petData) return;
    const unlocked = petData.unlockedAuras || ['none'];
    if (unlocked.includes(aura.id)) {
      Haptics.light();
      await safeUpdateDoc({ auraId: aura.id });
      return;
    }
    if (aura.minLevel && petData.level < aura.minLevel) return;
    if ((petData.coins || 0) < aura.price) return;
    Haptics.impact();
    playBuySound();
    unlockSticker('fashion_star');
    await safeUpdateDoc({
      coins: (petData.coins || 0) - aura.price,
      unlockedAuras: [...unlocked, aura.id],
      auraId: aura.id,
    });
  };

  const handleSelectAccessory = async (acc: PetGearAccessoryDef) => {
    if (!petData) return;
    const unlocked = petData.unlockedAccessories || ['none'];
    if (acc.id === 'none' || unlocked.includes(acc.id)) {
      Haptics.light();
      await safeUpdateDoc({ currentAccessory: acc.id });
      return;
    }
    if ((petData.coins || 0) < acc.price) return;
    Haptics.impact();
    playBuySound();
    unlockSticker('fashion_star');
    await safeUpdateDoc({
      coins: (petData.coins || 0) - acc.price,
      unlockedAccessories: [...unlocked, acc.id],
      currentAccessory: acc.id,
    });
  };

  const handleBuyGear = async (gear: ExpeditionGearDef) => {
    if (!petData) return;
    const unlocked = petData.unlockedGear || [];
    const discovered = petData.discoveredGear || [];
    if (gear.requiresExpeditionId && !discovered.includes(gear.requiresExpeditionId) && !discovered.includes(gear.id)) return;
    if (unlocked.includes(gear.id) || (petData.coins || 0) < gear.price) return;
    Haptics.impact();
    playBuySound();
    await safeUpdateDoc({
      coins: (petData.coins || 0) - gear.price,
      unlockedGear: [...unlocked, gear.id],
      equippedGearId: gear.id,
    });
  };

  const handleEquipGear = async (gearId: string) => {
    if (!petData) return;
    Haptics.light();
    await safeUpdateDoc({ equippedGearId: gearId });
  };

  const handleSelectStage = async (stage: PetEvolutionStage | null) => {
    if (!petData) return;
    Haptics.light();
    await safeUpdateDoc({ preferredStage: stage });
  };

  const handleSelectBackground = async (bg: PetBackground) => {
    if (!petData) return;
    const unlocked = petData.unlockedBackgrounds || ['room'];
    if (unlocked.includes(bg.id)) {
      Haptics.light();
      await safeUpdateDoc({ currentBackground: bg.id });
      return;
    }
    const expUnlock = EXPEDITIONS.find((e) => e.unlockBackgroundId === bg.id);
    if (expUnlock) {
      Haptics.error();
      toast.error(
        t('pet_world.shop_bg_expedition_locked', {
          title: t(`pet_world.exp_${expUnlock.id}_title`, { defaultValue: expUnlock.title }),
          defaultValue: `To tło zdobędziesz na wyprawie: ${expUnlock.title}!`,
        })
      );
      return;
    }
    if (bg.rewardTir || (petData.coins || 0) < bg.price) return;
    Haptics.impact();
    playBuySound();
    unlockSticker('fashion_star');
    await safeUpdateDoc({
      coins: (petData.coins || 0) - bg.price,
      unlockedBackgrounds: [...unlocked, bg.id],
      currentBackground: bg.id,
    });
  };

  const handleSelectWing = async (wing: PetWingDef) => {
    if (!petData) return;
    const unlocked = petData.unlockedWings || ['none'];
    const achUnlocked = wing.unlockAchievementId ? unlockedAchievementsList.includes(wing.unlockAchievementId) : false;
    if (unlocked.includes(wing.id) || achUnlocked) {
      Haptics.light();
      await safeUpdateDoc({ wingId: wing.id });
      return;
    }
    const expUnlock = EXPEDITIONS.find((e) => e.unlockWingId === wing.id);
    if (expUnlock || wing.unlockAchievementId || (petData.coins || 0) < wing.price) return;
    Haptics.impact();
    playBuySound();
    unlockSticker('fashion_star');
    await safeUpdateDoc({
      coins: (petData.coins || 0) - wing.price,
      unlockedWings: [...unlocked, wing.id],
      wingId: wing.id,
    });
  };

  const handleSelectTail = async (tail: PetTailDef) => {
    if (!petData) return;
    const unlocked = petData.unlockedTails || ['none'];
    const achUnlocked = tail.unlockAchievementId ? unlockedAchievementsList.includes(tail.unlockAchievementId) : false;
    if (unlocked.includes(tail.id) || achUnlocked) {
      Haptics.light();
      await safeUpdateDoc({ tailId: tail.id });
      return;
    }
    const expUnlock = EXPEDITIONS.find((e) => e.unlockTailId === tail.id);
    if (expUnlock || tail.unlockAchievementId || (petData.coins || 0) < tail.price) return;
    Haptics.impact();
    playBuySound();
    unlockSticker('fashion_star');
    await safeUpdateDoc({
      coins: (petData.coins || 0) - tail.price,
      unlockedTails: [...unlocked, tail.id],
      tailId: tail.id,
    });
  };

  const unlockedAchievementsList = useMemo<string[]>(() => {
    try {
      return JSON.parse(localStorage.getItem('gliko_unlocked_achievements') || '[]');
    } catch {
      return [];
    }
  }, [gardenAlbumTab, showWorkshop, petData?.level]);

  const unlockedAchCount = unlockedAchievementsList.length;

  const activeExpDef = activeExpedition ? EXPEDITIONS.find((e) => e.id === activeExpedition.id) : null;
  const expRemainingMs = activeExpedition ? Math.max(0, activeExpedition.endsAt - expNow) : 0;
  const isExpDone = activeExpedition ? expRemainingMs <= 0 : false;

  useEffect(() => {
    if (!petData || !activeExpedition || !isExpDone) return;
    const key = `${activeExpedition.id}-${activeExpedition.startedAt}`;
    const storageKey = 'gliko_notified_expedition_key';
    let alreadyNotified = notifiedExpIdRef.current === key;
    try {
      if (!alreadyNotified && localStorage.getItem(storageKey) === key) {
        alreadyNotified = true;
      }
    } catch {}
    if (alreadyNotified) return;
    notifiedExpIdRef.current = key;
    try {
      localStorage.setItem(storageKey, key);
    } catch {}
    Haptics.success();
    toast.success(
      isEn
        ? `${petData.name || 'Gliko'} returned from ${activeExpDef?.title || 'expedition'}! Tap to claim loot 🎁`
        : `${petData.name || 'Gliko'} wrócił z wyprawy! Odbierz nagrody 🎁`,
      { icon: activeExpDef?.icon || '🎁', duration: 4500 }
    );
  }, [petData, activeExpedition, isExpDone, activeExpDef?.title, activeExpDef?.icon, isEn]);

  if (!petData) return null;

  const xpRequired = (petData.level || 1) * 100;
  const xpProgress = Math.min(100, Math.round(((petData.xp || 0) / xpRequired) * 100));
  const currentEvo = getPetEvolution(petData.level || 1);
  const currentBg = BACKGROUNDS.find((b) => b.id === (petData.currentBackground || 'room')) || BACKGROUNDS[0];
  const gardenStock = petData.gardenFood ?? Number(localStorage.getItem('gliko_garden_food') || 0);
  const isFull = (petData.hunger ?? 0) >= 100;

  const hour = new Date().getHours();
  let mood: GlikoPetMood = 'idle';
  if (isGoodnight || hour >= 22 || hour < 6) mood = 'sleeping';
  else if (glucose !== null && glucose < 70) mood = 'low_glucose';
  else if (glucose !== null && glucose > 180) mood = 'high_glucose';
  else if ((petData.hunger ?? 50) < 30) mood = 'hungry';
  else if ((petData.happiness ?? 50) >= 75 || reaction === 'happy') mood = 'happy';

  const getSpeechText = () => {
    if (customBubble) return customBubble;
    if (glucose !== null && glucose < 70) {
      const msgs = isEn
        ? [
            "Reading is low — let's tell a parent or caregiver together, I've got the 15-min timer ready! 💙",
            "I'm right here with you! Show this reading to an adult and start the 15-min check timer. ⏱️",
          ]
        : [
            'Niski odczyt — jestem obok! Pokaż wynik dorosłym, a ja odliczę 15 minut do kolejnego sprawdzenia 💙',
            'Trzymamy rękę na pulsie! Powiedz o odczycie opiekunowi i włącz nasz timer 15m ⏱️',
          ];
      return msgs[messageSeed % msgs.length];
    }
    if (glucose !== null && glucose > 180) {
      const msgs = isEn
        ? [
            'Higher reading today? No worries — regular logs still give us energy in the garden! 🌿',
            "Let's drink some water together and stay consistent with our logs! 💧",
          ]
        : [
            'Wyższy odczyt? Bez stresu — za samą regularność wpisów i tak dostajemy energię w ogrodzie! 🌿',
            'Napijmy się razem wody i działamy spokojnie dalej — każdy wpis się liczy! 💧',
          ];
      return msgs[messageSeed % msgs.length];
    }
    if (isGoodnight) {
      return t('pet_v2.bubble_sleep', { defaultValue: 'Dobranoc! Odpoczywamy pod domkiem na drzewie... 🌙' });
    }
    if ((petData.hunger ?? 50) < 30) {
      return t('pet_v2.bubble_hungry', { defaultValue: 'Burczy mi w brzuszku! Zbierzmy owoce z naszego ogrodu 🫐' });
    }
    const idleMsgs = isEn
      ? [
          'Ready for a life-scenario quiz or a forest expedition! 🦊',
          'Log a short walk to speed up my expedition return by 15 min! 🚶',
          'Earn coins in quizzes & Arcade to unlock new gear and garden upgrades! 🏡',
          `Stage: ${currentEvo.nameEn} — every log and quiz helps us grow! ✨`,
        ]
      : [
          'Zagramy w quiz z życiowymi scenariuszami albo ruszymy na wyprawę? 🦊',
          'Krótki spacer przyspiesza powrót z wyprawy o 15 minut! 🚶',
          'Zdobywaj monety w quizach i Arkadzie, żeby rozbudować nasz leśny ogród! 🏡',
          `Forma: ${currentEvo.name} — każdy wpis i quiz przybliża kolejną ewolucję! ✨`,
        ];
    return idleMsgs[messageSeed % idleMsgs.length];
  };

  const formatExpRemaining = (ms: number) => {
    const totalSec = Math.max(0, Math.ceil(ms / 1000));
    const hrs = Math.floor(totalSec / 3600);
    const mins = Math.floor((totalSec % 3600) / 60);
    const secs = totalSec % 60;
    if (hrs > 0) return `${hrs}h ${mins}m`;
    if (mins > 0) return `${mins}m ${secs}s`;
    return `${secs}s`;
  };

  const containerClass = isFullScreen
    ? 'fixed inset-0 z-[115] flex flex-col bg-[#fbf6ea] dark:bg-slate-950 pt-safe pb-safe overflow-y-auto'
    : embedded
      ? 'relative w-full bg-[#fbf6ea] dark:bg-slate-900/85 rounded-[2rem] shadow-[0_12px_28px_-10px_rgba(120,80,30,0.22)] dark:shadow-[0_12px_26px_-10px_rgba(0,0,0,0.58)] border-0 overflow-hidden'
      : 'relative w-full bg-[#fbf6ea] dark:bg-slate-900/90 rounded-[2rem] shadow-2xl border-0 overflow-hidden';

  const cardInner = (
      <div className={containerClass}>
        <div className={cn('p-4 sm:p-5', isFullScreen && 'flex-1 flex flex-col max-w-xl w-full mx-auto justify-between')}>
          {/* Nagłówek przyjaciela: Imię, Ewolucja, Poziom i Monety */}
          <div className="flex items-center justify-between gap-2 mb-3">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="text-sm font-black dark:text-white truncate">{petData.name}</span>
                <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-accent-500/15 text-accent-600 dark:text-accent-400">
                  {currentEvo.icon} {isEn ? currentEvo.nameEn : currentEvo.name} • Poz. {petData.level}
                </span>
              </div>
              <div className="flex items-center gap-2 mt-1.5">
                <div className="w-28 h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                  <div
                    className="h-full bg-accent-500 rounded-full transition-all duration-500"
                    style={{ width: `${xpProgress}%` }}
                  />
                </div>
                <span className="text-[9px] font-bold text-slate-400 tabular-nums">
                  {petData.xp || 0}/{xpRequired} XP
                </span>
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <div className="flex items-center gap-1.5 bg-amber-500/10 border border-amber-500/20 px-2.5 py-1 rounded-full">
                <Coins size={12} className="text-amber-500" />
                <span className="text-xs font-black text-amber-600 dark:text-amber-400 tabular-nums">
                  {petData.coins || 0}
                </span>
              </div>
              <button
                type="button"
                onClick={() => {
                  Haptics.light();
                  setIsFullScreen((prev) => !prev);
                }}
                className="w-7 h-7 rounded-full bg-white/80 dark:bg-slate-800/80 border border-amber-800/15 dark:border-white/10 flex items-center justify-center text-slate-600 dark:text-slate-300 hover:text-accent-500 active:scale-90 transition-all cursor-pointer"
                title={isFullScreen ? (isEn ? 'Exit full screen' : 'Zamknij pełny ekran') : (isEn ? 'Full screen' : 'Pełny ekran')}
              >
                {isFullScreen ? <Minimize2 size={13} /> : <Maximize2 size={13} />}
              </button>
            </div>
          </div>

          {/* GŁÓWNA SCENA: Leśny Ogród-Baza Przyjaciela */}
          <div
            className={cn(
              'relative rounded-2xl overflow-hidden mb-4 border-0 shadow-inner transition-colors duration-700 bg-gradient-to-br flex flex-col justify-center',
              isFullScreen ? 'flex-1 min-h-[240px] py-10' : 'py-7',
              currentBg.id === 'room'
                ? 'from-emerald-100 to-amber-50 dark:from-slate-900 dark:to-emerald-950/60'
                : currentBg.gradient
            )}
          >
            {currentBg.id === 'room' && (
              <>
                <img
                  src="/pet/garden-hub.jpg"
                  alt={t('auto.pet_garden_alt', { defaultValue: "Leśny Ogród Gliko" })}
                  className="absolute inset-0 w-full h-full object-cover object-center pointer-events-none"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/25 via-transparent to-black/10 dark:from-slate-950/55 dark:via-slate-950/15 dark:to-slate-950/35 pointer-events-none" />
              </>
            )}

            {/* Przygaszenie w trybie Dobranoc */}
            {isGoodnight && (
              <div className="absolute inset-0 bg-slate-950/45 pointer-events-none transition-opacity duration-500 z-10" />
            )}

            {/* Górny pasek w Ogrodzie: Półka Trofeów + Lampka Dobranoc */}
            <button
              type="button"
              onClick={() => {
                Haptics.light();
                setGardenAlbumTab('album');
              }}
              className="absolute top-2.5 left-2.5 z-20 flex items-center gap-1 px-2.5 py-1 rounded-full bg-white/80 dark:bg-slate-900/75 backdrop-blur-sm border border-white/40 dark:border-white/10 text-[10px] font-black text-slate-700 dark:text-slate-200 shadow-sm hover:scale-105 transition-transform cursor-pointer"
              title={t('pet_world.trophy_shelf_title', { defaultValue: 'Półka z pucharami i Album' })}
            >
              <span>🏆</span>
              <span>{unlockedAchCount}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                Haptics.light();
                const next = !isGoodnight;
                setIsGoodnight(next);
                if (next) unlockSticker('cozy_night');
              }}
              className={cn(
                'absolute top-2.5 right-2.5 z-20 w-7 h-7 rounded-full flex items-center justify-center backdrop-blur-sm border shadow-sm transition-all cursor-pointer active:scale-90',
                isGoodnight
                  ? 'bg-indigo-950/85 border-indigo-400/40 text-amber-300'
                  : 'bg-white/80 dark:bg-slate-900/75 border-white/40 dark:border-white/10 text-amber-500'
              )}
              title={
                isGoodnight
                  ? t('pet_world.lamp_on', { defaultValue: 'Zapal światło' })
                  : t('pet_world.lamp_off', { defaultValue: 'Dobranoc (tryb snu)' })
              }
            >
              {isGoodnight ? <Moon size={13} /> : <Sun size={13} />}
            </button>

            {/* Dolny pasek w Ogrodzie: Zapasy + Animowana wyprawa */}
            <div className="absolute bottom-2 left-2.5 right-2.5 z-20 flex items-center justify-between pointer-events-none">
              <button
                type="button"
                onClick={() => {
                  Haptics.light();
                  setGardenAlbumTab('garden');
                }}
                className="pointer-events-auto px-2.5 py-0.5 rounded-full bg-white/80 dark:bg-slate-900/75 backdrop-blur-sm text-[10px] font-bold text-slate-700 dark:text-slate-200 shadow-sm cursor-pointer hover:scale-105 transition-transform"
              >
                🥣 {gardenStock}
              </button>

              {activeExpedition && (
                <motion.button
                  type="button"
                  animate={isExpDone ? { scale: [1, 1.05, 1] } : undefined}
                  transition={isExpDone ? { repeat: Infinity, duration: 1.4 } : undefined}
                  onClick={() => {
                    Haptics.light();
                    setAdventureModal('expeditions');
                  }}
                  className={cn(
                    'pointer-events-auto px-2.5 py-0.5 rounded-full backdrop-blur-sm text-[9px] font-black shadow-sm cursor-pointer transition-transform hover:scale-105 flex items-center gap-1.5 tabular-nums',
                    isExpDone
                      ? 'bg-emerald-500 text-white'
                      : 'bg-white/85 dark:bg-slate-900/80 text-accent-600 dark:text-accent-400 border border-accent-500/20'
                  )}
                >
                  {isExpDone ? (
                    <>
                      <motion.span animate={{ rotate: [-8, 8, -8] }} transition={{ repeat: Infinity, duration: 1.1 }}>
                        🎁
                      </motion.span>
                      <span>{t('pet_world.loot_ready', { defaultValue: 'Łup gotowy!' })}</span>
                    </>
                  ) : (
                    <>
                      <motion.span
                        animate={{ y: [0, -2, 0], rotate: [-6, 6, -6] }}
                        transition={{ repeat: Infinity, duration: 1.6 }}
                      >
                        {activeExpDef?.icon || '🧭'}
                      </motion.span>
                      <span>
                        {t('pet_world.on_expedition', { defaultValue: 'Na wyprawie' })} • {formatExpRemaining(expRemainingMs)}
                      </span>
                    </>
                  )}
                </motion.button>
              )}
            </div>

            {/* Spacerujący po Ogrodzie Gliko */}
            <div className="relative z-10 flex flex-col items-center justify-center">
              <motion.div
                animate={
                  mood === 'sleeping'
                    ? { x: 0 }
                    : reaction !== 'idle'
                      ? { y: [0, -10, 0], scale: [1, 1.08, 1] }
                      : { x: [-12, 12, -12] }
                }
                transition={
                  reaction !== 'idle'
                    ? { duration: 0.55 }
                    : { duration: 9, repeat: Infinity, ease: 'easeInOut' }
                }
                onClick={handlePet}
                className="cursor-pointer select-none"
              >
                <GlikoPetAvatar
                  mood={mood}
                  level={petData.level || 1}
                  colorId={petData.colorId || 'accent'}
                  auraId={petData.auraId || 'none'}
                  wingId={petData.wingId || 'none'}
                  tailId={petData.tailId || 'none'}
                  accessoryId={petData.currentAccessory || 'none'}
                  preferredStage={petData.preferredStage || null}
                  size={isFullScreen ? 136 : 104}
                  className="drop-shadow-md"
                />
              </motion.div>

              {/* Cząsteczki przy głaskaniu / karmieniu / sukcesie */}
              <AnimatePresence>
                {particles.map((p) => (
                  <motion.span
                    key={p.id}
                    initial={{ opacity: 1, y: -10, x: p.x }}
                    animate={{ opacity: 0, y: -55, x: p.x * 1.4, scale: 1.3 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.9 }}
                    className="absolute top-1/2 pointer-events-none text-sm"
                  >
                    ✨
                  </motion.span>
                ))}
              </AnimatePresence>
            </div>
          </div>

          {/* Dymek wypowiedzi przyjaciela + Tryb wsparcia 15 min przy niskim odczycie */}
          <div className="mb-4 space-y-2">
            <div className="px-3.5 py-2.5 rounded-2xl bg-[#f4ebd4] dark:bg-slate-800/70 border-0 text-center shadow-sm">
              <p className="text-[11px] font-bold text-amber-950 dark:text-slate-200 leading-snug">
                „{getSpeechText()}”
              </p>
            </div>
            {(glucose !== null && glucose < 70 || supportTimerEnd !== null) && (
              <div className="px-3 py-2 rounded-2xl bg-sky-500/10 border-0 shadow-xs flex items-center justify-between gap-2">
                <div className="text-left">
                  <p className="text-[10px] font-black text-sky-600 dark:text-sky-400 uppercase tracking-wider">
                    {t('pet_v2.support_mode_title', { defaultValue: 'Tryb wsparcia • Odliczanie 15 min' })}
                  </p>
                  <p className="text-[9px] text-slate-500 dark:text-slate-400">
                    {supportTimerEnd
                      ? supportTimerEnd <= expNow
                        ? t('pet_v2.support_timer_done', { defaultValue: 'Upłynęło 15 minut — pora na ponowny odczyt!' })
                        : t('pet_v2.support_timer_left', {
                            time: formatExpRemaining(supportTimerEnd - expNow),
                            defaultValue: `Do ponownego odczytu: ${formatExpRemaining(supportTimerEnd - expNow)}`,
                          })
                      : t('pet_v2.support_timer_hint', { defaultValue: 'Jestem obok — włącz przypomnienie na 15 min' })}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    Haptics.light();
                    if (supportTimerEnd && supportTimerEnd > expNow) {
                      setSupportTimerEnd(null);
                    } else {
                      setSupportTimerEnd(Date.now() + 15 * 60 * 1000);
                    }
                  }}
                  className="px-2.5 py-1 rounded-full bg-sky-500 text-white text-[9px] font-black uppercase tracking-wider shrink-0 cursor-pointer active:scale-95 transition-transform"
                >
                  {supportTimerEnd && supportTimerEnd > expNow ? 'Reset' : 'Start 15m'}
                </button>
              </div>
            )}
          </div>

          {/* Paski stanu: Humor i Energia/Nasycenie */}
          <div className="grid grid-cols-2 gap-3 mb-4">
            <div>
              <div className="flex justify-between text-[9px] font-bold text-slate-500 mb-1 uppercase tracking-wider">
                <span>{t('pet_v2.mood_label', { defaultValue: 'Humor' })}</span>
                <span className="flex items-center gap-0.5">
                  <Heart size={8} className="text-rose-500" fill="currentColor" /> {petData.happiness}%
                </span>
              </div>
              <div className="h-1.5 w-full bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                <div
                  className="h-full bg-rose-400 rounded-full transition-all duration-500"
                  style={{ width: `${petData.happiness}%` }}
                />
              </div>
            </div>
            <div>
              <div className="flex justify-between text-[9px] font-bold text-slate-500 mb-1 uppercase tracking-wider">
                <span>{t('auto.nasycenie', { defaultValue: 'Nasycenie' })}</span>
                <span className="flex items-center gap-0.5">
                  <Utensils size={8} className="text-amber-600" /> {petData.hunger || 0}%
                </span>
              </div>
              <div className="h-1.5 w-full bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                <div
                  className="h-full bg-amber-500 rounded-full transition-all duration-500"
                  style={{ width: `${petData.hunger || 0}%` }}
                />
              </div>
            </div>
          </div>

          {/* 4 PRZEJRZYSTE PRZYCISKI AKCJI */}
          <div className="grid grid-cols-2 gap-2 pt-3 border-t border-slate-200/60 dark:border-white/[0.06]">
            <button
              type="button"
              onClick={handleFeed}
              disabled={isFull}
              className={cn(
                'py-2.5 px-3 rounded-2xl text-[10px] font-black uppercase tracking-wider flex items-center justify-center gap-1.5 transition-all',
                isFull
                  ? 'bg-slate-100 text-slate-400 dark:bg-slate-800/50 dark:text-slate-500 cursor-not-allowed opacity-60'
                  : 'bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-600 dark:text-emerald-400 active:scale-95 cursor-pointer'
              )}
            >
              <Utensils size={13} />
              {isFull
                ? t('pet_world.full_stomach', { defaultValue: 'Najedzony' })
                : t('pet_v2.btn_feed', { count: gardenStock, defaultValue: `Nakarm (${gardenStock} 🌿)` })}
            </button>

            <button
              type="button"
              onClick={() => {
                Haptics.light();
                setAdventureModal('quiz');
              }}
              className="py-2.5 px-3 rounded-2xl text-[10px] font-black uppercase tracking-wider flex items-center justify-center gap-1.5 bg-accent-500/15 hover:bg-accent-500/25 text-accent-600 dark:text-accent-400 active:scale-95 transition-all cursor-pointer"
            >
              <Gamepad2 size={13} />
              {t('pet_v2.btn_learn_play', { defaultValue: 'Quiz & Gry' })}
            </button>

            <button
              type="button"
              onClick={() => {
                Haptics.light();
                setShowWorkshop(true);
              }}
              className="py-2.5 px-3 rounded-2xl text-[10px] font-black uppercase tracking-wider flex items-center justify-center gap-1.5 bg-slate-100/90 dark:bg-slate-800/80 hover:bg-slate-200/80 dark:hover:bg-slate-700/80 text-slate-700 dark:text-slate-200 active:scale-95 transition-all cursor-pointer"
            >
              <Wrench size={13} />
              {t('pet_v2.btn_workshop', { defaultValue: 'Warsztat' })}
            </button>

            <button
              type="button"
              onClick={() => {
                Haptics.light();
                setGardenAlbumTab('garden');
              }}
              className="py-2.5 px-3 rounded-2xl text-[10px] font-black uppercase tracking-wider flex items-center justify-center gap-1.5 bg-amber-500/10 hover:bg-amber-500/20 text-amber-600 dark:text-amber-400 active:scale-95 transition-all cursor-pointer"
            >
              <Flower2 size={13} />
              {t('pet_v2.btn_garden_album', { defaultValue: 'Ogród & Album' })}
            </button>

            <button
              type="button"
              onClick={() => {
                Haptics.light();
                setAdventureModal('expeditions');
              }}
              className={cn(
                'col-span-2 relative py-2.5 px-3 rounded-2xl text-[10px] font-black uppercase tracking-wider flex items-center justify-center gap-2 active:scale-95 transition-all cursor-pointer',
                isExpDone
                  ? 'bg-emerald-500 text-white shadow-sm'
                  : 'bg-sky-500/15 hover:bg-sky-500/25 text-sky-700 dark:text-sky-300'
              )}
            >
              <Compass size={14} />
              <span>
                {isExpDone
                  ? t('pet_world.loot_ready', { defaultValue: 'Wyprawa zakończona — Odbierz łup! 🎁' })
                  : activeExpedition
                    ? `${t('pet_world.expeditions_short', { defaultValue: 'Wyprawy' })} • ${formatExpRemaining(expRemainingMs)}`
                    : t('pet_world.expeditions_short', { defaultValue: 'Wyprawy' })}
              </span>
            </button>
          </div>
        </div>
      </div>
  );

  return (
    <>
      {isFullScreen && typeof document !== 'undefined'
        ? createPortal(cardInner, document.body)
        : <div className={embedded ? 'relative w-full z-10' : 'w-full'}>{cardInner}</div>}

      {/* Modal 1: Quiz, Gry i Wyprawy */}
      <BottomSheet
        isOpen={Boolean(adventureModal)}
        onClose={() => setAdventureModal(null)}
        maxWidthClass="max-w-md"
        zIndexClass="z-[125]"
        fullScreenOnMobile
        className="sm:max-h-[85vh] overflow-y-auto scrollbar-none"
      >
        {adventureModal && (
          <div className="flex flex-col flex-1 min-h-0">
            <div className="flex items-center justify-between mb-4 pb-3 border-b border-slate-200/60 dark:border-white/[0.06]">
              <h4 className="font-black text-base flex items-center gap-2 dark:text-white">
                <Sparkles size={18} className="text-accent-500" />
                {t('pet_v2.adventure_header', { defaultValue: 'Nauka, Gry i Wyprawy' })}
              </h4>
              <button
                type="button"
                onClick={() => setAdventureModal(null)}
                className="p-1.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-500 hover:text-slate-800 dark:hover:text-white cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>
            <PetAdventureModal
              initialTab={adventureModal}
              user={user}
              petName={petData.name}
              petLevel={petData.level || 1}
              activeExpedition={activeExpedition}
              unlockedItems={[
                ...(petData.unlockedWings || []).map((id) => `wing:${id}`),
                ...(petData.unlockedTails || []).map((id) => `tail:${id}`),
                ...(petData.unlockedAccessories || []).map((id) => `acc:${id}`),
                ...(petData.unlockedAuras || []).map((id) => `aura:${id}`),
                ...(petData.unlockedColors || []).map((id) => `color:${id}`),
                ...(petData.unlockedDecors || []).map((id) => `decor:${id}`),
                ...(petData.unlockedBackgrounds || []).map((id) => `bg:${id}`),
              ]}
              unlockedGear={petData.unlockedGear || []}
              equippedGearId={petData.equippedGearId || 'none'}
              onEquipGear={handleEquipGear}
              onStartExpedition={handleStartExpedition}
              onClaimExpedition={handleClaimExpedition}
              onWalkBoost={handleWalkBoost}
              onQuizComplete={handleQuizComplete}
              petAppearance={{
                name: petData.name,
                level: petData.level || 1,
                colorId: petData.colorId || 'accent',
                auraId: petData.auraId || 'none',
                wingId: petData.wingId || 'none',
                tailId: petData.tailId || 'none',
                accessoryId: petData.currentAccessory || 'none',
                preferredStage: petData.preferredStage || null,
              }}
              onOpenArcadeTab={
                setTab
                  ? () => {
                      setAdventureModal(null);
                      setIsFullScreen(false);
                      setTab('games');
                    }
                  : undefined
              }
            />
          </div>
        )}
      </BottomSheet>

      {/* Modal 2: Warsztat i Modyfikacje */}
      <BottomSheet
        isOpen={showWorkshop}
        onClose={() => setShowWorkshop(false)}
        maxWidthClass="max-w-md"
        zIndexClass="z-[125]"
        fullScreenOnMobile
        className="sm:max-h-[85vh] overflow-y-auto scrollbar-none"
      >
        <div>
          <div className="flex items-center justify-between mb-4 pb-3 border-b border-slate-200/60 dark:border-white/[0.06]">
            <h4 className="font-black text-base flex items-center gap-2 dark:text-white">
              <Wrench size={18} className="text-accent-500" />
              {t('pet_v2.workshop_header', { defaultValue: 'Warsztat & Garderoba' })}
            </h4>
            <button
              type="button"
              onClick={() => setShowWorkshop(false)}
              className="p-1.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-500 hover:text-slate-800 dark:hover:text-white cursor-pointer"
            >
              <X size={16} />
            </button>
          </div>
          <PetWorkshopModal
            petName={petData.name}
            level={petData.level || 1}
            coins={petData.coins || 0}
            colorId={petData.colorId || 'accent'}
            unlockedColors={petData.unlockedColors || ['accent']}
            auraId={petData.auraId || 'none'}
            unlockedAuras={petData.unlockedAuras || ['none']}
            wingId={petData.wingId || 'none'}
            unlockedWings={petData.unlockedWings || ['none']}
            tailId={petData.tailId || 'none'}
            unlockedTails={petData.unlockedTails || ['none']}
            accessoryId={petData.currentAccessory || 'none'}
            unlockedAccessories={petData.unlockedAccessories || ['none']}
            backgroundId={petData.currentBackground || 'room'}
            unlockedBackgrounds={petData.unlockedBackgrounds || ['room']}
            unlockedGear={petData.unlockedGear || []}
            discoveredGear={petData.discoveredGear || []}
            equippedGearId={petData.equippedGearId || 'none'}
            preferredStage={petData.preferredStage || null}
            unlockedAchievements={unlockedAchievementsList}
            onSelectColor={handleSelectColor}
            onSelectAura={handleSelectAura}
            onSelectWing={handleSelectWing}
            onSelectTail={handleSelectTail}
            onSelectAccessory={handleSelectAccessory}
            onBuyGear={handleBuyGear}
            onEquipGear={handleEquipGear}
            onSelectStage={handleSelectStage}
            onSelectBackground={handleSelectBackground}
          />
        </div>
      </BottomSheet>

      {/* Modal 3: Ogród TIR & Album Kolekcji */}
      <BottomSheet
        isOpen={Boolean(gardenAlbumTab)}
        onClose={() => setGardenAlbumTab(null)}
        maxWidthClass="max-w-md"
        zIndexClass="z-[125]"
        fullScreenOnMobile
        className="sm:max-h-[85vh] overflow-y-auto scrollbar-none"
      >
        {gardenAlbumTab && (
          <div className="space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200/60 dark:border-white/[0.06]">
              <h4 className="font-black text-base flex items-center gap-2 dark:text-white">
                {gardenAlbumTab === 'garden' ? (
                  <Flower2 size={18} className="text-emerald-500" />
                ) : (
                  <BookOpen size={18} className="text-amber-500" />
                )}
                {gardenAlbumTab === 'garden'
                  ? t('auto.ogród_tir', { defaultValue: 'Ogród TIR' })
                  : t('pet_world.album_title', { defaultValue: 'Album Kolekcji' })}
              </h4>
              <button
                type="button"
                onClick={() => setGardenAlbumTab(null)}
                className="p-1.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-500 hover:text-slate-800 dark:hover:text-white cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>

            <div className="flex gap-1 bg-slate-100 dark:bg-slate-800/60 p-1 rounded-xl">
              <button
                type="button"
                onClick={() => setGardenAlbumTab('garden')}
                className={cn(
                  'flex-1 py-2 rounded-lg text-[10px] font-black uppercase tracking-wider flex items-center justify-center gap-1 cursor-pointer transition-all',
                  gardenAlbumTab === 'garden' ? 'bg-white dark:bg-slate-700 text-emerald-500 shadow-sm' : 'text-slate-500'
                )}
              >
                <Flower2 size={12} /> {t('pet_v2.tab_garden_short', { defaultValue: 'Ogród' })}
              </button>
              <button
                type="button"
                onClick={() => setGardenAlbumTab('album')}
                className={cn(
                  'flex-1 py-2 rounded-lg text-[10px] font-black uppercase tracking-wider flex items-center justify-center gap-1 cursor-pointer transition-all',
                  gardenAlbumTab === 'album' ? 'bg-white dark:bg-slate-700 text-amber-500 shadow-sm' : 'text-slate-500'
                )}
              >
                <BookOpen size={12} /> {t('pet_world.album_title', { defaultValue: 'Album Kolekcji' })}
              </button>
            </div>

            {gardenAlbumTab === 'garden' ? (
              <GlikoGarden onHarvest={handleGardenHarvest} />
            ) : (
              <GlikoAlbumView
                petName={petData.name}
                unlockedStickers={unlockedStickers}
                petLevel={petData.level || 1}
                unlockedAchievementsCount={unlockedAchCount}
              />
            )}
          </div>
        )}
      </BottomSheet>

      {/* Modal świętowania (Awans / Ewolucja / Powrót z wyprawy) */}
      <BottomSheet
        isOpen={Boolean(celebrationModal)}
        onClose={() => setCelebrationModal(null)}
        maxWidthClass="max-w-sm"
        zIndexClass="z-[130]"
      >
        {celebrationModal && (
          <div className="text-center space-y-4 py-1">
            <span
              className={cn(
                'inline-block text-[10px] font-black uppercase tracking-wider px-3 py-1 rounded-full',
                celebrationModal.isEvolution
                  ? 'bg-amber-500/20 text-amber-700 dark:text-amber-300 border border-amber-500/30'
                  : 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400'
              )}
            >
              {celebrationModal.badge}
            </span>
            {celebrationModal.isEvolution ? (
              <motion.div
                initial={{ scale: 0.75, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                transition={{ type: 'spring', damping: 12 }}
                className="mx-auto w-48 h-48 rounded-3xl bg-gradient-to-br from-amber-100 to-emerald-50 dark:from-amber-950/40 dark:to-emerald-950/40 border-0 flex items-center justify-center shadow-inner"
              >
                <GlikoPetAvatar
                  mood="happy"
                  level={petData.level || 1}
                  colorId={petData.colorId || 'accent'}
                  auraId={petData.auraId || 'none'}
                  wingId={petData.wingId || 'none'}
                  tailId={petData.tailId || 'none'}
                  accessoryId={petData.currentAccessory || 'none'}
                  preferredStage={petData.preferredStage || null}
                  size={150}
                />
              </motion.div>
            ) : (
              <div className="mx-auto w-44 h-56 rounded-2xl bg-[#fbf6ea] border-0 overflow-hidden shadow-inner flex items-center justify-center">
                <video
                  src="/pet/panda-celebration.mp4"
                  autoPlay
                  loop
                  muted
                  playsInline
                  className="w-full h-full object-contain mix-blend-multiply"
                />
              </div>
            )}
            <div>
              <h4 className="text-lg font-black dark:text-white leading-tight">{celebrationModal.title}</h4>
              <p className="text-xs font-bold text-slate-500 dark:text-slate-400 mt-1">{celebrationModal.subtitle}</p>
            </div>
            <button
              type="button"
              onClick={() => setCelebrationModal(null)}
              className="w-full py-3 rounded-2xl bg-emerald-600 hover:bg-emerald-500 text-white font-black text-xs uppercase tracking-wider shadow-md active:scale-95 transition-all cursor-pointer"
            >
              {isEn ? 'Awesome!' : 'Super!'}
            </button>
          </div>
        )}
      </BottomSheet>
    </>
  );
}
