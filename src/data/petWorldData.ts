export type StickerRarity = 'common' | 'rare' | 'legendary';

export type ExpeditionTheme = 'forest' | 'beach' | 'meadow' | 'cave' | 'dragon' | 'space';

export interface PetExpedition {
  id: string;
  title: string;
  subtitle: string;
  icon: string;
  theme: ExpeditionTheme;
  durationMs: number;
  durationLabel: string;
  minLevel?: number;
  rewardCoins: number;
  rewardGardenFood: number;
  stickerId: string;
  unlockColorId?: string;
  unlockDecorId?: string;
  unlockGearId?: string;
  unlockAccessoryId?: string;
  unlockBackgroundId?: string;
  unlockWingId?: string;
  unlockTailId?: string;
  unlockAuraId?: string;
}

export interface AlbumSticker {
  id: string;
  name: string;
  icon: string;
  rarity: StickerRarity;
  hint: string;
}

export const EXPEDITIONS: PetExpedition[] = [
  {
    id: 'berry_forest',
    title: 'Jagodowy Las',
    subtitle: 'Szybki spacer po jagodowy kolor futra i Magiczny Kompas',
    icon: '🌲',
    theme: 'forest',
    durationMs: 30 * 60 * 1000,
    durationLabel: '30 min',
    minLevel: 1,
    rewardCoins: 25,
    rewardGardenFood: 2,
    stickerId: 'forest_berry',
    unlockColorId: 'berry',
    unlockGearId: 'magic_compass',
  },
  {
    id: 'sunny_beach',
    title: 'Słoneczna Plaża',
    subtitle: 'Spacer brzegiem morza po słoneczny kolor, plażę i Sakwę Odkrywcy',
    icon: '🏖️',
    theme: 'beach',
    durationMs: 60 * 60 * 1000,
    durationLabel: '1 godz.',
    minLevel: 2,
    rewardCoins: 35,
    rewardGardenFood: 2,
    stickerId: 'sunny_shell',
    unlockColorId: 'sunny',
    unlockBackgroundId: 'beach',
    unlockGearId: 'explorer_pack',
  },
  {
    id: 'enchanted_meadow',
    title: 'Zaczarowana Łąka',
    subtitle: 'Wędrówka wśród kwiatów po Kwiatową Bramę i aurę Iskierek',
    icon: '🦋',
    theme: 'meadow',
    durationMs: 90 * 60 * 1000,
    durationLabel: '1.5 godz.',
    minLevel: 4,
    rewardCoins: 45,
    rewardGardenFood: 3,
    stickerId: 'meadow_butterfly',
    unlockDecorId: 'arch',
    unlockAuraId: 'sparkles',
  },
  {
    id: 'crystal_cave',
    title: 'Kryształowa Grota',
    subtitle: 'Poszukiwanie skarbów: błękitny kolor, aura i Latarenka Wypraw',
    icon: '💎',
    theme: 'cave',
    durationMs: 2 * 60 * 60 * 1000,
    durationLabel: '2 godz.',
    minLevel: 6,
    rewardCoins: 55,
    rewardGardenFood: 3,
    stickerId: 'crystal_gem',
    unlockColorId: 'sky',
    unlockAuraId: 'ring',
    unlockGearId: 'warm_lantern',
  },
  {
    id: 'dragon_pass',
    title: 'Smocza Przełęcz',
    subtitle: 'Górska wyprawa po Latarenkę do ogrodu i Gwiezdny Pył',
    icon: '🐉',
    theme: 'dragon',
    durationMs: 3 * 60 * 60 * 1000,
    durationLabel: '3 godz.',
    minLevel: 8,
    rewardCoins: 75,
    rewardGardenFood: 4,
    stickerId: 'dragon_scale',
    unlockDecorId: 'lantern',
    unlockAuraId: 'starlight',
  },
  {
    id: 'space_station',
    title: 'Kosmiczna Stacja',
    subtitle: 'Wielka misja po kosmiczny kolor futra i gwiezdne tło',
    icon: '🚀',
    theme: 'space',
    durationMs: 4 * 60 * 60 * 1000,
    durationLabel: '4 godz.',
    minLevel: 10,
    rewardCoins: 100,
    rewardGardenFood: 5,
    stickerId: 'space_meteor',
    unlockColorId: 'galaxy',
    unlockBackgroundId: 'space',
  },
];

