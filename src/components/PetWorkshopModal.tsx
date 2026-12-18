import React, { useState } from 'react';
import { Palette, Compass, Coins, Check, Lock, Trophy, Trees, Crown } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import {
  PET_EVOLUTIONS,
  PET_COLORS,
  PET_AURAS,
  PET_WINGS,
  PET_TAILS,
  EXPEDITIONS,
  PET_GEAR_ACCESSORIES,
  EXPEDITION_GEAR,
  getPetEvolution,
  PetColorDef,
  PetAuraDef,
  PetWingDef,
  PetTailDef,
  PetGearAccessoryDef,
  ExpeditionGearDef,
  PetEvolutionStage,
} from '../data/petWorldData';
import { BACKGROUNDS, PetBackground } from '../data/petDatabase';
import GlikoPetAvatar from './GlikoPetAvatar';
import { cn } from '../lib/utils';

interface PetWorkshopModalProps {
  petName: string;
  level: number;
  coins: number;
  colorId: string;
  unlockedColors: string[];
  auraId: string;
  unlockedAuras: string[];
  wingId: string;
  unlockedWings: string[];
  tailId: string;
  unlockedTails: string[];
  accessoryId: string;
  unlockedAccessories: string[];
  backgroundId: string;
  unlockedBackgrounds: string[];
  unlockedGear: string[];
  discoveredGear: string[];
  equippedGearId: string;
  preferredStage?: PetEvolutionStage | null;
  unlockedAchievements: string[];
  onSelectColor: (color: PetColorDef) => void;
  onSelectAura: (aura: PetAuraDef) => void;
  onSelectWing: (wing: PetWingDef) => void;
  onSelectTail: (tail: PetTailDef) => void;
  onSelectAccessory: (acc: PetGearAccessoryDef) => void;
  onBuyGear: (gear: ExpeditionGearDef) => void;
  onEquipGear: (gearId: string) => void;
  onSelectStage: (stage: PetEvolutionStage | null) => void;
  onSelectBackground: (bg: PetBackground) => void;
}

