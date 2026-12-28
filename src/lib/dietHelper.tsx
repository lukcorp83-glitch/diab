import React from 'react';
import { Product } from '../types';
import { getProductName } from '../components/FoodDatabase';
import { Leaf, AlertTriangle, CheckCircle2, ShieldCheck } from 'lucide-react';
import i18n from '../i18n';
import { cn } from './utils';

export interface DietBadgeInfo {
  type: 'success' | 'warning' | 'info';
  text: string;
  color: string;
  icon?: React.ReactNode;
}

const GLUTEN_FREE_MARKERS = [
  'bezgluten',
  'bez glutenu',
  'gluten-free',
  'gluten free',
  'no gluten',
  'gf)',
  '(gf)',
];

const GLUTEN_FREE_ALTERNATIVES = [
  'ryżow',
  'ryzow',
  'kukurydz',
  'gryczan',
  'migdałow',
  'migdalow',
  'kokosow',
  'jaglan',
  'z ciecierzycy',
  'z soczewicy',
  'grochow',
  'kasztanow',
  'tapiok',
  'konjac',
  'rice',
  'corn',
  'maize',
  'buckwheat',
  'almond',
  'coconut',
  'chickpea',
  'lentil',
  'millet',
];

const GLUTEN_ALT_PRODUCT_WORDS = [
  'makaron',
  'mąka',
  'maka',
  'tortilla',
  'chleb',
  'bułka',
  'bulka',
  'pasta',
  'noodle',
  'flour',
];

const GLUTEN_KEYWORDS = [
  // PL
  'chleb',
  'bułka',
  'bulka',
  'bagietk',
  'kanapk',
  'tost',
  'rogal',
  'croissant',
  'pącz',
  'paczek',
  'paczk',
  'drożdżówk',
  'drozdzowk',
  'gofry',
  'gofr',
  'naleśnik',
  'nalesnik',
  'pizza',
  'kebab',
  'tortilla',
  'makaron',
  'spaghetti',
  'lasagn',
  'ramen',
  'kluski',
  'klusk',
  'kopytk',
  'knedl',
  'pierog',
  'pszenic',
  'pszen',
  'żyto',
  'żytni',
  'zyto',
  'zytni',
  'jęczm',
  'jeczm',
  'orkisz',
  'kuskus',
  'bulgur',
  'semolin',
  'mąka',
  'maka',
  'ciasto',
  'ciastk',
  'tarta',
  'krakers',
  'paluszk',
  'płatki ows',
  'platki ows',
  'panierk',
  'panierc',
  'panierow',
  'bułka tarta',
  'bulka tarta',
  'piwo',
  'sos sojow',
  'burger',
  // EN
  'bread',
  'baguette',
  'sandwich',
  'toast',
  'pasta',
  'noodle',
  'wheat',
  'rye',
  'barley',
  'spelt',
  'couscous',
  'flour',
  'cake',
  'cookie',
  'biscuit',
  'cracker',
  'pastry',
  'breadcrumb',
  'beer',
  'soy sauce',
];

export const isExplicitlyGlutenFree = (name: string): boolean => {
  const lower = (name || '').toLowerCase();
  return GLUTEN_FREE_MARKERS.some((m) => lower.includes(m));
};

export const isNaturallyGlutenFreeVariant = (name: string): boolean => {
  const lower = (name || '').toLowerCase();
  if (lower.includes('pszen') || lower.includes('wheat') || lower.includes('żytn') || lower.includes('rye')) {
    return false;
  }
  const hasProductWord = GLUTEN_ALT_PRODUCT_WORDS.some((w) => lower.includes(w));
  const hasAltGrain = GLUTEN_FREE_ALTERNATIVES.some((a) => lower.includes(a));
  return hasProductWord && hasAltGrain;
};

export const hasLikelyGluten = (name: string): boolean => {
  const lower = (name || '').toLowerCase();
  if (!lower || isExplicitlyGlutenFree(lower) || isNaturallyGlutenFreeVariant(lower)) return false;
  return GLUTEN_KEYWORDS.some((w) => lower.includes(w));
};

export const getDietName = (activeDiet: string | null | undefined): string => {
  if (!activeDiet) return '';
  switch (activeDiet) {
    case 'keto': return 'Keto / Low-Carb';
    case 'low-carb': return 'Low-Carb';
    case 'low-gi': return 'Niski IG';
    case 'gluten': return i18n.language === 'en' ? 'Gluten-Free' : 'Bezglutenowa';
    case 'plate': return i18n.language === 'en' ? 'Diabetes Plate' : 'Talerz Diabetologiczny';
    case 'dash': return i18n.language === 'en' ? 'DASH / Mediterranean' : 'DASH / Śródziemnomorska';
    case 'if': return i18n.language === 'en' ? 'Intermittent Fasting (IF)' : 'Post Przerywany (IF)';
    default: return activeDiet;
  }
};

/**
 * Sprawdza, czy dany produkt jest zgodny z zasadami aktywnej diety użytkownika.
 */
export const isProductDietFriendly = (product: Product, activeDiet: string | null): boolean => {
  if (!activeDiet || activeDiet === 'all') return true;
  const carbs = product.carbs || 0;
  const protein = product.protein || 0;
  const fiber = typeof (product as any).fiber === 'number' ? (product as any).fiber : 0;
  const gi = typeof product.gi === 'number' ? product.gi : null;
  const pName = getProductName(product, i18n.language).toLowerCase();
  const cat = (product.category || '').toLowerCase();

  switch (activeDiet) {
    case 'keto':
      return carbs <= 10;
    case 'low-carb':
      return carbs <= 20;
    case 'low-gi':
      return gi !== null ? gi <= 55 : carbs <= 15;
    case 'gluten':
      return !hasLikelyGluten(pName);
    case 'plate':
      // Talerz diabetologiczny odrzuca produkty o bardzo wysokiej przewadze węgli bez białka i błonnika
      return !(carbs > 30 && protein < 5 && fiber < 3);
    case 'dash': {
      const isProduceOrFish =
        cat.includes('ryby') ||
        cat.includes('fish') ||
        cat.includes('owoce') ||
        cat.includes('fruit') ||
        cat.includes('warzywa') ||
        cat.includes('veg');
      return isProduceOrFish || (product.fat || 0) <= 20;
    }
    case 'if':
      return gi !== null ? gi <= 65 : true;
    default:
      return true;
  }
};