export const ALBUM_STICKERS: AlbumSticker[] = [
  {
    id: 'forest_berry',
    name: 'Leśna Jagódka',
    icon: '🫐',
    rarity: 'common',
    hint: 'Wyprawa: Jagodowy Las',
  },
  {
    id: 'water_drop',
    name: 'Wodny Przyjaciel',
    icon: '💧',
    rarity: 'common',
    hint: 'Wypij wodę razem z Gliko',
  },
  {
    id: 'cozy_night',
    name: 'Księżycowy Sen',
    icon: '🌙',
    rarity: 'common',
    hint: 'Użyj lampki „Dobranoc” w pokoju',
  },
  {
    id: 'crystal_gem',
    name: 'Błękitny Kryształ',
    icon: '💎',
    rarity: 'rare',
    hint: 'Wyprawa: Kryształowa Grota',
  },
  {
    id: 'garden_basket',
    name: 'Koszyk Plonów',
    icon: '🧺',
    rarity: 'rare',
    hint: 'Zbierz plony z Ogrodu TIR',
  },
  {
    id: 'space_meteor',
    name: 'Gwiezdny Pył',
    icon: '☄️',
    rarity: 'legendary',
    hint: 'Wyprawa: Kosmiczna Stacja',
  },
  {
    id: 'sunny_shell',
    name: 'Złota Muszelka',
    icon: '🐚',
    rarity: 'common',
    hint: 'Wyprawa: Słoneczna Plaża',
  },
  {
    id: 'first_pet',
    name: 'Ciepłe Głaski',
    icon: '🐾',
    rarity: 'common',
    hint: 'Pogłaszcz swojego Gliko',
  },
  {
    id: 'tasty_meal',
    name: 'Smaczny Kęs',
    icon: '🍎',
    rarity: 'common',
    hint: 'Nakarm Gliko posiłkiem',
  },
  {
    id: 'quest_hero',
    name: 'Łowca Zadań',
    icon: '📋',
    rarity: 'common',
    hint: 'Odbierz nagrodę za zadanie dzienne',
  },
  {
    id: 'fashion_star',
    name: 'Modny Gliko',
    icon: '🕶️',
    rarity: 'rare',
    hint: 'Kup skórkę, tło lub dodatek w sklepie',
  },
  {
    id: 'bullseye_throw',
    name: 'Złoty Rzut',
    icon: '🎯',
    rarity: 'rare',
    hint: 'Traf w dziesiątkę w grze Rzut Piłką',
  },
  {
    id: 'quiz_genius',
    name: 'Mistrz Quizu',
    icon: '🧠',
    rarity: 'rare',
    hint: 'Ukończ Quiz Wiedzy z Gliko',
  },
  {
    id: 'level_5_friend',
    name: 'Dorastanie',
    icon: '🌟',
    rarity: 'rare',
    hint: 'Osiągnij 5. poziom Gliko',
  },
  {
    id: 'level_10_legend',
    name: 'Wielki Mistrz',
    icon: '👑',
    rarity: 'legendary',
    hint: 'Osiągnij 10. poziom Gliko',
  },
  {
    id: 'collector_legend',
    name: 'Król Kolekcji',
    icon: '🏆',
    rarity: 'legendary',
    hint: 'Zbierz 10 innych naklejek w Albumie',
  },
  {
    id: 'meadow_butterfly',
    name: 'Leśny Motyl',
    icon: '🦋',
    rarity: 'rare',
    hint: 'Wyprawa: Zaczarowana Łąka',
  },
  {
    id: 'dragon_scale',
    name: 'Smocza Łuska',
    icon: '🐉',
    rarity: 'legendary',
    hint: 'Wyprawa: Smocza Przełęcz',
  },
];

export type PetEvolutionStage = 'sprout' | 'explorer' | 'guardian' | 'master';

export interface PetEvolutionDef {
  stage: PetEvolutionStage;
  minLevel: number;
  name: string;
  nameEn: string;
  description: string;
  descriptionEn: string;
  icon: string;
}

