import React, { useMemo, useState } from 'react';
import { motion } from 'motion/react';
import { Flower2, Sun, Check, Sprout } from 'lucide-react';
import { useLogsStore } from '../stores/useLogsStore';
import { cn, getTimestampMs } from '../lib/utils';
import { Haptics } from '../lib/haptics';
import { useTranslation } from 'react-i18next';
import i18n from '../i18n';

interface GlikoGardenProps {
  onHarvest?: (amount: number, plantName: string, icon: string) => void;
}

export default function GlikoGarden({ onHarvest }: GlikoGardenProps) {
  const logs = useLogsStore((state) => state.logs);
  const { t } = useTranslation();

  const todayKey = new Date().toISOString().split('T')[0];
  const [harvestedIds, setHarvestedIds] = useState<number[]>(() => {
    try {
      const saved = localStorage.getItem(`gliko_garden_harvest_${todayKey}`);
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  const tir = useMemo(() => {
    const today = new Date().setHours(0, 0, 0, 0);
    const todayLogs = logs.filter((l) => getTimestampMs(l.timestamp) >= today && l.type === 'glucose');
    if (todayLogs.length === 0) return 0;
    const inRange = todayLogs.filter((l) => l.value >= 70 && l.value <= 180).length;
    return (inRange / todayLogs.length) * 100;
  }, [logs]);

  const plants = [
    {
      id: 1,
      name: t('auto.garden_p1_name', { defaultValue: 'Leśne Jagody' }),
      desc: t('auto.garden_p1_desc', { defaultValue: 'Niski IG i błonnik — łagodne wchłanianie' }),
      threshold: 50,
      icon: '🫐',
      yield: 1,
    },
    {
      id: 2,
      name: t('auto.garden_p2_name', { defaultValue: 'Chrupiące Orzechy' }),
      desc: t('auto.garden_p2_desc', { defaultValue: 'Zdrowe tłuszcze i białko spowalniają skoki' }),
      threshold: 75,
      icon: '🌰',
      yield: 1,
    },
    {
      id: 3,
      name: t('auto.garden_p3_name', { defaultValue: 'Awokado Mocy' }),
      desc: t('auto.garden_p3_desc', { defaultValue: 'Błonnik + zdrowe tłuszcze = stabilna krzywa' }),
      threshold: 90,
      icon: '🥑',
      yield: 2,
    },
    {
      id: 4,
      name: t('auto.garden_p4_name', { defaultValue: 'Zielone Warzywa' }),
      desc: t('auto.garden_p4_desc', { defaultValue: 'Mnóstwo błonnika, prawie zero WW' }),
      threshold: 100,
      icon: '🥦',
      yield: 2,
    },
  ];

  const handleHarvest = (plant: (typeof plants)[number]) => {
    if (harvestedIds.includes(plant.id) || tir < plant.threshold) return;
    Haptics.success();
    const next = [...harvestedIds, plant.id];
    setHarvestedIds(next);
    try {
      localStorage.setItem(`gliko_garden_harvest_${todayKey}`, JSON.stringify(next));
    } catch {
      // ignore storage errors
    }
    if (onHarvest) {
      onHarvest(plant.yield, plant.name, plant.icon);
    }
  };

  return (
    <div className="p-4">
      <div className="flex items-center justify-between mb-5">
        <div>
          <h4 className="font-black text-sm dark:text-white flex items-center gap-2">
            <Flower2 size={16} className="text-emerald-500" />
            {t('auto.ogród_tir', { defaultValue: i18n.t('auto.ogrod_tir', { defaultValue: 'Ogród TIR' }) })}
          </h4>
          <p className="text-[10px] text-slate-500 font-bold uppercase tracking-wider">
            {t('auto.garden_subtitle', { defaultValue: 'Zbieraj plony na darmowe przekąski dla Gliko' })}
          </p>
        </div>
        <div className="bg-emerald-500/10 px-3 py-1 rounded-full border border-emerald-500/20">
          <span className="text-xs font-black text-emerald-600 dark:text-emerald-400">
            {tir.toFixed(0)}{t('auto.tir', { defaultValue: '% TIR' })}
          </span>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3">
        {plants.map((plant) => {
          const isGrown = tir >= plant.threshold;
          const isHarvested = harvestedIds.includes(plant.id);
          const progress = Math.min(100, (tir / plant.threshold) * 100);

          return (
            <div
              key={plant.id}
              className={cn(
                'p-3.5 rounded-2xl border-2 transition-all flex flex-col justify-between',
                isGrown
                  ? 'bg-emerald-500/10 border-emerald-600/35'
                  : 'bg-[#f7efe0] dark:bg-slate-800/50 border-amber-800/20 dark:border-white/[0.06] opacity-85'
              )}
            >
              <div>
                <div className="text-3xl mb-2 flex justify-center h-10 items-center">
                  {isGrown ? (
                    <motion.span initial={{ scale: 0.5 }} animate={{ scale: 1 }} transition={{ type: 'spring' }}>
                      {plant.icon}
                    </motion.span>
                  ) : (
                    <Sprout className="text-emerald-500/50" size={22} />
                  )}
                </div>
                <h5 className="text-[11px] font-black text-center dark:text-white leading-tight mb-1">
                  {plant.name}
                </h5>
                <p className="text-[9px] text-slate-500 dark:text-slate-400 text-center leading-tight mb-2">
                  {plant.desc}
                </p>
              </div>

              {isGrown ? (
                <button
                  type="button"
                  disabled={isHarvested}
                  onClick={() => handleHarvest(plant)}
                  className={cn(
                    'w-full py-2 rounded-xl text-[10px] font-black uppercase tracking-wider flex items-center justify-center gap-1 transition-all',
                    isHarvested
                      ? 'bg-slate-200/70 dark:bg-slate-800 text-slate-500 cursor-default'
                      : 'bg-emerald-600 hover:bg-emerald-500 text-white shadow-sm active:scale-95 cursor-pointer'
                  )}
                >
                  {isHarvested ? (
                    <>
                      <Check size={12} /> Zebrano
                    </>
                  ) : (
                    <>Zbierz (+{plant.yield})</>
                  )}
                </button>
              ) : (
                <div className="space-y-1">
                  <div className="h-1.5 bg-slate-200 dark:bg-slate-700 rounded-full overflow-hidden">
                    <motion.div
                      initial={{ width: 0 }}
                      animate={{ width: `${progress}%` }}
                      className="h-full bg-amber-400"
                    />
                  </div>
                  <p className="text-[9px] font-bold text-slate-400 text-center uppercase tracking-tight">
                    {t('auto.cel', { defaultValue: 'Cel:' })} {plant.threshold}{t('auto.tir', { defaultValue: '% TIR' })}
                  </p>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {tir < 70 && (
        <div className="mt-4 p-3 rounded-2xl bg-amber-500/10 border border-amber-500/20 flex items-start gap-2.5">
          <Sun className="text-amber-500 shrink-0 mt-0.5" size={15} />
          <p className="text-[10px] text-slate-600 dark:text-slate-300 font-medium leading-relaxed">
            {t('auto.podlewaj_swój_ogród_dobrą_glikemią_', {
              defaultValue: 'Zbieraj plony, gdy rośliny rozkwitną przy dobrym TIR (70–180 mg/dL), aby karmić Gliko za darmo!',
            })}
          </p>
        </div>
      )}
    </div>
  );
}