export default function PetWorkshopModal({
  petName,
  level,
  coins,
  colorId,
  unlockedColors,
  auraId,
  unlockedAuras,
  wingId,
  unlockedWings,
  tailId,
  unlockedTails,
  accessoryId,
  unlockedAccessories,
  backgroundId,
  unlockedBackgrounds,
  unlockedGear,
  discoveredGear,
  equippedGearId,
  preferredStage = null,
  unlockedAchievements,
  onSelectColor,
  onSelectAura,
  onSelectWing,
  onSelectTail,
  onSelectAccessory,
  onBuyGear,
  onEquipGear,
  onSelectStage,
  onSelectBackground,
}: PetWorkshopModalProps) {
  const { t, i18n } = useTranslation();
  const isEn = i18n.language?.startsWith('en');
  const [tab, setTab] = useState<'look' | 'accessories' | 'garden'>('look');

  const currentEvo = getPetEvolution(level);

  return (
    <div className="space-y-4">
      {/* Podgląd towarzysza w ciepłej drewniano-pergaminowej ramce */}
      <div className="flex items-center gap-4 p-3.5 rounded-2xl bg-[#f7efe0] dark:bg-slate-800/70 border-2 border-amber-800/20 dark:border-amber-500/20 shadow-sm">
        <div className="w-16 h-16 rounded-2xl bg-[#fffaf0] dark:bg-slate-900/80 border border-amber-800/15 flex items-center justify-center shrink-0 shadow-inner">
          <GlikoPetAvatar
            mood="happy"
            level={level}
            colorId={colorId}
            auraId={auraId}
            wingId={wingId}
            tailId={tailId}
            accessoryId={accessoryId}
            preferredStage={preferredStage}
            size={60}
          />
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-1.5">
            <span className="text-sm font-black text-amber-950 dark:text-white truncate">{petName}</span>
            <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-800 dark:text-amber-300">
              {currentEvo.icon} {isEn ? currentEvo.nameEn : currentEvo.name}
            </span>
          </div>
          <p className="text-[11px] text-amber-900/70 dark:text-slate-400 mt-0.5">
            {isEn ? currentEvo.descriptionEn : currentEvo.description}
          </p>
        </div>
        <span className="text-xs font-black text-amber-700 dark:text-amber-400 flex items-center gap-1 bg-amber-400/25 border border-amber-500/30 px-2.5 py-1 rounded-full shrink-0">
          <Coins size={12} /> {coins}
        </span>
      </div>

      {/* 3 Zakładki Warsztatu w stylu drewniano-pergaminowym */}
      <div className="grid grid-cols-3 gap-1 bg-[#efe4ce] dark:bg-slate-800/70 p-1 rounded-xl border border-amber-800/15 dark:border-white/10">
        <button
          type="button"
          onClick={() => setTab('look')}
          className={cn(
            'py-2 px-1 rounded-lg text-[9px] font-black uppercase tracking-wider flex items-center justify-center gap-1 cursor-pointer transition-all',
            tab === 'look' ? 'bg-white dark:bg-slate-700 text-amber-800 dark:text-amber-300 shadow-sm' : 'text-amber-900/60 dark:text-slate-400'
          )}
        >
          <Palette size={11} /> {t('pet_v2.tab_look_short', { defaultValue: 'Ewolucja & Kolor' })}
        </button>
        <button
          type="button"
          onClick={() => setTab('accessories')}
          className={cn(
            'py-2 px-1 rounded-lg text-[9px] font-black uppercase tracking-wider flex items-center justify-center gap-1 cursor-pointer transition-all',
            tab === 'accessories' ? 'bg-white dark:bg-slate-700 text-amber-800 dark:text-amber-300 shadow-sm' : 'text-amber-900/60 dark:text-slate-400'
          )}
        >
          <Crown size={11} /> {t('pet_v2.tab_accessories', { defaultValue: 'Sprzęt & Sklep' })}
        </button>
        <button
          type="button"
          onClick={() => setTab('garden')}
          className={cn(
            'py-2 px-1 rounded-lg text-[9px] font-black uppercase tracking-wider flex items-center justify-center gap-1 cursor-pointer transition-all',
            tab === 'garden' ? 'bg-white dark:bg-slate-700 text-amber-800 dark:text-amber-300 shadow-sm' : 'text-amber-900/60 dark:text-slate-400'
          )}
        >
          <Trees size={11} /> {t('pet_v2.tab_garden_short', { defaultValue: 'Ogród & Tła' })}
        </button>
      </div>

      {/* 1. Ewolucje, Kolory i Aury */}
      {tab === 'look' && (
        <div className="space-y-4 max-h-[48vh] overflow-y-auto pr-1 custom-scrollbar">
          <div>
            <p className="text-[10px] font-black uppercase tracking-wider text-slate-400 mb-2">
              {t('pet_v2.evolutions_path', { defaultValue: 'Etapy ewolucji (za quizy i opiekę)' })}
            </p>
            <div className="grid grid-cols-2 gap-2">
              {PET_EVOLUTIONS.map((evo) => {
                const reached = level >= evo.minLevel;
                const activeDisplayStage = preferredStage || currentEvo.stage;
                const isSelected = activeDisplayStage === evo.stage;
                return (
                  <button
                    key={evo.stage}
                    type="button"
                    disabled={!reached}
                    onClick={() => onSelectStage(evo.stage === currentEvo.stage ? null : evo.stage)}
                    className={cn(
                      'p-2.5 rounded-2xl border-2 text-left transition-all',
                      isSelected
                        ? 'border-emerald-600/60 bg-emerald-500/10 cursor-pointer'
                        : reached
                          ? 'border-amber-800/20 dark:border-white/[0.08] bg-[#f7efe0] dark:bg-slate-800/60 hover:border-amber-700/40 cursor-pointer'
                          : 'border-slate-200/60 dark:border-white/[0.06] bg-slate-100/60 dark:bg-slate-800/40 opacity-60 cursor-not-allowed'
                    )}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-lg">{evo.icon}</span>
                      <span className="text-[9px] font-black px-2 py-0.5 rounded-full bg-white/80 dark:bg-slate-900/60 text-slate-600 dark:text-slate-300">
                        Poz. {evo.minLevel}+
                      </span>
                    </div>
                    <p className="text-xs font-black dark:text-white mt-1">{isEn ? evo.nameEn : evo.name}</p>
                    <p className="text-[9px] text-slate-500 dark:text-slate-400 leading-tight mt-0.5">
                      {isEn ? evo.descriptionEn : evo.description}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <p className="text-[10px] font-black uppercase tracking-wider text-slate-400 mb-2">
              {t('pet_v2.colors_title', { defaultValue: 'Kolor przyjaciela' })}
            </p>
            <div className="grid grid-cols-3 gap-2">
              {PET_COLORS.map((c) => {
                const isUnlocked = unlockedColors.includes(c.id);
                const isActive = colorId === c.id;
                const expSource = EXPEDITIONS.find((e) => e.unlockColorId === c.id);
                const canAfford = coins >= c.price;
                return (
                  <button
                    key={c.id}
                    type="button"
                    disabled={!isUnlocked && (Boolean(expSource) || !canAfford)}
                    onClick={() => onSelectColor(c)}
                    className={cn(
                      'p-2.5 rounded-2xl border-2 flex flex-col items-center gap-1.5 transition-all',
                      isActive
                        ? 'border-emerald-600/60 bg-emerald-500/10 cursor-pointer'
                        : 'border-amber-800/20 dark:border-white/[0.08] bg-[#f7efe0] dark:bg-slate-800/60',
                      !isUnlocked && (expSource || !canAfford) ? 'opacity-65 cursor-not-allowed' : 'cursor-pointer'
                    )}
                  >
                    <span
                      className="w-7 h-7 rounded-full border-2 border-white shadow-sm"
                      style={{ background: `linear-gradient(135deg, ${c.from}, ${c.to})` }}
                    />
                    <span className="text-[10px] font-black text-amber-950 dark:text-white">{isEn ? c.nameEn : c.name}</span>
                    {isActive ? (
                      <span className="text-[8px] font-black text-emerald-600 dark:text-emerald-400 uppercase flex items-center gap-0.5">
                        <Check size={9} /> {t('pet_v2.active', { defaultValue: 'Aktywny' })}
                      </span>
                    ) : isUnlocked ? (
                      <span className="text-[8px] font-bold text-amber-900/60 dark:text-slate-400 uppercase">{t('pet_v2.select', { defaultValue: 'Wybierz' })}</span>
                    ) : expSource ? (
                      <span className="text-[8px] font-black text-sky-600 dark:text-sky-400 flex items-center gap-0.5 uppercase">
                        <Compass size={9} /> {t('pet_world.expedition_badge', { defaultValue: 'Wyprawa' })}
                      </span>
                    ) : (
                      <span className="text-[9px] font-black text-amber-600 flex items-center gap-0.5">
                        <Coins size={9} /> {c.price}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <p className="text-[10px] font-black uppercase tracking-wider text-slate-400 mb-2">
              {t('pet_v2.auras_title', { defaultValue: 'Aura energii' })}
            </p>
            <div className="space-y-2">
              {PET_AURAS.map((a) => {
                const isUnlocked = unlockedAuras.includes(a.id);
                const isActive = auraId === a.id;
                const expSource = EXPEDITIONS.find((e) => e.unlockAuraId === a.id);
                const levelLocked = a.minLevel ? level < a.minLevel : false;
                const canAfford = coins >= a.price;
                return (
                  <div
                    key={a.id}
                    className={cn(
                      'flex items-center justify-between p-2.5 rounded-2xl border',
                      isActive ? 'border-accent-500 bg-accent-500/10' : 'border-slate-200/60 dark:border-white/[0.06] bg-slate-100/70 dark:bg-slate-800/50'
                    )}
                  >
                    <div className="flex items-center gap-2.5">
                      <span className="w-9 h-9 rounded-xl bg-white dark:bg-slate-800 flex items-center justify-center text-lg shadow-sm">
                        {a.icon}
                      </span>
                      <div>
                        <p className="text-xs font-black dark:text-white">{isEn ? a.nameEn : a.name}</p>
                        {!isUnlocked && (
                          expSource ? (
                            <span className="text-[9px] font-bold text-sky-500 flex items-center gap-1">
                              <Compass size={10} /> {t('pet_world.expedition_label', { title: t(`pet_world.exp_${expSource.id}_title`, { defaultValue: expSource.title }), defaultValue: `Wyprawa: ${expSource.title}` })}
                            </span>
                          ) : (
                            <span className="text-[10px] font-bold text-amber-500 flex items-center gap-1">
                              {levelLocked ? <><Lock size={10} /> Poz. {a.minLevel}+</> : <><Coins size={10} /> {a.price}</>}
                            </span>
                          )
                        )}
                      </div>
                    </div>
                    {isActive ? (
                      <span className="text-[9px] font-black px-3 py-1 rounded-full bg-accent-500 text-white uppercase">
                        {t('pet_v2.equipped', { defaultValue: 'Włączona' })}
                      </span>
                    ) : isUnlocked ? (
                      <button
                        type="button"
                        onClick={() => onSelectAura(a)}
                        className="text-[9px] font-black px-3 py-1 rounded-full bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 uppercase cursor-pointer"
                      >
                        {t('pet_v2.equip', { defaultValue: 'Włącz' })}
                      </button>
                    ) : expSource ? (
                      <button disabled className="text-[9px] font-black px-3 py-1 rounded-full bg-sky-500/10 text-sky-500 cursor-not-allowed uppercase">
                        {t('pet_world.expedition_badge', { defaultValue: 'Wyprawa' })}
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={levelLocked || !canAfford}
                        onClick={() => onSelectAura(a)}
                        className={cn(
                          'text-[9px] font-black px-3 py-1 rounded-full uppercase',
                          !levelLocked && canAfford
                            ? 'bg-amber-400 text-amber-950 cursor-pointer'
                            : 'bg-slate-200 text-slate-400 dark:bg-slate-800 cursor-not-allowed'
                        )}
                      >
                        {t('pet_v2.buy', { defaultValue: 'Odblokuj' })}
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* 3. Sprzęt towarzysza i Sklep 2x2 (spójny z grafiką Wyprawy Odkrywcy) */}
      {tab === 'accessories' && (
        <div className="space-y-4 max-h-[48vh] overflow-y-auto pr-1 custom-scrollbar">
          <div>
            <p className="text-[10px] font-black uppercase tracking-wider text-amber-900/70 dark:text-slate-400 mb-2">
              {t('pet_v2.gear_look_title', { defaultValue: 'Sprzęt i akcesoria na modelu' })}
            </p>
            <div className="grid grid-cols-2 gap-2.5">
              {PET_GEAR_ACCESSORIES.map((acc) => {
                const isUnlocked = acc.id === 'none' || unlockedAccessories.includes(acc.id);
                const isEquipped = accessoryId === acc.id;
                const canAfford = coins >= acc.price;
                return (
                  <div
                    key={acc.id}
                    className={cn(
                      'p-3 rounded-2xl border-2 flex flex-col justify-between gap-2 text-center transition-all',
                      isEquipped
                        ? 'border-emerald-600/60 bg-emerald-500/10 dark:bg-emerald-500/15'
                        : 'border-amber-800/20 dark:border-white/[0.08] bg-[#f7efe0] dark:bg-slate-800/60'
                    )}
                  >
                    <div className="flex flex-col items-center gap-1">
                      <div className="w-11 h-11 flex items-center justify-center bg-[#fffaf0] dark:bg-slate-900/70 border border-amber-800/15 rounded-xl shadow-sm text-2xl">
                        {acc.icon}
                      </div>
                      <p className="text-[11px] font-black text-amber-950 dark:text-white leading-tight mt-0.5">
                        {isEn ? acc.nameEn : acc.name}
                      </p>
                      <p className="text-[9px] text-amber-900/70 dark:text-slate-400 leading-tight">
                        {isEn ? acc.descriptionEn : acc.description}
                      </p>
                    </div>

                    {isEquipped ? (
                      <span className="text-[9px] font-black text-white bg-emerald-600 py-1.5 rounded-xl uppercase">
                        {t('pet_v2.equipped_acc', { defaultValue: 'NOSISZ' })}
                      </span>
                    ) : isUnlocked ? (
                      <button
                        type="button"
                        onClick={() => onSelectAccessory(acc)}
                        className="w-full py-1.5 rounded-xl text-[9px] font-black text-white bg-amber-800 hover:bg-amber-700 dark:bg-slate-100 dark:text-slate-900 uppercase cursor-pointer"
                      >
                        {t('pet_v2.wear', { defaultValue: 'ZAŁÓŻ' })}
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={!canAfford}
                        onClick={() => onSelectAccessory(acc)}
                        className={cn(
                          'w-full py-1.5 rounded-xl text-[9px] font-black flex items-center justify-center gap-1 uppercase',
                          canAfford ? 'bg-amber-400 hover:bg-amber-300 text-amber-950 cursor-pointer shadow-sm' : 'bg-slate-200 text-slate-400 dark:bg-slate-800 cursor-not-allowed'
                        )}
                      >
                        <Coins size={10} /> {acc.price} • {t('pet_v2.buy_btn', { defaultValue: 'KUP' })}
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          <div>
            <p className="text-[10px] font-black uppercase tracking-wider text-amber-900/70 dark:text-slate-400 mb-2">
              {t('pet_v2.expedition_gear_title', { defaultValue: 'Wyposażenie wypraw i Tarcza Spokoju' })}
            </p>
            <div className="grid grid-cols-2 gap-2.5">
              {EXPEDITION_GEAR.map((g) => {
                const isOwned = unlockedGear.includes(g.id);
                const isEquipped = equippedGearId === g.id;
                const isDiscovered = !g.requiresExpeditionId || discoveredGear.includes(g.id) || isOwned;
                const reqExp = g.requiresExpeditionId ? EXPEDITIONS.find((e) => e.id === g.requiresExpeditionId) : null;
                const canAfford = coins >= g.price;
                return (
                  <div
                    key={g.id}
                    className={cn(
                      'p-3 rounded-2xl border-2 flex flex-col justify-between gap-2 text-center transition-all',
                      isEquipped
                        ? 'border-emerald-600/60 bg-emerald-500/10'
                        : 'border-amber-800/20 dark:border-white/[0.08] bg-[#f7efe0] dark:bg-slate-800/60'
                    )}
                  >
                    <div className="flex flex-col items-center gap-1">
                      <div className="w-11 h-11 flex items-center justify-center bg-[#fffaf0] dark:bg-slate-900/70 border border-amber-800/15 rounded-xl shadow-sm text-2xl">
                        {g.icon}
                      </div>
                      <p className="text-[11px] font-black text-amber-950 dark:text-white leading-tight mt-0.5">
                        {isEn ? g.nameEn : g.name}
                      </p>
                      <p className="text-[9px] text-emerald-700 dark:text-emerald-400 font-bold leading-tight">
                        {isEn ? g.effectEn : g.effect}
                      </p>
                    </div>
                    {isEquipped ? (
                      <button
                        type="button"
                        onClick={() => onEquipGear('none')}
                        className="w-full py-1.5 rounded-xl text-[9px] font-black text-white bg-emerald-600 uppercase cursor-pointer"
                      >
                        {t('pet_v2.equipped_gear_btn', { defaultValue: 'WYPOSAŻONY' })}
                      </button>
                    ) : isOwned ? (
                      <button
                        type="button"
                        onClick={() => onEquipGear(g.id)}
                        className="w-full py-1.5 rounded-xl text-[9px] font-black text-white bg-amber-800 hover:bg-amber-700 dark:bg-slate-100 dark:text-slate-900 uppercase cursor-pointer"
                      >
                        {t('pet_v2.equip_gear_btn', { defaultValue: 'WYPOSAŻ' })}
                      </button>
                    ) : !isDiscovered && reqExp ? (
                      <button
                        disabled
                        className="w-full py-1.5 rounded-xl text-[8px] font-black bg-sky-500/10 text-sky-600 dark:text-sky-400 cursor-not-allowed uppercase flex items-center justify-center gap-1"
                      >
                        <Compass size={10} /> {t(`pet_world.exp_${reqExp.id}_title`, { defaultValue: reqExp.title })}
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={!canAfford}
                        onClick={() => onBuyGear(g)}
                        className={cn(
                          'w-full py-1.5 rounded-xl text-[9px] font-black flex items-center justify-center gap-1 uppercase',
                          canAfford ? 'bg-amber-400 hover:bg-amber-300 text-amber-950 cursor-pointer shadow-sm' : 'bg-slate-200 text-slate-400 dark:bg-slate-800 cursor-not-allowed'
                        )}
                      >
                        <Coins size={10} /> {g.price} • {t('pet_v2.buy_btn', { defaultValue: 'KUP' })}
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Slot Wyposażony sprzęt (jak na grafice Wyprawy Odkrywcy) */}
          <div className="p-3 rounded-2xl bg-[#efe4ce] dark:bg-slate-800/80 border-2 border-amber-800/20 dark:border-white/10 flex items-center justify-between">
            <span className="text-[10px] font-black uppercase tracking-wider text-amber-950 dark:text-slate-300">
              {t('pet_v2.equipped_slot_label', { defaultValue: 'Wyposażony sprzęt' })}
            </span>
            <div className="flex items-center gap-1.5">
              {accessoryId !== 'none' && (
                <span className="w-8 h-8 rounded-xl bg-[#fffaf0] dark:bg-slate-900 border border-amber-800/20 flex items-center justify-center text-base shadow-sm">
                  {PET_GEAR_ACCESSORIES.find((a) => a.id === accessoryId)?.icon || '🐾'}
                </span>
              )}
              {EXPEDITION_GEAR.filter((g) => unlockedGear.includes(g.id)).map((g) => (
                <span
                  key={g.id}
                  title={isEn ? g.nameEn : g.name}
                  className="w-8 h-8 rounded-xl bg-[#fffaf0] dark:bg-slate-900 border border-emerald-600/30 flex items-center justify-center text-base shadow-sm"
                >
                  {g.icon}
                </span>
              ))}
              {accessoryId === 'none' && unlockedGear.length === 0 && (
                <span className="text-[10px] font-bold text-amber-900/50 dark:text-slate-500">
                  {t('pet_v2.equipped_slot_empty', { defaultValue: 'Brak' })}
                </span>
              )}
            </div>
          </div>
        </div>
      )}

      {/* 4. Scenerie i Tła */}
      {tab === 'garden' && (
        <div className="space-y-4 max-h-[48vh] overflow-y-auto pr-1 custom-scrollbar">
          <div>
            <p className="text-[10px] font-black uppercase tracking-wider text-slate-400 mb-2">
              {t('pet_v2.backgrounds_title', { defaultValue: 'Pora i otoczenie bazy' })}
            </p>
            <div className="space-y-2">
              {BACKGROUNDS.map((bg) => {
                const isUnlocked = unlockedBackgrounds.includes(bg.id);
                const isEquipped = backgroundId === bg.id;
                const canAfford = coins >= bg.price;
                const isReward = Boolean(bg.rewardTir);
                const expeditionSource = EXPEDITIONS.find((e) => e.unlockBackgroundId === bg.id);
                return (
                  <div
                    key={bg.id}
                    className={cn(
                      'flex items-center justify-between p-2.5 rounded-2xl border',
                      isEquipped ? 'border-accent-500 bg-accent-500/10' : 'border-slate-200/60 dark:border-white/[0.06] bg-slate-100/70 dark:bg-slate-800/50'
                    )}
                  >
                    <div className="flex items-center gap-2.5">
                      <div className={cn('w-10 h-10 flex items-center justify-center bg-gradient-to-br rounded-xl shadow-sm text-xl', bg.gradient)}>
                        {bg.icon}
                      </div>
                      <div>
                        <p className="text-xs font-black dark:text-white">{isEn && bg.nameEn ? bg.nameEn : bg.name}</p>
                        {!isUnlocked && (
                          expeditionSource ? (
                            <span className="text-[9px] font-bold text-sky-500 flex items-center gap-1">
                              <Compass size={10} /> {t('pet_world.expedition_label', { title: t(`pet_world.exp_${expeditionSource.id}_title`, { defaultValue: expeditionSource.title }), defaultValue: `Wyprawa: ${expeditionSource.title}` })}
                            </span>
                          ) : isReward ? (
                            <span className="text-[9px] font-bold text-accent-500 flex items-center gap-1">
                              <Trophy size={10} /> TIR {bg.rewardTir}%
                            </span>
                          ) : (
                            <span className="text-[10px] font-semibold text-amber-500 flex items-center gap-1">
                              <Coins size={10} /> {bg.price}
                            </span>
                          )
                        )}
                      </div>
                    </div>
                    {isEquipped ? (
                      <span className="text-[9px] font-black text-white bg-accent-500 px-2.5 py-1 rounded-full">
                        {t('pet_v2.bg_active', { defaultValue: 'USTAWIONE' })}
                      </span>
                    ) : isUnlocked ? (
                      <button
                        type="button"
                        onClick={() => onSelectBackground(bg)}
                        className="text-[9px] font-black text-white bg-slate-900 dark:bg-slate-100 dark:text-slate-900 px-3 py-1 rounded-full cursor-pointer"
                      >
                        {t('pet_v2.bg_set', { defaultValue: 'USTAW' })}
                      </button>
                    ) : expeditionSource ? (
                      <button disabled className="text-[9px] font-black px-3 py-1 rounded-full bg-sky-500/10 text-sky-500 cursor-not-allowed uppercase">
                        {t('pet_world.expedition_badge', { defaultValue: 'Wyprawa' })}
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={!canAfford || isReward}
                        onClick={() => onSelectBackground(bg)}
                        className={cn(
                          'text-[9px] font-black px-3 py-1 rounded-full',
                          isReward
                            ? 'bg-accent-500/10 text-accent-500 cursor-not-allowed'
                            : canAfford
                              ? 'bg-amber-400 text-amber-950 cursor-pointer'
                              : 'bg-slate-200 text-slate-400 dark:bg-slate-800 cursor-not-allowed'
                        )}
                      >
                        {isReward ? 'CEL' : t('pet_v2.buy_btn', { defaultValue: 'KUP' })}
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