export const PET_EVOLUTIONS: PetEvolutionDef[] = [
  {
    stage: 'sprout',
    minLevel: 1,
    name: 'Maluch',
    nameEn: 'Sprout',
    description: 'Ciekawski towarzysz z listkiem na głowie',
    descriptionEn: 'Curious companion with a tiny sprout',
    icon: '🌱',
  },
  {
    stage: 'explorer',
    minLevel: 4,
    name: 'Odkrywca',
    nameEn: 'Explorer',
    description: 'Zyskuje uszka i odznakę podróżnika',
    descriptionEn: 'Grows ears and an explorer emblem',
    icon: '🧭',
  },
  {
    stage: 'guardian',
    minLevel: 8,
    name: 'Strażnik',
    nameEn: 'Guardian',
    description: 'Rozwija skrzydełka i kryształ energii',
    descriptionEn: 'Unlocks wings and an energy crystal',
    icon: '🛡️',
  },
  {
    stage: 'master',
    minLevel: 13,
    name: 'Mistrz Gliko',
    nameEn: 'Master Gliko',
    description: 'Pełna forma ze świetlistą aurą i koroną',
    descriptionEn: 'Full form with a radiant aura and halo',
    icon: '✨',
  },
];

export function getPetEvolution(level: number): PetEvolutionDef {
  let current = PET_EVOLUTIONS[0];
  for (const evo of PET_EVOLUTIONS) {
    if (level >= evo.minLevel) current = evo;
  }
  return current;
}

export interface PetColorDef {
  id: string;
  name: string;
  nameEn: string;
  from: string;
  to: string;
  price: number;
}

export const PET_COLORS: PetColorDef[] = [
  { id: 'accent', name: 'Klasyczny', nameEn: 'Classic', from: '#818cf8', to: '#6366f1', price: 0 },
  { id: 'mint', name: 'Miętowy', nameEn: 'Mint', from: '#6ee7b7', to: '#10b981', price: 80 },
  { id: 'sky', name: 'Błękitny', nameEn: 'Sky Blue', from: '#7dd3fc', to: '#0284c7', price: 80 },
  { id: 'sunny', name: 'Słoneczny', nameEn: 'Sunny', from: '#fde047', to: '#f59e0b', price: 120 },
  { id: 'berry', name: 'Jagodowy', nameEn: 'Berry', from: '#f9a8d4', to: '#db2777', price: 150 },
  { id: 'galaxy', name: 'Kosmiczny', nameEn: 'Galaxy', from: '#c4b5fd', to: '#4338ca', price: 220 },
];

export interface PetAuraDef {
  id: string;
  name: string;
  nameEn: string;
  icon: string;
  price: number;
  minLevel?: number;
}

export const PET_AURAS: PetAuraDef[] = [
  { id: 'none', name: 'Brak aury', nameEn: 'No aura', icon: '⚪', price: 0 },
  { id: 'sparkles', name: 'Iskierki', nameEn: 'Sparkles', icon: '✨', price: 120, minLevel: 2 },
  { id: 'ring', name: 'Pierścień Światła', nameEn: 'Light Ring', icon: '💫', price: 200, minLevel: 4 },
  { id: 'starlight', name: 'Gwiezdny Pył', nameEn: 'Stardust', icon: '🌟', price: 320, minLevel: 8 },
];

export interface GardenDecorDef {
  id: string;
  name: string;
  nameEn: string;
  icon: string;
  price: number;
  description: string;
  descriptionEn: string;
}

export const GARDEN_DECORS: GardenDecorDef[] = [
  {
    id: 'house',
    name: 'Domek Gliko',
    nameEn: 'Gliko House',
    icon: '🏡',
    price: 0,
    description: 'Przytulny domek w głębi ogrodu',
    descriptionEn: 'Cozy cottage in the garden',
  },
  {
    id: 'bench',
    name: 'Ławka Ogrodowa',
    nameEn: 'Garden Bench',
    icon: '🪑',
    price: 90,
    description: 'Miejsce odpoczynku po quizach',
    descriptionEn: 'A resting spot after quizzes',
  },
  {
    id: 'lantern',
    name: 'Latarenka',
    nameEn: 'Garden Lantern',
    icon: '🏮',
    price: 110,
    description: 'Ciepłe światło w trybie Dobranoc',
    descriptionEn: 'Warm glow in Goodnight mode',
  },
  {
    id: 'pond',
    name: 'Oczko Wodne',
    nameEn: 'Garden Pond',
    icon: '🪷',
    price: 160,
    description: 'Spokojna woda z liliami',
    descriptionEn: 'Peaceful pond with water lilies',
  },
  {
    id: 'arch',
    name: 'Kwiatowa Brama',
    nameEn: 'Flower Arch',
    icon: '🌸',
    price: 240,
    description: 'Kwitnące wejście do bazy',
    descriptionEn: 'Blooming entrance to your base',
  },
];

