import React from 'react';
import { motion } from 'motion/react';
import { getPetEvolution, PetEvolutionStage } from '../data/petWorldData';

export type GlikoPetMood =
  | 'idle'
  | 'happy'
  | 'hungry'
  | 'low_glucose'
  | 'high_glucose'
  | 'sleeping';

interface GlikoPetAvatarProps {
  mood?: GlikoPetMood;
  level?: number;
  accessoryId?: string;
  colorId?: string;
  auraId?: string;
  wingId?: string;
  tailId?: string;
  preferredStage?: PetEvolutionStage | null;
  size?: number;
  className?: string;
}

const COLOR_FILTERS: Record<string, string> = {
  accent: 'none',
  mint: 'hue-rotate(110deg) saturate(0.95)',
  sky: 'hue-rotate(185deg) saturate(1.05)',
  sunny: 'hue-rotate(25deg) brightness(1.06)',
  berry: 'hue-rotate(-35deg) saturate(1.15)',
  galaxy: 'hue-rotate(235deg) saturate(1.1)',
};

type PoseKey = 'sprout' | 'explorer' | 'master' | 'happy' | 'sleep';

// Precyzyjnie dopasowane punkty na każdej pozie wygenerowanej rudej pandy (viewBox 120x120)
const POSE_ANCHORS: Record<
  Exclude<PoseKey, 'sleep'>,
  {
    cgm: { x: number; y: number; rot: number };
    pump: { x: number; y: number; rot: number };
    pack: { x: number; y: number; rot: number };
  }
> = {
  sprout: {
    cgm: { x: 32, y: 74, rot: -12 },
    pump: { x: 75, y: 78, rot: 8 },
    pack: { x: 76, y: 62, rot: 6 },
  },
  explorer: {
    cgm: { x: 84, y: 49, rot: -18 },
    pump: { x: 43, y: 77, rot: 6 },
    pack: { x: 35, y: 67, rot: -6 },
  },
  master: {
    cgm: { x: 35, y: 66, rot: -10 },
    pump: { x: 71, y: 76, rot: 8 },
    pack: { x: 67, y: 72, rot: 5 },
  },
  happy: {
    cgm: { x: 85, y: 47, rot: -22 },
    pump: { x: 71, y: 74, rot: 10 },
    pack: { x: 36, y: 66, rot: -10 },
  },
};

