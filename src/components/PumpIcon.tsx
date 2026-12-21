import React from 'react';

interface PumpIconProps {
  size?: number;
  className?: string;
}

/**
 * Minimalistyczna ikona pompy insulinowej (wariant 3: zaokrąglona kapsuła ze świecącą kropką statusu).
 */
export const PumpIcon: React.FC<PumpIconProps> = ({ size = 14, className = '' }) => {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      {/* Zaokrąglona obudowa pompy (kapsuła) */}
      <rect
        x="4.5"
        y="3.5"
        width="15"
        height="17"
        rx="5.5"
        fill="currentColor"
        fillOpacity="0.14"
        stroke="currentColor"
        strokeWidth="1.9"
      />
      {/* Subtelna linia / ekranik w środku */}
      <rect
        x="8"
        y="8.25"
        width="8"
        height="4.5"
        rx="1.75"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeOpacity="0.8"
      />
      {/* Dolny znacznik dawki / przepływu */}
      <path
        d="M9.5 16.25H14.5"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeOpacity="0.7"
      />
      {/* Świecąca kropka statusu */}
      <circle cx="15.8" cy="6.2" r="1.7" fill="#34d399" />
    </svg>
  );
};

export default PumpIcon;