/**
 * Zwraca czytelny badge zgodności produktu z aktywną dietą.
 */
export const getDietBadge = (product: Product, activeDiet: string | null): React.ReactNode => {
  if (!activeDiet) return null;
  const carbs = product.carbs || 0;
  const protein = product.protein || 0;
  const fiber = typeof (product as any).fiber === 'number' ? (product as any).fiber : 0;
  const gi = typeof product.gi === 'number' ? product.gi : null;
  const pName = getProductName(product, i18n.language).toLowerCase();
  const cat = (product.category || '').toLowerCase();

  let badge: DietBadgeInfo | null = null;

  if (activeDiet === 'keto') {
    if (carbs <= 5) {
      badge = {
        type: 'success',
        text: 'Keto Friendly',
        color: 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/30',
        icon: <Leaf size={9} className="text-emerald-500" />
      };
    } else if (carbs > 10) {
      badge = {
        type: 'warning',
        text: i18n.t('auto.wysokie_wegle', { defaultValue: 'Wysokie Węgle' }),
        color: 'bg-rose-500/15 text-rose-600 dark:text-rose-400 border-rose-500/30',
        icon: <AlertTriangle size={9} className="text-rose-500" />
      };
    }
  } else if (activeDiet === 'low-carb') {
    if (carbs <= 15) {
      badge = {
        type: 'success',
        text: 'Low-Carb',
        color: 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/30',
        icon: <Leaf size={9} className="text-emerald-500" />
      };
    } else if (carbs > 20) {
      badge = {
        type: 'warning',
        text: i18n.t('auto.wysokie_wegle', { defaultValue: 'Wysokie Węgle' }),
        color: 'bg-rose-500/15 text-rose-600 dark:text-rose-400 border-rose-500/30',
        icon: <AlertTriangle size={9} className="text-rose-500" />
      };
    }
  } else if (activeDiet === 'low-gi') {
    if (gi !== null && gi <= 55) {
      badge = {
        type: 'success',
        text: 'Niski IG',
        color: 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/30',
        icon: <ShieldCheck size={9} className="text-emerald-500" />
      };
    } else if (gi !== null && gi >= 70) {
      badge = {
        type: 'warning',
        text: 'Wysoki IG',
        color: 'bg-rose-500/15 text-rose-600 dark:text-rose-400 border-rose-500/30',
        icon: <AlertTriangle size={9} className="text-rose-500" />
      };
    }
  } else if (activeDiet === 'gluten') {
    if (hasLikelyGluten(pName)) {
      badge = {
        type: 'warning',
        text: i18n.language === 'en' ? 'Possible gluten' : 'Możliwy gluten',
        color: 'bg-rose-500/15 text-rose-600 dark:text-rose-400 border-rose-500/30',
        icon: <AlertTriangle size={9} className="text-rose-500" />
      };
    } else if (isExplicitlyGlutenFree(pName)) {
      badge = {
        type: 'success',
        text: i18n.language === 'en' ? 'Gluten-free' : 'Bez glutenu',
        color: 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/30',
        icon: <CheckCircle2 size={9} className="text-emerald-500" />
      };
    }
  } else if (activeDiet === 'plate') {
    if (carbs > 30 && protein < 5 && fiber < 3) {
      badge = {
        type: 'warning',
        text: i18n.t('auto.same_wegle', { defaultValue: 'Same węgle' }),
        color: 'bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-500/30',
        icon: <AlertTriangle size={9} className="text-amber-500" />
      };
    } else if (protein >= 15 || fiber >= 4) {
      badge = {
        type: 'success',
        text: i18n.language === 'en' ? 'Balanced' : 'Zbilansowane',
        color: 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/30',
        icon: <ShieldCheck size={9} className="text-emerald-500" />
      };
    }
  } else if (activeDiet === 'dash') {
    if (
      cat.includes('owoce') ||
      cat.includes('fruit') ||
      cat.includes('warzywa') ||
      cat.includes('veg') ||
      cat.includes('ryby') ||
      cat.includes('fish')
    ) {
      badge = {
        type: 'success',
        text: 'DASH Friendly',
        color: 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/30',
        icon: <Leaf size={9} className="text-emerald-500" />
      };
    }
  } else if (activeDiet === 'if') {
    if (gi !== null && gi <= 55) {
      badge = {
        type: 'success',
        text: i18n.language === 'en' ? 'IF Friendly' : 'Przyjazne IF',
        color: 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/30',
        icon: <ShieldCheck size={9} className="text-emerald-500" />
      };
    } else if (gi !== null && gi > 70) {
      badge = {
        type: 'warning',
        text: i18n.language === 'en' ? 'High GI' : 'Wysoki IG',
        color: 'bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-500/30',
        icon: <AlertTriangle size={9} className="text-amber-500" />
      };
    }
  }

  if (!badge) return null;

  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 text-[9px] font-black uppercase tracking-wider px-1.5 py-0.5 rounded-md border",
        badge.color
      )}
    >
      {badge.icon}
      <span>{badge.text}</span>
    </span>
  );
};
