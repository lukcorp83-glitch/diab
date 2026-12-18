import React, { useEffect, useState } from 'react';
import { Compass, Clock, Gift, BookOpen, Lock, Coins, Award, Sparkles } from 'lucide-react';
import { motion } from 'motion/react';
import { useTranslation } from 'react-i18next';
import {
  EXPEDITIONS,
  ALBUM_STICKERS,
  PET_WINGS,
  PET_TAILS,
  PET_AURAS,
  PET_COLORS,
  GARDEN_DECORS,
  EXPEDITION_GEAR,
  PetExpedition,
  ExpeditionTheme,
  StickerRarity,
} from '../data/petWorldData';
import { ACCESSORIES, BACKGROUNDS } from '../data/petDatabase';
import { cn } from '../lib/utils';

export interface ActiveExpeditionState {
  id: string;
  startedAt: number;
  endsAt: number;
  gearId?: string;
}

interface ExpeditionsViewProps {
  petName: string;
  petLevel?: number;
  activeExpedition: ActiveExpeditionState | null;
  unlockedItems?: string[];
  unlockedGear?: string[];
  equippedGearId?: string;
  onEquipGear?: (gearId: string) => void;
  onStart: (exp: PetExpedition) => void;
  onClaim: (exp: PetExpedition) => void;
  onWalkBoost?: () => void;
}

const THEME_GRADIENTS: Record<ExpeditionTheme, string> = {
  forest: 'from-emerald-600 via-teal-700 to-emerald-900',
  beach: 'from-sky-400 via-cyan-500 to-amber-300',
  meadow: 'from-pink-400 via-fuchsia-500 to-emerald-400',
  cave: 'from-indigo-700 via-sky-800 to-slate-900',
  dragon: 'from-orange-600 via-rose-700 to-slate-900',
  space: 'from-indigo-900 via-violet-900 to-black',
};

function ExpeditionBannerArt({ theme, icon }: { theme: ExpeditionTheme; icon: string }) {
  return (
    <div className={cn('relative h-20 w-full rounded-xl overflow-hidden bg-gradient-to-br flex items-center justify-between px-4', THEME_GRADIENTS[theme])}>
      {/* Dekoracyjna grafika SVG dla danej krainy */}
      <svg className="absolute inset-0 w-full h-full opacity-35 pointer-events-none" viewBox="0 0 320 80" preserveAspectRatio="none">
        {theme === 'forest' && (
          <>
            <path d="M0 80 L40 35 L80 80 Z" fill="#064e3b" />
            <path d="M55 80 L105 22 L155 80 Z" fill="#065f46" />
            <path d="M210 80 L265 28 L320 80 Z" fill="#064e3b" />
            <circle cx="275" cy="20" r="10" fill="#fde68a" opacity="0.8" />
          </>
        )}
        {theme === 'beach' && (
          <>
            <circle cx="265" cy="22" r="14" fill="#fef08a" />
            <path d="M0 60 Q80 48 160 60 T320 60 L320 80 L0 80 Z" fill="#0284c7" />
            <path d="M0 68 Q90 58 180 68 T320 68 L320 80 L0 80 Z" fill="#fcd34d" />
          </>
        )}
        {theme === 'meadow' && (
          <>
            <path d="M0 62 Q90 42 180 62 T320 56 L320 80 L0 80 Z" fill="#10b981" />
            <circle cx="60" cy="24" r="4" fill="#fef08a" />
            <circle cx="140" cy="18" r="3" fill="#ffffff" />
            <circle cx="240" cy="26" r="5" fill="#fbcfe8" />
          </>
        )}
        {theme === 'cave' && (
          <>
            <polygon points="30,80 50,24 72,80" fill="#38bdf8" />
            <polygon points="90,80 112,38 134,80" fill="#818cf8" />
            <polygon points="240,80 264,18 288,80" fill="#38bdf8" />
          </>
        )}
        {theme === 'dragon' && (
          <>
            <path d="M0 80 L70 18 L140 80 Z" fill="#450a0a" />
            <path d="M110 80 L195 10 L280 80 Z" fill="#7c2d12" />
            <circle cx="265" cy="22" r="12" fill="#fb923c" />
          </>
        )}
        {theme === 'space' && (
          <>
            <circle cx="50" cy="20" r="2" fill="#ffffff" />
            <circle cx="120" cy="34" r="1.5" fill="#ffffff" />
            <circle cx="195" cy="16" r="2.2" fill="#fde047" />
            <circle cx="265" cy="36" r="16" fill="#6366f1" />
            <ellipse cx="265" cy="36" rx="26" ry="5" stroke="#c7d2fe" strokeWidth="2" fill="none" transform="rotate(-15 265 36)" />
          </>
        )}
      </svg>

      <div className="relative z-10 flex items-center gap-3">
        <span className="w-11 h-11 rounded-2xl bg-white/20 backdrop-blur-sm border border-white/30 flex items-center justify-center text-2xl shadow-md">
          {icon}
        </span>
      </div>
    </div>
  );
}