export default function GlikoPetAvatar({
  mood = 'idle',
  level = 1,
  accessoryId = 'none',
  colorId = 'accent',
  auraId = 'none',
  wingId = 'none',
  preferredStage = null,
  size = 112,
  className,
}: GlikoPetAvatarProps) {
  const evo = getPetEvolution(level);
  const activeStage = preferredStage || evo.stage;

  const poseKey: PoseKey =
    mood === 'sleeping'
      ? 'sleep'
      : mood === 'happy'
        ? 'happy'
        : activeStage === 'guardian' || activeStage === 'master'
          ? 'master'
          : activeStage === 'explorer'
            ? 'explorer'
            : 'sprout';

  const spriteSrc = `/pet/panda-${poseKey}.png`;

  const bodyAnimate =
    mood === 'happy'
      ? { y: [0, -7, 0], scaleY: [1, 1.03, 0.97, 1] }
      : mood === 'sleeping'
        ? { scaleY: [1, 1.02, 1], scaleX: [1, 1.015, 1] }
        : { scaleY: [1, 1.022, 1], y: [0, -2, 0] };

  const bodyTransition =
    mood === 'happy'
      ? { duration: 1.0, repeat: Infinity, ease: 'easeInOut' as const }
      : mood === 'sleeping'
        ? { duration: 3.4, repeat: Infinity, ease: 'easeInOut' as const }
        : { duration: 2.8, repeat: Infinity, ease: 'easeInOut' as const };

  const imgFilter = COLOR_FILTERS[colorId] || 'none';
  const anchor = poseKey !== 'sleep' ? POSE_ANCHORS[poseKey] : null;

  return (
    <div
      className={`relative flex items-center justify-center select-none ${className || ''}`}
      style={{ width: size, height: size }}
    >
      {/* Poświata trybu wsparcia przy niskim odczycie */}
      {mood === 'low_glucose' && (
        <motion.div
          animate={{ opacity: [0.25, 0.65, 0.25], scale: [0.95, 1.05, 0.95] }}
          transition={{ duration: 2, repeat: Infinity }}
          className="absolute inset-0 rounded-full bg-sky-400/25 blur-md pointer-events-none"
        />
      )}

      {/* Warstwa aury za postacią */}
      {auraId === 'ring' && (
        <motion.div
          animate={{ rotate: 360 }}
          transition={{ duration: 14, repeat: Infinity, ease: 'linear' }}
          className="absolute inset-1 rounded-full border-2 border-dashed border-amber-300/80 pointer-events-none"
        />
      )}
      {(auraId === 'sparkles' || auraId === 'starlight') && (
        <div className="absolute inset-0 pointer-events-none">
          <motion.span
            animate={{ opacity: [0.3, 1, 0.3], scale: [0.8, 1.25, 0.8] }}
            transition={{ duration: 1.9, repeat: Infinity }}
            className="absolute top-1 left-2 text-xs"
          >
            {auraId === 'starlight' ? '🌟' : '✨'}
          </motion.span>
          <motion.span
            animate={{ opacity: [1, 0.25, 1], scale: [1.15, 0.85, 1.15] }}
            transition={{ duration: 2.2, repeat: Infinity }}
            className="absolute top-3 right-1 text-xs"
          >
            {auraId === 'starlight' ? '💫' : '✨'}
          </motion.span>
        </div>
      )}

      {/* Miękki cień pod łapkami */}
      <div className="absolute bottom-1 w-3/5 h-2.5 rounded-full bg-slate-950/25 blur-[2px] pointer-events-none" />

      {/* Główna ilustracja rudej pandy + precyzyjnie dopasowany sprzęt SVG w stylu 2D */}
      <motion.div
        animate={bodyAnimate}
        transition={bodyTransition}
        className="relative z-10 w-full h-full flex items-center justify-center"
      >
        <img
          src={spriteSrc}
          alt="Gliko ruda panda"
          draggable={false}
          className="w-full h-full object-contain drop-shadow-[0_6px_12px_rgba(15,23,42,0.22)]"
          style={{ filter: imgFilter }}
        />

        {anchor && accessoryId !== 'none' && (
          <svg
            viewBox="0 0 120 120"
            className="absolute inset-0 w-full h-full pointer-events-none"
          >
            {accessoryId === 'cgm_patch' && (
              <g transform={`translate(${anchor.cgm.x}, ${anchor.cgm.y}) rotate(${anchor.cgm.rot})`}>
                <ellipse cx="0" cy="0" rx="6.5" ry="4.8" fill="#fffbeb" stroke="#5c3a21" strokeWidth="1.3" />
                <circle cx="0" cy="0" r="2.8" fill="#38bdf8" stroke="#0284c7" strokeWidth="0.8" />
                <circle cx="-0.8" cy="-0.8" r="0.9" fill="#ffffff" />
              </g>
            )}
            {accessoryId === 'pump_case' && (
              <g transform={`translate(${anchor.pump.x}, ${anchor.pump.y}) rotate(${anchor.pump.rot})`}>
                <rect x="-6" y="-8" width="12" height="16" rx="3.5" fill="#0ea5e9" stroke="#5c3a21" strokeWidth="1.4" />
                <rect x="-3.5" y="-5" width="7" height="5.5" rx="1.2" fill="#e0f2fe" />
                <circle cx="0" cy="4" r="1.4" fill="#bae6fd" />
              </g>
            )}
            {accessoryId === 'rescue_pack' && (
              <g transform={`translate(${anchor.pack.x}, ${anchor.pack.y}) rotate(${anchor.pack.rot})`}>
                <rect x="-7" y="-9" width="14" height="18" rx="4.5" fill="#ef4444" stroke="#5c3a21" strokeWidth="1.4" />
                <rect x="-1.5" y="-5" width="3" height="9" rx="1" fill="#ffffff" />
                <rect x="-4.5" y="-2" width="9" height="3" rx="1" fill="#ffffff" />
              </g>
            )}
          </svg>
        )}
      </motion.div>

      {/* Zzz podczas snu */}
      {mood === 'sleeping' && (
        <motion.span
          animate={{ y: [0, -10, 0], opacity: [0.4, 1, 0.4] }}
          transition={{ duration: 2.4, repeat: Infinity }}
          className="absolute top-0 right-1 z-20 text-xs font-black text-indigo-200 drop-shadow"
        >
          Zzz
        </motion.span>
      )}
    </div>
  );
}
