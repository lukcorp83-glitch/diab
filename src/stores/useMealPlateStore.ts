import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { Product, PlateItem } from '../types';
import { Haptics } from '../lib/haptics';
import { toast } from 'react-hot-toast';

export type AiScanSource = 'plate' | 'menu' | 'label' | 'barcode';

export interface SavedAiMealScan {
  id?: string;
  source?: AiScanSource;
  photo: string | null;
  result: any;
  timestamp: number;
}

interface MealPlateState {
  plate: PlateItem[];
  setPlate: (plate: PlateItem[] | ((prev: PlateItem[]) => PlateItem[])) => void;
  addToPlate: (item: PlateItem) => void;
  removeFromPlate: (plateItemId: string) => void;
  clearPlate: () => void;
  
  lastAiMealScan: SavedAiMealScan | null;
  setLastAiMealScan: (scan: SavedAiMealScan | null) => void;
  clearLastAiMealScan: () => void;

  recentAiScans: SavedAiMealScan[];
  addRecentAiScan: (scan: SavedAiMealScan) => void;
  removeRecentAiScan: (idOrTimestamp: string | number) => void;
  clearRecentAiScans: () => void;
  
  searchTerm: string;
  setSearchTerm: (term: string) => void;
  
  onlineResults: Product[];
  setOnlineResults: (results: Product[]) => void;
  
  isSearching: boolean;
  customProducts: Product[];
  setCustomProducts: (products: Product[]) => void;
  communityProducts: Product[];
  setCommunityProducts: (products: Product[]) => void;
  setIsSearching: (isSearching: boolean) => void;
}

export function appendRecentAiScan(
  current: SavedAiMealScan[],
  scan: SavedAiMealScan,
): { entry: SavedAiMealScan; next: SavedAiMealScan[] } {
  const entry: SavedAiMealScan = {
    ...scan,
    id: scan.id || `scan_${scan.timestamp || Date.now()}`,
    source: scan.source || 'plate',
  };
  const safeCurrent = Array.isArray(current) ? current : [];
  // Zachowujemy max 10 ostatnich pozycji; zdjęcia Base64 przechowujemy dla 4 najnowszych, aby nie przekroczyć limitu localStorage
  const next = [entry, ...safeCurrent]
    .slice(0, 10)
    .map((item, idx) => (idx >= 4 && item.photo && item.photo.length > 80_000 ? { ...item, photo: null } : item));
  return { entry, next };
}

export const useMealPlateStore = create<MealPlateState>()(
  persist(
    (set) => ({
      plate: [],
      setPlate: (updater) => set((state) => {
        const currentPlate = Array.isArray(state.plate) ? state.plate : [];
        const next = typeof updater === 'function' ? updater(currentPlate) : updater;
        return { plate: Array.isArray(next) ? next : [] };
      }),
      addToPlate: (item) => set((state) => ({ plate: [...(Array.isArray(state.plate) ? state.plate : []), item] })),
      removeFromPlate: (id) => set((state) => ({ plate: (Array.isArray(state.plate) ? state.plate : []).filter(i => i.plateItemId !== id) })),
      clearPlate: () => set({ plate: [] }),
      
      lastAiMealScan: null,
      setLastAiMealScan: (lastAiMealScan) => set({ lastAiMealScan }),
      clearLastAiMealScan: () => set({ lastAiMealScan: null }),

      recentAiScans: [],
      addRecentAiScan: (scan) => set((state) => {
        const { entry, next } = appendRecentAiScan(state.recentAiScans, scan);
        return {
          recentAiScans: next,
          ...(entry.source === 'plate' ? { lastAiMealScan: entry } : {}),
        };
      }),
      removeRecentAiScan: (idOrTimestamp) => set((state) => {
        const safeCurrent = Array.isArray(state.recentAiScans) ? state.recentAiScans : [];
        const next = safeCurrent.filter(
          (item) => item.id !== idOrTimestamp && item.timestamp !== idOrTimestamp,
        );
        const removedMatchesLast =
          state.lastAiMealScan &&
          (state.lastAiMealScan.id === idOrTimestamp ||
            state.lastAiMealScan.timestamp === idOrTimestamp);
        const nextLastPlate = removedMatchesLast
          ? next.find((item) => (item.source || 'plate') === 'plate') || null
          : state.lastAiMealScan;
        return {
          recentAiScans: next,
          lastAiMealScan: nextLastPlate,
        };
      }),
      clearRecentAiScans: () => set({ recentAiScans: [], lastAiMealScan: null }),
      
      searchTerm: "",
      setSearchTerm: (searchTerm) => set({ searchTerm }),
      
      onlineResults: [],
      setOnlineResults: (onlineResults) => set({ onlineResults: Array.isArray(onlineResults) ? onlineResults : [] }),
      
      isSearching: false,
      customProducts: [],
      setCustomProducts: (customProducts) => set({ customProducts: Array.isArray(customProducts) ? customProducts : [] }),
      communityProducts: [],
      setCommunityProducts: (communityProducts) => set({ communityProducts: Array.isArray(communityProducts) ? communityProducts : [] }),
      setIsSearching: (isSearching) => set({ isSearching }),
    }),
    {
      name: 'diacontrol_shared_plate',
      partialize: (state) => ({ 
        plate: Array.isArray(state.plate) ? state.plate : [],
        lastAiMealScan: state.lastAiMealScan || null,
        recentAiScans: Array.isArray(state.recentAiScans) ? state.recentAiScans : []
      }),
      onRehydrateStorage: () => (state) => {
        if (state && (!state.plate || !Array.isArray(state.plate))) {
          state.plate = [];
        }
        if (state && (!state.recentAiScans || !Array.isArray(state.recentAiScans))) {
          state.recentAiScans = state.lastAiMealScan ? [state.lastAiMealScan] : [];
        }
      }
    }
  )
);

export function addAiItemToPlate(actionData: any) {
  if (!actionData) return;
  const rawItem = actionData.item || actionData;
  if (!rawItem || !rawItem.name) return;

  const weight = Number(rawItem.weight) || 100;
  const carbs = Number(rawItem.carbs) || 0;
  const protein = Number(rawItem.protein) || 0;
  const fat = Number(rawItem.fat) || 0;
  const kcal = Number(rawItem.kcal) || Math.round(carbs * 4 + protein * 4 + fat * 9);

  const plateItem: PlateItem = {
    id: rawItem.id || `ai-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
    plateItemId: `plate-${Date.now()}-${Math.random().toString(36).substring(2, 8)}`,
    name: String(rawItem.name),
    carbs,
    protein,
    fat,
    kcal,
    weight,
    fiber: Number(rawItem.fiber) || 0,
    gi: rawItem.gi ? Number(rawItem.gi) : undefined,
    gl: rawItem.gl ? Number(rawItem.gl) : undefined,
    servingSize: Number(rawItem.servingSize) || 100,
    category: rawItem.category || 'Inne',
  };

  useMealPlateStore.getState().addToPlate(plateItem);
  try {
    Haptics.success();
    toast.success(`🍽️ Dodano do Talerza: ${plateItem.name} (${plateItem.weight}g)`, {
      icon: '🍽️',
      duration: 4000,
    });
  } catch (e) {}
}