export function GlikoExpeditionsView({
  petName,
  petLevel = 1,
  activeExpedition,
  unlockedItems = [],
  unlockedGear = [],
  equippedGearId = 'none',
  onEquipGear,
  onStart,
  onClaim,
  onWalkBoost,
}: ExpeditionsViewProps) {
  const { t, i18n } = useTranslation();
  const isEn = i18n.language?.startsWith('en');
  const [now, setNow] = useState(Date.now());

  useEffect(() => {
    if (!activeExpedition) return;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [activeExpedition]);

  const activeDef = activeExpedition ? EXPEDITIONS.find((e) => e.id === activeExpedition.id) : null;
  const remainingMs = activeExpedition ? Math.max(0, activeExpedition.endsAt - now) : 0;
  const isReady = Boolean(activeExpedition && remainingMs <= 0);
  const progressPct = activeExpedition
    ? Math.min(
        100,
        Math.max(
          4,
          Math.round(
            ((now - activeExpedition.startedAt) /
              Math.max(1, activeExpedition.endsAt - activeExpedition.startedAt)) *
              100
          )
        )
      )
    : 0;

  const formatRemaining = (ms: number) => {
    const totalSec = Math.ceil(ms / 1000);
    const hrs = Math.floor(totalSec / 3600);
    const mins = Math.floor((totalSec % 3600) / 60);
    const secs = totalSec % 60;
    if (hrs > 0) return `${hrs}h ${mins}m`;
    if (mins > 0) return `${mins}m ${secs}s`;
    return `${secs}s`;
  };

  const getExpeditionShopLoot = (exp: PetExpedition) => {
    const loot: { id: string; icon: string; label: string; owned: boolean }[] = [];
    if (exp.unlockGearId) {
      const gr = EXPEDITION_GEAR.find((x) => x.id === exp.unlockGearId);
      if (gr) loot.push({ id: `gear_${gr.id}`, icon: gr.icon, label: isEn ? gr.nameEn : gr.name, owned: unlockedGear.includes(gr.id) || unlockedItems.includes(`gear:${gr.id}`) });
    }
    if (exp.unlockColorId) {
      const col = PET_COLORS.find((x) => x.id === exp.unlockColorId);
      if (col) loot.push({ id: `color_${col.id}`, icon: '🎨', label: isEn ? col.nameEn : col.name, owned: unlockedItems.includes(`color:${col.id}`) });
    }
    if (exp.unlockDecorId) {
      const dec = GARDEN_DECORS.find((x) => x.id === exp.unlockDecorId);
      if (dec) loot.push({ id: `decor_${dec.id}`, icon: dec.icon, label: isEn ? dec.nameEn : dec.name, owned: unlockedItems.includes(`decor:${dec.id}`) });
    }
    if (exp.unlockAccessoryId) {
      const acc = ACCESSORIES.find((x) => x.id === exp.unlockAccessoryId);
      if (acc) loot.push({ id: `acc_${acc.id}`, icon: acc.icon, label: isEn && acc.nameEn ? acc.nameEn : acc.name, owned: unlockedItems.includes(`acc:${acc.id}`) });
    }
    if (exp.unlockAuraId) {
      const au = PET_AURAS.find((x) => x.id === exp.unlockAuraId);
      if (au) loot.push({ id: `aura_${au.id}`, icon: au.icon, label: isEn ? au.nameEn : au.name, owned: unlockedItems.includes(`aura:${au.id}`) });
    }
    if (exp.unlockBackgroundId) {
      const bg = BACKGROUNDS.find((x) => x.id === exp.unlockBackgroundId);
      if (bg) loot.push({ id: `bg_${bg.id}`, icon: bg.icon, label: isEn && bg.nameEn ? bg.nameEn : bg.name, owned: unlockedItems.includes(`bg:${bg.id}`) });
    }
    return loot;
  };

  const activeGear = EXPEDITION_GEAR.find((g) => g.id === equippedGearId);
  const expeditionGearList = EXPEDITION_GEAR.filter((g) => g.id !== 'peace_shield');
  const ownedGearDefs = expeditionGearList.filter((g) => unlockedGear.includes(g.id));
  const lockedGearDefs = expeditionGearList.filter((g) => !unlockedGear.includes(g.id));

  return (
    <div className="space-y-4">
      {/* Wybór 1 przedmiotu ułatwiającego wyprawę */}
      {!activeExpedition && onEquipGear && (
        <div className="p-3 rounded-2xl bg-[#efe4ce] dark:bg-slate-800/75 border-2 border-amber-800/20 dark:border-white/10 space-y-2">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <span className="text-[10px] font-black uppercase tracking-wider text-amber-950 dark:text-slate-200">
              {t('pet_v2.equip_for_expedition', { defaultValue: 'Przedmiot na wyprawę (max 1)' })}
            </span>
            {activeGear && (
              <span className="text-[9px] font-bold text-emerald-700 dark:text-emerald-400">
                {activeGear.icon} {isEn ? activeGear.effectEn : activeGear.effect}
              </span>
            )}
          </div>
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => onEquipGear('none')}
              className={cn(
                'px-2.5 py-1 rounded-xl text-[9px] font-black uppercase border transition-all cursor-pointer',
                equippedGearId === 'none'
                  ? 'bg-amber-800 text-white border-amber-900'
                  : 'bg-[#fffaf0] dark:bg-slate-900 text-amber-950 dark:text-slate-300 border-amber-800/20'
              )}
            >
              {t('pet_v2.equipped_slot_empty', { defaultValue: 'Brak' })}
            </button>
            {ownedGearDefs.map((g) => (
              <button
                key={g.id}
                type="button"
                onClick={() => onEquipGear(g.id)}
                className={cn(
                  'px-2.5 py-1 rounded-xl text-[9px] font-black flex items-center gap-1 border transition-all cursor-pointer',
                  equippedGearId === g.id
                    ? 'bg-emerald-600 text-white border-emerald-700 shadow-sm'
                    : 'bg-[#fffaf0] dark:bg-slate-900 text-amber-950 dark:text-slate-200 border-amber-800/20'
                )}
                title={isEn ? g.effectEn : g.effect}
              >
                <span>{g.icon}</span>
                <span>{isEn ? g.nameEn : g.name}</span>
              </button>
            ))}
            {lockedGearDefs.map((g) => {
              const reqExp = EXPEDITIONS.find((e) => e.id === g.requiresExpeditionId);
              const expTitle = reqExp
                ? t(`pet_world.exp_${reqExp.id}_title`, { defaultValue: reqExp.title })
                : '';
              const hint = expTitle
                ? (isEn ? `Unlock in ${expTitle}, buy in Workshop (${g.effectEn})` : `Odkryj: ${expTitle}, kup w Warsztacie (${g.effect})`)
                : (isEn ? `Buy in Workshop (${g.effectEn})` : `Kup w Warsztacie (${g.effect})`);
              return (
                <span
                  key={g.id}
                  title={hint}
                  className="px-2.5 py-1 rounded-xl text-[9px] font-bold flex items-center gap-1 border border-dashed border-amber-800/20 dark:border-white/10 bg-black/5 dark:bg-white/5 text-amber-900/60 dark:text-slate-400"
                >
                  <Lock size={10} />
                  <span>{g.icon}</span>
                  <span>{isEn ? g.nameEn : g.name}</span>
                </span>
              );
            })}
          </div>
          {ownedGearDefs.length === 0 && (
            <p className="text-[10px] text-amber-900/70 dark:text-slate-400">
              {t('pet_v2.no_gear_yet', { defaultValue: 'Zdobądź przedmioty na wyprawach i kup je w Warsztacie, aby ułatwić kolejne misje!' })}
            </p>
          )}
        </div>
      )}

      {activeExpedition && activeDef && (
        <div className="p-4 rounded-2xl bg-accent-500/10 border border-accent-500/25 space-y-3">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <motion.div
                animate={!isReady ? { y: [0, -3, 0], rotate: [-4, 4, -4] } : { scale: [1, 1.08, 1] }}
                transition={{ repeat: Infinity, duration: isReady ? 1.4 : 2 }}
                className="w-11 h-11 rounded-2xl bg-white/90 dark:bg-slate-800 flex items-center justify-center text-2xl shadow-sm"
              >
                {activeDef.icon}
              </motion.div>
              <div>
                <span className="text-[9px] font-black uppercase tracking-widest text-accent-500 block">
                  {isReady
                    ? t('pet_world.expedition_returned', { name: petName, defaultValue: `${petName} wrócił z wyprawy!` })
                    : t('pet_world.expedition_in_progress', { name: petName, defaultValue: `${petName} w drodze` })}
                </span>
                <h5 className="text-sm font-black dark:text-white">
                  {t(`pet_world.exp_${activeDef.id}_title`, { defaultValue: activeDef.title })}
                </h5>
              </div>
            </div>
            <div className="text-right">
              {isReady ? (
                <span className="text-[10px] font-black text-emerald-600 dark:text-emerald-400 bg-emerald-500/15 px-2.5 py-1 rounded-full">
                  {t('pet_world.expedition_ready_badge', { defaultValue: 'Gotowe!' })}
                </span>
              ) : (
                <span className="text-xs font-black text-slate-700 dark:text-slate-200 flex items-center gap-1 tabular-nums">
                  <Clock size={12} className="text-accent-500 animate-pulse" />
                  {formatRemaining(remainingMs)}
                </span>
              )}
            </div>
          </div>

          <div className="h-1.5 rounded-full bg-white/70 dark:bg-slate-900/60 overflow-hidden">
            <div
              className="h-full bg-accent-500 rounded-full transition-all duration-500"
              style={{ width: `${isReady ? 100 : progressPct}%` }}
            />
          </div>

          {!isReady && onWalkBoost && (
            <button
              type="button"
              onClick={onWalkBoost}
              className="w-full py-2 rounded-xl bg-sky-500/15 hover:bg-sky-500/25 text-sky-600 dark:text-sky-400 font-black text-[10px] uppercase tracking-wider flex items-center justify-center gap-1.5 transition-all active:scale-95 cursor-pointer"
            >
              <span>🚶</span>
              <span>{t('pet_v2.walk_boost_btn', { defaultValue: 'Dodaj spacer (-15 min szybciej!)' })}</span>
            </button>
          )}

          {isReady && (
            <button
              type="button"
              onClick={() => onClaim(activeDef)}
              className="w-full py-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-black text-xs uppercase tracking-wider flex items-center justify-center gap-2 shadow-md active:scale-95 transition-all cursor-pointer"
            >
              <Gift size={15} />
              {t('pet_world.expedition_claim', {
                coins: activeDef.rewardCoins,
                food: activeDef.rewardGardenFood,
                defaultValue: `Odbierz łupy (+${activeDef.rewardCoins} 🪙, +${activeDef.rewardGardenFood} 🌿)`,
              })}
            </button>
          )}
        </div>
      )}

      <div className="space-y-3">
        {EXPEDITIONS.map((exp) => {
          const isThisActive = activeExpedition?.id === exp.id;
          const isLevelLocked = exp.minLevel ? petLevel < exp.minLevel : false;
          const shopLoot = getExpeditionShopLoot(exp);
          const effectiveMs = activeGear?.timeMultiplier ? Math.round(exp.durationMs * activeGear.timeMultiplier) : exp.durationMs;
          const effectiveMins = Math.round(effectiveMs / 60000);
          const effectiveDurationText = effectiveMins >= 60
            ? `${(effectiveMins / 60).toFixed(effectiveMins % 60 === 0 ? 0 : 1)} ${isEn ? 'h' : 'godz.'}`
            : `${effectiveMins} min`;
          const effectiveCoins = activeGear?.coinMultiplier ? Math.round(exp.rewardCoins * activeGear.coinMultiplier) : exp.rewardCoins;
          const effectiveFood = exp.rewardGardenFood + (activeGear?.extraGardenFood || 0);

          return (
            <div
              key={exp.id}
              className={cn(
                'p-3 rounded-2xl border-2 transition-all flex flex-col gap-2.5',
                isThisActive
                  ? 'border-emerald-600/50 bg-emerald-500/10'
                  : isLevelLocked
                    ? 'border-slate-300/60 dark:border-white/[0.06] bg-slate-100/80 dark:bg-slate-900/50 opacity-75'
                    : 'border-amber-800/20 dark:border-white/[0.08] bg-[#f7efe0] dark:bg-slate-800/60'
              )}
            >
              <div className="relative">
                <ExpeditionBannerArt theme={exp.theme} icon={exp.icon} />
                {isLevelLocked && (
                  <div className="absolute inset-0 rounded-xl bg-slate-950/55 backdrop-blur-[1px] flex items-center justify-center gap-1.5 text-white text-xs font-black">
                    <Lock size={14} />
                    <span>
                      {isEn ? `Level ${exp.minLevel} required` : `Wymagany poziom ${exp.minLevel}`}
                    </span>
                  </div>
                )}
                <span className={cn(
                  'absolute top-2.5 right-2.5 text-[10px] font-black text-white backdrop-blur-sm px-2.5 py-0.5 rounded-full',
                  activeGear?.timeMultiplier && !isLevelLocked ? 'bg-emerald-600/90' : 'bg-black/45'
                )}>
                  {effectiveDurationText}
                </span>
              </div>

              <div>
                <h5 className="text-sm font-black dark:text-white">
                  {t(`pet_world.exp_${exp.id}_title`, { defaultValue: exp.title })}
                </h5>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug">
                  {t(`pet_world.exp_${exp.id}_sub`, { defaultValue: exp.subtitle })}
                </p>
              </div>

              {/* Lista rzeczy do zdobycia do Warsztatu */}
              {shopLoot.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {shopLoot.map((item) => (
                    <span
                      key={item.id}
                      className={cn(
                        'text-[9px] font-black px-2 py-0.5 rounded-full flex items-center gap-1 border',
                        item.owned
                          ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20'
                          : 'bg-white/80 dark:bg-slate-900/60 text-accent-600 dark:text-accent-400 border-accent-500/20'
                      )}
                    >
                      <span>{item.icon}</span>
                      <span>{item.label}</span>
                      {item.owned && <span>✓</span>}
                    </span>
                  ))}
                </div>
              )}

              <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-200/50 dark:border-white/[0.05]">
                <div className="flex flex-wrap items-center gap-2 text-[10px] font-bold text-slate-500 dark:text-slate-400">
                  <span className="text-amber-600 dark:text-amber-400 flex items-center gap-0.5">
                    <Coins size={11} /> +{effectiveCoins}
                  </span>
                  <span>• +{effectiveFood} 🌿</span>
                  {activeGear?.rareLootBonusPct && (
                    <span className="text-emerald-600 dark:text-emerald-400">• +{activeGear.rareLootBonusPct}% ✨</span>
                  )}
                  {activeGear?.xpBonus && (
                    <span className="text-accent-500">• +{activeGear.xpBonus} XP</span>
                  )}
                </div>

                <button
                  type="button"
                  disabled={Boolean(activeExpedition) || isLevelLocked}
                  onClick={() => onStart(exp)}
                  className={cn(
                    'px-3.5 py-1.5 rounded-xl text-[10px] font-black uppercase tracking-wider transition-all flex items-center gap-1',
                    activeExpedition || isLevelLocked
                      ? 'bg-slate-200 dark:bg-slate-800 text-slate-400 cursor-not-allowed'
                      : 'bg-emerald-600 hover:bg-emerald-500 text-white shadow-sm active:scale-95 cursor-pointer'
                  )}
                >
                  {isLevelLocked ? <Lock size={11} /> : <Compass size={11} />}
                  {isLevelLocked
                    ? `Poz. ${exp.minLevel}`
                    : isThisActive
                      ? t('pet_world.expedition_active_btn', { defaultValue: 'W trakcie' })
                      : t('pet_world.expedition_send_btn', { defaultValue: 'Wyślij' })}
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

interface AlbumViewProps {
  unlockedStickers: string[];
  petLevel: number;
  unlockedAchievementsCount: number;
}

const RARITY_STYLES: Record<StickerRarity, { cls: string; defaultLabel: string }> = {
  common: { defaultLabel: 'Zwykła', cls: 'bg-slate-200/80 text-slate-600 dark:bg-slate-700 dark:text-slate-300' },
  rare: { defaultLabel: 'Rzadka', cls: 'bg-sky-500/15 text-sky-600 dark:text-sky-400' },
  legendary: { defaultLabel: 'Legendarna', cls: 'bg-amber-500/15 text-amber-600 dark:text-amber-400' },
};

export function GlikoAlbumView({
  unlockedStickers,
  petLevel,
  unlockedAchievementsCount,
  petName = 'Gliko',
}: AlbumViewProps & { petName?: string }) {
  const { t } = useTranslation();
  const unlockedCount = ALBUM_STICKERS.filter((s) => unlockedStickers.includes(s.id)).length;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between p-3.5 rounded-2xl bg-accent-500/10 border border-accent-500/20">
        <div className="flex items-center gap-2.5">
          <BookOpen size={18} className="text-accent-500" />
          <div>
            <p className="text-xs font-black dark:text-white">
              {t('pet_world.album_collection_header', { defaultValue: 'Kolekcja naklejek' })}
            </p>
            <p className="text-[10px] text-slate-500 dark:text-slate-400">
              {t('pet_world.album_stats', {
                trophies: unlockedAchievementsCount,
                name: petName,
                level: petLevel,
                defaultValue: `Puchary na półce: ${unlockedAchievementsCount} • Poziom ${petName}: ${petLevel}`,
              })}
            </p>
          </div>
        </div>
        <span className="text-xs font-black text-accent-600 dark:text-accent-400 bg-white/80 dark:bg-slate-900/60 px-2.5 py-1 rounded-full">
          {unlockedCount} / {ALBUM_STICKERS.length}
        </span>
      </div>

      <div className="grid grid-cols-2 gap-2.5">
        {ALBUM_STICKERS.map((sticker) => {
          const isUnlocked = unlockedStickers.includes(sticker.id);
          const rarity = RARITY_STYLES[sticker.rarity];
          return (
            <div
              key={sticker.id}
              className={cn(
                'p-3 rounded-2xl border flex flex-col items-center text-center gap-1.5 transition-all',
                isUnlocked
                  ? 'bg-white/90 dark:bg-slate-800/70 border-slate-200/60 dark:border-white/[0.08] shadow-sm'
                  : 'bg-slate-100/60 dark:bg-slate-900/40 border-slate-200/40 dark:border-white/[0.04] opacity-65'
              )}
            >
              <div className="w-11 h-11 rounded-2xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-2xl">
                {isUnlocked ? sticker.icon : <Lock size={16} className="text-slate-400" />}
              </div>
              <span className={cn('text-[8px] font-black uppercase px-2 py-0.5 rounded-full', rarity.cls)}>
                {t(`pet_world.rarity_${sticker.rarity}`, { defaultValue: rarity.defaultLabel })}
              </span>
              <h5 className="text-[11px] font-black dark:text-white leading-tight">
                {isUnlocked ? t(`pet_world.sticker_${sticker.id}_name`, { defaultValue: sticker.name }) : '???'}
              </h5>
              <p className="text-[9px] text-slate-500 dark:text-slate-400 leading-tight">
                {t(`pet_world.sticker_${sticker.id}_hint`, { defaultValue: sticker.hint })}
              </p>
            </div>
          );
        })}
      </div>

      <div className="p-3 rounded-2xl bg-slate-100/80 dark:bg-slate-800/50 flex items-center gap-2.5 text-[10px] text-slate-600 dark:text-slate-300 font-medium">
        <Award size={15} className="text-amber-500 shrink-0" />
        <span>
          {t('pet_world.album_trophies_hint', {
            defaultValue: 'Wszystkie zdobyte osiągnięcia pojawiają się automatycznie jako złote puchary na półce w bazie Gliko!',
          })}
        </span>
      </div>
    </div>
  );
}