export interface PetWingDef {
  id: string;
  name: string;
  nameEn: string;
  icon: string;
  price: number;
  unlockAchievementId?: string;
  achievementTitle?: string;
  achievementTitleEn?: string;
}

export const PET_WINGS: PetWingDef[] = [
  { id: 'none', name: 'Brak skrzydeł', nameEn: 'No wings', icon: '➖', price: 0 },
  {
    id: 'feather',
    name: 'Złote Piórka',
    nameEn: 'Golden Feathers',
    icon: '🪶',
    price: 160,
  },
  {
    id: 'angel',
    name: 'Skrzydła Anielskie',
    nameEn: 'Angel Wings',
    icon: '🪽',
    price: 0,
    unlockAchievementId: 'tir_master',
    achievementTitle: 'Mistrz Normy (TIR > 65%)',
    achievementTitleEn: 'Range Master (TIR > 65%)',
  },
  {
    id: 'butterfly',
    name: 'Skrzydła Motyla',
    nameEn: 'Butterfly Wings',
    icon: '🦋',
    price: 0,
  },
  {
    id: 'dragon',
    name: 'Skrzydła Smoka',
    nameEn: 'Dragon Wings',
    icon: '🐉',
    price: 0,
  },
  {
    id: 'cyber',
    name: 'Skrzydła Kosmiczne',
    nameEn: 'Cyber Wings',
    icon: '🚀',
    price: 0,
  },
];

export interface PetTailDef {
  id: string;
  name: string;
  nameEn: string;
  icon: string;
  price: number;
  unlockAchievementId?: string;
  achievementTitle?: string;
  achievementTitleEn?: string;
}

export const PET_TAILS: PetTailDef[] = [
  { id: 'none', name: 'Brak ogona', nameEn: 'No tail', icon: '➖', price: 0 },
  {
    id: 'fluffy',
    name: 'Puszysty Ogonek',
    nameEn: 'Fluffy Tail',
    icon: '🐇',
    price: 90,
  },
  {
    id: 'fox',
    name: 'Lisi Ogon',
    nameEn: 'Fox Tail',
    icon: '🦊',
    price: 0,
  },
  {
    id: 'mermaid',
    name: 'Płetwa Plażowa',
    nameEn: 'Beach Fin',
    icon: '🧜',
    price: 0,
  },
  {
    id: 'dragon_tail',
    name: 'Smoczy Ogon',
    nameEn: 'Dragon Tail',
    icon: '🔥',
    price: 0,
  },
  {
    id: 'star_tail',
    name: 'Gwiezdny Ogon',
    nameEn: 'Star Tail',
    icon: '🌠',
    price: 0,
    unlockAchievementId: 'quiz_master',
    achievementTitle: 'Mistrz Quizu (5 quizów)',
    achievementTitleEn: 'Quiz Master (5 quizzes)',
  },
];

export interface PetGearAccessoryDef {
  id: string;
  name: string;
  nameEn: string;
  description: string;
  descriptionEn: string;
  icon: string;
  price: number;
}

export const PET_GEAR_ACCESSORIES: PetGearAccessoryDef[] = [
  {
    id: 'none',
    name: 'Bez dodatków',
    nameEn: 'None',
    description: 'Naturalny wygląd towarzysza',
    descriptionEn: 'Natural companion look',
    icon: '🐾',
    price: 0,
  },
  {
    id: 'cgm_patch',
    name: 'Sensor CGM na łapce',
    nameEn: 'CGM Sensor Patch',
    description: 'Mały sensor noszony z dumą na łapce',
    descriptionEn: 'Tiny sensor worn proudly on the paw',
    icon: '🔘',
    price: 60,
  },
  {
    id: 'pump_case',
    name: 'Etui na pompę / pena',
    nameEn: 'Pump / Pen Case',
    description: 'Kolorowe etui przypięte przy pasku',
    descriptionEn: 'Colorful case clipped to the belt',
    icon: '📱',
    price: 90,
  },
  {
    id: 'rescue_pack',
    name: 'Plecak ratunkowy',
    nameEn: 'Rescue Pack',
    description: 'Plecaczek z soczkiem i dekstrozą na szybki spadek',
    descriptionEn: 'Backpack with juice & dextrose for lows',
    icon: '🎒',
    price: 120,
  },
];

