import React from 'react';
import { Utensils, BookOpen, Tag, ScanBarcode } from 'lucide-react';
import type { TFunction } from 'i18next';
import { AiScanSource, SavedAiMealScan } from '../../stores/useMealPlateStore';

export const AI_SCAN_SOURCE_META: Record<
  AiScanSource,
  {
    labelPl: string;
    labelEn: string;
    pillClass: string;
    iconBgClass: string;
    icon: React.ReactNode;
  }
> = {
  plate: {
    labelPl: 'Posiłek',
    labelEn: 'Meal',
    pillClass: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/25',
    iconBgClass: 'bg-emerald-500/15 text-emerald-500',
    icon: <Utensils size={15} />,
  },
  menu: {
    labelPl: 'Menu',
    labelEn: 'Menu',
    pillClass: 'bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border-indigo-500/25',
    iconBgClass: 'bg-indigo-500/15 text-indigo-500',
    icon: <BookOpen size={15} />,
  },
  label: {
    labelPl: 'Etykieta',
    labelEn: 'Label',
    pillClass: 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/25',
    iconBgClass: 'bg-amber-500/15 text-amber-500',
    icon: <Tag size={15} />,
  },
  barcode: {
    labelPl: 'Kod EAN',
    labelEn: 'Barcode',
    pillClass: 'bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-500/25',
    iconBgClass: 'bg-sky-500/15 text-sky-500',
    icon: <ScanBarcode size={15} />,
  },
};

export function mergeRecentScans(
  recentAiScans: SavedAiMealScan[] | undefined,
  lastAiMealScan: SavedAiMealScan | null | undefined,
): SavedAiMealScan[] {
  if (Array.isArray(recentAiScans) && recentAiScans.length > 0) {
    return recentAiScans.slice(0, 10);
  }
  return lastAiMealScan
    ? [{ ...lastAiMealScan, source: lastAiMealScan.source || 'plate' }]
    : [];
}

export function getAiScanTitle(
  scan: SavedAiMealScan,
  t: TFunction,
  isEn: boolean,
): string {
  const src = scan.source || 'plate';
  if (src === 'menu') {
    return (
      scan.result?.restaurantType ||
      t('camera.mode_menu_title', { defaultValue: 'Menu restauracji' })
    );
  }
  if (src === 'label' || src === 'barcode') {
    return (
      (isEn ? scan.result?.nameEn : scan.result?.namePl) ||
      scan.result?.name ||
      t('auto.produkt', { defaultValue: 'Produkt' })
    );
  }
  return (
    scan.result?.mealName ||
    t('auto.posilek_ai', { defaultValue: 'Danie z aparatu' })
  );
}

export function getAiScanSummary(
  scan: SavedAiMealScan,
  t: TFunction,
  isEn: boolean,
  includeWeight = false,
): string {
  const src = scan.source || 'plate';
  if (src === 'menu') {
    const count = scan.result?.menuItems?.length || 0;
    return isEn ? `${count} dishes detected` : `${count} rozpoznanych dań`;
  }
  if (src === 'label' || src === 'barcode') {
    const carbs = Number(scan.result?.carbs || 0);
    return `${carbs}g W / 100g`;
  }
  if (includeWeight) {
    const parts: string[] = [];
    if (scan.result?.weight) {
      parts.push(`${Math.round(scan.result.weight)}g`);
    }
    if (scan.result?.carbs !== undefined) {
      parts.push(`${scan.result.carbs}g W`);
    }
    if (scan.result?.ingredients?.length) {
      parts.push(
        `${scan.result.ingredients.length} ${t('camera.ingredients_count', { defaultValue: 'składników' })}`,
      );
    }
    if (parts.length > 0) {
      return parts.join(' • ');
    }
  }
  return scan.result?.ingredients?.length
    ? `${scan.result.ingredients.length} ${t('camera.ingredients_count', { defaultValue: 'składników' })}`
    : `${scan.result?.carbs || 0}g W`;
}
