import React, { useId } from 'react';
import { motion } from 'motion/react';

interface CureIconProps {
  className?: string;
  size?: number;
  isActive?: boolean;
}

export default function CureIcon({
  className = '',
  size = 20,
  isActive = false,
}: CureIconProps) {
  const gradId = useId();

  return (
    <div
      className={`relative flex items-center justify-center shrink-0 ${className}`}
      style={{ width: size, height: size }}
    >
      <svg
        viewBox="0 0 24 24"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="w-full h-full"
      >
        <defs>
          <linearGradient
            id={gradId}
            x1="2"
            y1="2"
            x2="22"
            y2="22"
            gradientUnits="userSpaceOnUse"
          >
            <stop offset="0%" stopColor="#10b981" />
            <stop offset="100%" stopColor="#06b6d4" />
          </linearGradient>
        </defs>

        {/* Zaokrąglona soczewka Cure */}
        <rect
          x="3"
          y="3"
          width="18"
          height="18"
          rx="6"
          fill={`url(#${gradId})`}
          fillOpacity="0.16"
          stroke={`url(#${gradId})`}
          strokeWidth="1.8"
        />

        {/* Spokojna falka równowagi */}
        <path
          d="M6.2 13.5C7.8 13.5 8.6 9.8 10.4 9.8C12.2 9.8 12.8 14.5 14.5 14.5C15.9 14.5 16.6 11.4 17.8 10.6"
          stroke={`url(#${gradId})`}
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {/* Punkt ostrości */}
        <motion.circle
          cx="18"
          cy="10.5"
          r="1.7"
          fill="#34d399"
          animate={
            isActive
              ? { opacity: [0.65, 1, 0.65], scale: [1, 1.25, 1] }
              : undefined
          }
          transition={{ duration: 1.8, repeat: Infinity, ease: 'easeInOut' }}
        />
      </svg>
    </div>
  );
}