export interface ExpeditionGearDef {
  id: string;
  name: string;
  nameEn: string;
  effect: string;
  effectEn: string;
  icon: string;
  price: number;
  requiresExpeditionId?: string;
  timeMultiplier?: number;
  coinMultiplier?: number;
  rareLootBonusPct?: number;
  extraGardenFood?: number;
  xpBonus?: number;
}

export const EXPEDITION_GEAR: ExpeditionGearDef[] = [
  {
    id: 'magic_compass',
    name: 'Magiczny Kompas',
    nameEn: 'Magic Compass',
    effect: 'Skraca czas wyprawy o 25%',
    effectEn: 'Reduces expedition time by 25%',
    icon: '🧭',
    price: 160,
    requiresExpeditionId: 'berry_forest',
    timeMultiplier: 0.75,
  },
  {
    id: 'explorer_pack',
    name: 'Sakwa Odkrywcy',
    nameEn: 'Explorer Satchel',
    effect: 'Zwiększa monety z wyprawy o +35%',
    effectEn: 'Increases expedition coins by +35%',
    icon: '👜',
    price: 200,
    requiresExpeditionId: 'sunny_beach',
    coinMultiplier: 1.35,
  },
  {
    id: 'warm_lantern',
    name: 'Latarenka Wypraw',
    nameEn: 'Trail Lantern',
    effect: '+50% szansy na rzadki skarb i +2 przekąski',
    effectEn: '+50% rare treasure chance & +2 snacks',
    icon: '🏮',
    price: 220,
    requiresExpeditionId: 'crystal_cave',
    rareLootBonusPct: 50,
    extraGardenFood: 2,
  },
  {
    id: 'peace_shield',
    name: 'Tarcza Spokoju',
    nameEn: 'Peace Shield',
    effect: 'Panda nie robi się głodna ani smutna, gdy odpoczywasz + 25 XP z wyprawy',
    effectEn: "Panda won't get hungry or sad while you rest + 25 XP per expedition",
    icon: '🛡️',
    price: 140,
    xpBonus: 25,
  },
];

export function calculateLevelProgress(currentLevel: number, currentXp: number, addXp: number) {
  const safeLevel = Math.max(1, currentLevel || 1);
  let nextLevel = safeLevel;
  let nextXp = Math.max(0, (currentXp || 0) + Math.max(0, addXp));
  let leveledUp = false;

  while (nextXp >= nextLevel * 100) {
    nextXp -= nextLevel * 100;
    nextLevel += 1;
    leveledUp = true;
  }

  const prevEvolution = getPetEvolution(safeLevel);
  const nextEvolution = getPetEvolution(nextLevel);

  return {
    nextLevel,
    nextXp,
    leveledUp,
    evolved: leveledUp && prevEvolution.stage !== nextEvolution.stage,
    prevEvolution,
    nextEvolution,
  };
}

export function calculateExpeditionDurationMs(baseDurationMs: number, gearId?: string): number {
  const gear = gearId && gearId !== 'none' ? EXPEDITION_GEAR.find((g) => g.id === gearId) : undefined;
  if (!gear?.timeMultiplier) return baseDurationMs;
  return Math.max(60_000, Math.round(baseDurationMs * gear.timeMultiplier));
}

export function isExpeditionUnlocked(exp: PetExpedition, petLevel: number): boolean {
  return (petLevel || 1) >= (exp.minLevel || 1);
}

export function dispatchArcadeReward(coins: number, xp: number, gameName: string) {
  if (typeof window === 'undefined' || (coins <= 0 && xp <= 0)) return;
  window.dispatchEvent(
    new CustomEvent('gliko_arcade_reward', {
      detail: { coins, xp, gameName },
    })
  );
}
