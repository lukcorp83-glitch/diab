import { useAppStore } from '../stores/useAppStore';
import { useAuthStore } from '../stores/useAuthStore';
import { useMealPlateLogic } from '../hooks/useMealPlateLogic';
import { ProductSearch } from "./MealPlate/ProductSearch";
import { MealComposer } from "./MealPlate/MealComposer";
import { MealPlateModals } from "./MealPlate/MealPlateModals";
import CameraModeModal from "./MealPlate/CameraModeModal";
import RecentAiScansBanner from "./MealPlate/RecentAiScansBanner";
import PhotoSourceSheet from "./MealPlate/PhotoSourceSheet";
import type { SavedAiMealScan } from "../stores/useMealPlateStore";
import RestaurantMenuModal, { MenuItemAnalysis, RestaurantMenuResult } from "./MealPlate/RestaurantMenuModal";
import AiMealVerificationModal, { AiMealResult } from "./MealPlate/AiMealVerificationModal";
import { addRecentProduct } from "../lib/foodFavorites";


import i18n from '../i18n';
import { MealScanner } from './MealPlate/BarcodeScanner';
import { Camera as CapCamera, CameraResultType, CameraSource } from '@capacitor/camera';
import { Capacitor } from '@capacitor/core';
import { SpeechRecognition } from '@capacitor-community/speech-recognition';
import { toast } from "react-hot-toast";
import { useTranslation } from "react-i18next";
import { useQueryClient } from "@tanstack/react-query";
import { getEffectiveUid, getMealAbsorptionTime, getCumulativeAbsorption, getCarbAbsorptionRate, getWbtAbsorptionRate, pluralize, scrollMainToTop } from "../lib/utils";
import { requireParentalAuth } from "../lib/childPermissions";
import React, { useState, useEffect, useMemo, useRef, forwardRef, useImperativeHandle } from "react";

// Globalny znacznik zapobiegający wielokrotnemu otwieraniu kamery przy remount
let lastGlobalCameraTrigger = 0;

import { createPortal } from "react-dom";
import { motion, AnimatePresence } from "motion/react";
import { Product, PlateItem } from '../types';
import { getProductName } from './FoodDatabase';
import {
 Search,
 Plus,
 Trash2,
 Tag,
 Utensils,
 Scan,
 Save,
 ChevronDown,
 ChevronRight,
 ChevronUp,
 Globe,
 Loader2,
 Zap,
 Star,
 BookMarked,
 Camera,
 Mic,
 X,
 Database,
 Soup,
 Salad,
 Pizza,
 Sandwich,
 Apple as AppleIcon,
 Leaf,
 AlertTriangle,
 Info,
 Heart,
 Share2,
 Check,
 Sparkles,
} from "lucide-react";
import SwipeableItem from "./SwipeableItem";
import MealHistoryView from "./MealHistoryView";
import { cn } from "../lib/utils";
import { db } from "../lib/firebase";
import {
 collection,
 query,
 limit,
 addDoc,
 deleteDoc,
 doc,
 orderBy,
 serverTimestamp,
 updateDoc,
 setDoc,
 getDoc,
} from "firebase/firestore";
import { useSavedMeals } from "../hooks/queries/useSavedMeals";
import { useCustomProducts, useCommunityProducts } from "../hooks/queries/useFoodDatabase";
import { LIB_BASE } from "../data/foodDatabase";
import { dbService } from "../services/databaseService";
import { CATEGORIES } from "../constants";
import { geminiService } from "../services/gemini";
import { Html5Qrcode } from "html5-qrcode";
import {
 AreaChart,
 Area,
 XAxis,
 YAxis,
 CartesianGrid,
 Tooltip,
 ResponsiveContainer,
} from "recharts";

import { Haptics } from "../lib/haptics";
import { useLogsStore } from "../stores/useLogsStore";
import { useMealPlateStore } from "../stores/useMealPlateStore";

const getDietBadge = (product: Product, activeDiet: string | null) => {
 if (!activeDiet) return null;
 const pName = getProductName(product, i18n.language).toLowerCase();

 if (activeDiet === "keto") {
 if ((product.carbs || 0) > 10)
 return {
 type: "warning",
 text: i18n.t('auto.wysokie_wegle', { defaultValue: i18n.t('auto.wysokie_wegle', { defaultValue: "Wysokie Węgle" }) }),
 icon: <AlertTriangle size={10} className="text-rose-500" />,
 color: "bg-rose-500/10 text-rose-600 border-rose-500/20",
 };
 if ((product.carbs || 0) <= 5)
 return {
 type: "success",
 text: "Keto Friendly",
 icon: <Leaf size={10} className="text-emerald-500" />,
 color: "bg-emerald-500/10 text-emerald-600 border-emerald-500/20",
 };
 }

 if (activeDiet === "gluten") {
 const glutenWords = [
 "chleb",
 i18n.t('auto.bulka', { defaultValue: i18n.t('auto.bulka', { defaultValue: "bułka" }) }),
 "makaron",
 "pszenic",
 i18n.t('auto.maka', { defaultValue: i18n.t('auto.maka', { defaultValue: "mąka" }) }),
 "ciasto",
 "ciastk",
 "krakers",
 "paluszk",
 i18n.t('auto.platki', { defaultValue: i18n.t('auto.platki', { defaultValue: "płatki" }) }),
 ];
 if (glutenWords.some((w) => pName.includes(w)))
 return {
 type: "warning",
 text: "Uwaga! Gluten?",
 icon: <AlertTriangle size={10} className="text-rose-500" />,
 color: "bg-rose-500/10 text-rose-600 border-rose-500/20",
 };
 }

 if (activeDiet === "plate") {
 if ((product.carbs || 0) > 40 && (product.protein || 0) < 5)
 return {
 type: "warning",
 text: i18n.t('auto.same_wegle', { defaultValue: i18n.t('auto.same_wegle', { defaultValue: "Same węgle" }) }),
 icon: <AlertTriangle size={10} className="text-rose-500" />,
 color: "bg-rose-500/10 text-rose-600 border-rose-500/20",
 };
 }

 if (activeDiet === "if") {
 // Intermittent Fasting doesn't restrict specific items usually, but let's encourage low glycemic index
 if (typeof product.gi === "number" && product.gi > 70)
 return {
 type: "warning",
 text: "Wysoki IG",
 icon: <AlertTriangle size={10} className="text-amber-500" />,
 color: "bg-amber-500/10 text-amber-600 border-amber-500/20",
 };
 }

 return null;
};

export default function MealPlate({
 setTab,
 sharedPlate = [],
 setSharedPlate,
 mode = "both",
 openHistory,
 settings,
 user: propUser,
 logs: propLogs,
 hideInternalTabs,
 initialAction,
 onClearInitialAction}: {
 
 setTab: (t: string) => void;
 sharedPlate?: PlateItem[];
 setSharedPlate?: React.Dispatch<React.SetStateAction<PlateItem[]>>;
 mode?: "search" | "plate" | "both";
 openHistory?: () => void;
 settings?: any;
 user?: any;
 logs?: any;
 hideInternalTabs?: boolean;
 initialAction?: string | null;
 onClearInitialAction?: () => void;
}) {
  const storeUser = useAuthStore(state => state.user);
  const user = propUser || storeUser;
  const queryClient = useQueryClient();

 const storeLogs = useLogsStore(state => state.logs);
 const logs = Array.isArray(propLogs) ? propLogs : (Array.isArray(storeLogs) ? storeLogs : []);
 const plate = Array.isArray(sharedPlate) ? sharedPlate : [];
 const setPlate = setSharedPlate || (() => {});
 const { t } = useTranslation();
 const setSearchTerm = useMealPlateStore(state => state.setSearchTerm);
 const setIsSearching = useMealPlateStore(state => state.setIsSearching);
 const setOnlineResults = useMealPlateStore(state => state.setOnlineResults);
 const lastAiMealScan = useMealPlateStore(state => state.lastAiMealScan);
 const setLastAiMealScan = useMealPlateStore(state => state.setLastAiMealScan);
 const addRecentAiScan = useMealPlateStore(state => state.addRecentAiScan);

 const [plateView, setPlateView] = useState<"composer" | "diets" | "history">("composer");
 const [isScannerOpen, setIsScannerOpen] = useState(false);
 const [unrecognizedBarcode, setUnrecognizedBarcode] = useState<string | null>(null);
 const [isAnalyzingLabel, setIsAnalyzingLabel] = useState(false);
  const [showCameraModeModal, setShowCameraModeModal] = useState(false);
  const [pendingPhotoMode, setPendingPhotoMode] = useState<'plate' | 'menu' | 'label' | null>(null);
  const hiddenPhotoInputRef = useRef<HTMLInputElement>(null);
  const [restaurantMenuResult, setRestaurantMenuResult] = useState<RestaurantMenuResult | null>(null);
  const [showRestaurantMenuModal, setShowRestaurantMenuModal] = useState(false);
  const [showAiMealModal, setShowAiMealModal] = useState(false);
  const [aiMealPhoto, setAiMealPhoto] = useState<string | null>(null);
  const [aiMealResult, setAiMealResult] = useState<AiMealResult | null>(null);
  const recentAiScans = useMealPlateStore((state) => state.recentAiScans);
  const [showAiScansDropdown, setShowAiScansDropdown] = useState(false);
  const hasAiScans = (recentAiScans?.length || 0) > 0 || Boolean(lastAiMealScan);
  const aiScansCount = Math.max(recentAiScans?.length || 0, lastAiMealScan ? 1 : 0);
  const latestAiPhoto = useMemo(
    () => recentAiScans?.find((s) => Boolean(s?.photo))?.photo || lastAiMealScan?.photo || null,
    [recentAiScans, lastAiMealScan]
  );

  useEffect(() => {
    const checkPendingLoad = () => {
      const pending = localStorage.getItem("glikocontrol_pending_plate_load");
      if (pending) {
        try {
          const rawItems = JSON.parse(pending);
          if (Array.isArray(rawItems) && rawItems.length > 0) {
            const normalizedItems: PlateItem[] = rawItems.map((item: any) => {
              const base = item.product ? { ...item.product, weight: item.weight || 100 } : item;
              return {
                ...base,
                name: base.name || base.namePl || base.nameEn || 'Produkt',
                carbs: Number(base.carbs || 0),
                protein: Number(base.protein || 0),
                fat: Number(base.fat || 0),
                gi: Number(base.gi || 50),
                weight: Number(base.weight || 100),
                plateItemId: base.plateItemId || (Math.random().toString(36).substring(2, 9) + Date.now().toString(36)),
              };
            });
            setPlate((prev: PlateItem[]) => [...prev, ...normalizedItems]);
            localStorage.removeItem("glikocontrol_pending_plate_load");
          }
        } catch (e) {
          console.error("Error loading pending plate:", e);
        }
      }
    };
    checkPendingLoad();
    window.addEventListener("glikocontrol_load_plate", checkPendingLoad);
    return () => window.removeEventListener("glikocontrol_load_plate", checkPendingLoad);
  }, [setPlate]);
 const labelFileInputRef = useRef<HTMLInputElement>(null);
 const scannerRef = useRef<any>(null);

 const handleCloseScanner = async () => {
 if (scannerRef.current && scannerRef.current.stopScanner) {
 await scannerRef.current.stopScanner();
 }
 setIsScannerOpen(false);
 setUnrecognizedBarcode(null);
 };
 const scrollRef = useRef<HTMLDivElement>(null);
 const lastScrollY = useRef(0);

 const handleScrollHaptics = (e: React.UIEvent<HTMLDivElement>) => {
 const currentScrollY = e.currentTarget.scrollTop;
 const diff = Math.abs(currentScrollY - lastScrollY.current);
 if (diff > 40) {
 // Trigger tick every 40px scroll
 Haptics.tick();
 lastScrollY.current = currentScrollY;
 }
 };
 const [searchError, setSearchError] = useState<string | null>(null);
 const { data: qCustomProducts = [] } = useCustomProducts(user);
 const { data: qCommunityProducts = [] } = useCommunityProducts();
 const { data: savedMeals = [], isLoading: isLoadingSavedMeals } = useSavedMeals(user);

  const safeCustomProducts = Array.isArray(qCustomProducts) ? qCustomProducts : [];
  const safeCommunityProducts = Array.isArray(qCommunityProducts) ? qCommunityProducts : [];
  const safeSavedMeals = Array.isArray(savedMeals) ? savedMeals : [];

  const libBase = LIB_BASE;

  const allLocal = useMemo(() => {
    const mappedMeals = safeSavedMeals.map((sm: any) => {
      const totalCarbs = sm.totalCarbs || sm.items?.reduce((s: number, i: any) => s + (i.carbs || 0), 0) || 0;
      const totalProtein = sm.totalProtein || sm.items?.reduce((s: number, i: any) => s + (i.protein || 0), 0) || 0;
      const totalFat = sm.totalFat || sm.items?.reduce((s: number, i: any) => s + (i.fat || 0), 0) || 0;
      const totalKcal = sm.totalCalories || sm.items?.reduce((s: number, i: any) => s + (i.calories || i.kcal || 0), 0) || 0;
      return {
        id: sm.id,
        name: sm.name,
        namePl: sm.name,
        carbs: Number(totalCarbs.toFixed(1)),
        protein: Number(totalProtein.toFixed(1)),
        fat: Number(totalFat.toFixed(1)),
        calories: Number(totalKcal.toFixed(0)),
        gi: 45,
        category: "Gotowe Posiłki",
        isSavedMeal: true,
        isCustom: true,
        recipe: sm.recipe || '',
        description: sm.description || '',
        dietName: sm.dietName || '',
        items: sm.items || [],
        timestamp: sm.timestamp || Date.now()
      } as any;
    });

    const allLocalRaw = [
      ...mappedMeals,
      ...safeCustomProducts.map((p: any) => ({ ...p, isCustom: true })), 
      ...safeCommunityProducts.map((p: any) => ({ ...p, isCommunity: true })), 
      ...libBase
    ];
    return allLocalRaw;
  }, [safeSavedMeals, safeCustomProducts, safeCommunityProducts, libBase]);


 const openShortcutConfirmModal = (product: Product) => {
 Haptics.light();
 setShortcutToConfirm(product);
 setShortcutWeight("100");
 setIsShortcutConfirmModalOpen(true);
 };

 const handleShortcutConfirm = () => {
 if (shortcutToConfirm) {
 const weight = parseFloat(shortcutWeight) || 100;
 saveAsShortcut(shortcutToConfirm, weight);
 setIsShortcutConfirmModalOpen(false);
 setShortcutToConfirm(null);
 }
 };

 const saveAsShortcut = async (product: Product, weight: number = 100) => {
 if (!user) return;
 Haptics.impact();
 try {
 const calculatedCarbs = (product.carbs * weight) / 100;
 await addDoc(
 collection(
 db,
 "users",
 getEffectiveUid(user),
 "shortcuts",
 ),
 {
 name: `${getProductName(product, i18n.language)} (${weight}g)`,
 icon: "🥗",
 type: "meal",
 carbs: Number(calculatedCarbs.toFixed(1)),
 originalCarbs: product.carbs,
 weight: weight,
 createdAt: serverTimestamp(),
 },
 );
 toast.success(t('auto.plate_added_shortcut', { name: getProductName(product, i18n.language), weight, defaultValue: `Dodano ${getProductName(product, i18n.language)} (${weight}g) do skrótów!` }));
 } catch (e) {
 console.error("Error saving shortcut:", e);
 toast.error(i18n.t('auto.nie_udalo_sie_zapisac_skrotu', { defaultValue: i18n.t('auto.nie_udalo_sie_zapisac_skr', { defaultValue: "Nie udało się zapisać skrótu." }) }));
 }
 };

 const saveToCustomDb = async (product: Product) => {
 if (!user) return;
 try {
 const prodToSave = {
 name: getProductName(product, i18n.language),
 carbs: product.carbs,
 protein: product.protein || 0,
 fat: product.fat || 0,
 gi: typeof product.gi === "number" ? product.gi : 50,
 category: "Z Sieci",
 };
 await addDoc(
      collection(
        db,
        "users",
        getEffectiveUid(user),
        "customProducts",
      ),
 prodToSave,
 );
 await dbService.saveFoodProduct({ ...prodToSave, isCustom: true } as any);
 queryClient.invalidateQueries({ queryKey: ["customProducts"] });
 toast(i18n.t('auto.zapisano_do_wlasnych_posilkow', { defaultValue: i18n.t('auto.zapisano_do_wlasnych_posi', { defaultValue: "Zapisano do własnych posiłków." }) }));
 } catch (e) {
 console.error(e);
 toast.error(i18n.t('auto.blad_zapisu', { defaultValue: i18n.t('auto.blad_zapisu', { defaultValue: "Błąd zapisu." }) }));
 }
 };

 const publishToCommunity = async (product: Product) => {
 if (!user) return;
 try {
 await addDoc(
      collection(db, "communityProducts"),
 {
 name: getProductName(product, i18n.language),
 carbs: product.carbs,
 protein: product.protein || 0,
 fat: product.fat || 0,
 gi: typeof product.gi === "number" ? product.gi : 50,
 category: product.category || "Z Sieci",
 authorId: getEffectiveUid(user),
 createdAt: serverTimestamp(),
 },
 );
 queryClient.invalidateQueries({ queryKey: ["communityProducts"] });
 toast.success(
 t('auto.plate_published', { name: getProductName(product, i18n.language), defaultValue: `Udostępniono "${getProductName(product, i18n.language)}" społeczności GlikoControl!` }),
 );
 Haptics.success();
 } catch (e) {
 console.error("Error publishing to community:", e);
 toast.error(i18n.t('auto.wystapil_blad_podczas_udostepn', { defaultValue: i18n.t('auto.wystapil_blad_podczas_udo', { defaultValue: "Wystąpił błąd podczas udostępniania." }) }));
 }
 };

 const [isWeightModalOpen, setIsWeightModalOpen] = useState(false);
 const [isShortcutConfirmModalOpen, setIsShortcutConfirmModalOpen] =
 useState(false);
 const [shortcutWeight, setShortcutWeight] = useState("100");
 const [shortcutToConfirm, setShortcutToConfirm] = useState<Product | null>(
 null,
 );
 const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
 const [weightInput, setWeightInput] = useState("100");
 const [analysis, setAnalysis] = useState<string | null>(null);
 const [isAnalyzing, setIsAnalyzing] = useState(false);
 const [mealName, setMealName] = useState("");
 const [isSaveModalOpen, setIsSaveModalOpen] = useState(false);
 const [isMealSaved, setIsMealSaved] = useState(false);
 const saveMealToLibrary = () => { setIsSaveModalOpen(true); };
  const [expandedMeal, setExpandedMeal] = useState<{ meal: any; items: any[] } | null>(null);

 const now = new Date();
 const tzOffset = now.getTimezoneOffset() * 60000;
 const localISOTime = new Date(Date.now() - tzOffset)
 .toISOString()
 .slice(0, 16);
 const [entryTime, setEntryTime] = useState(localISOTime);
 const [cookingMethod, setCookingMethod] = useState<
 "raw" | "boiled" | "baked" | "fried" | "blended"
 >("raw");
 const [mergeCandidates, setMergeCandidates] = useState<any[] | null>(null);

 const openWeightModal = (product: Product) => {
 Haptics.light();
 setSelectedProduct(product);
 setWeightInput("100");
 setIsWeightModalOpen(true);
 };

 const handleWeightSubmit = () => {
 if (selectedProduct && weightInput) {
 Haptics.light();
 addToPlate(selectedProduct, parseFloat(weightInput));
 setIsWeightModalOpen(false);
 setSelectedProduct(null);
 setSearchTerm("");
 setOnlineResults([]);

 // Skrolujemy do góry by użytkownik widział dodany produkt na talerzu
 setTimeout(() => {
 scrollMainToTop("smooth");
 }, 50);
 }
 };

 const analyzeMeal = async () => {
    if (plate.length === 0) return;
    setIsAnalyzing(true);
    setAnalysis(null);
    try {
      const dietContext = settings?.activeDiet
        ? i18n.t('auto.uwaga_uzytkownik_przebywa', { defaultValue: "UWAGA: Użytkownik przebywa na diecie: {{var0}}. Koniecznie uwzględnij to podczas analizy i precyzuj jak bardzo ten zestaw do niej pasuje!", var0: settings.activeDiet })
        : "";
      const prompt = i18n.t('auto.jestes_zaawansowanym_asys', { defaultValue: "Jesteś asystentem żywieniowym w aplikacji GlikoControl. Przeanalizuj poniższy skład posiłku użytkownika:\n {{var0}}\n \n Wybrana obróbka termiczna całego posiłku: {{var1}}\n {{var2}}\n \n Zwróć szczegółową analizę w czytelnym formacie HTML (używaj <b>, <ul>, <li>, <br>, ale ZABRANIAM używania markdown, w szczególności gwiazdek).\n \n Uwzględnij:\n 1. <b>Szczegółowy Wpływ Składników i Obróbki</b>: Wytłumacz, jak obecność białek/tłuszczy oraz dodanie płynów wpływa na ładunek glikemiczny (ŁG). Przeanalizuj wpływ obróbki termicznej (np. gotowanie, smażenie, pieczenie, blendowanie) na wchłanianie i Indeks Glikemiczny (IG). Dodanie tłuszczu spowalnia trawienie (efekt pizzy), a blendowanie/rozgotowanie je przyspiesza.\n 2. <b>Profil Wchłaniania</b>: Oceń wypadkowy Indeks Glikemiczny (IG) oraz całkowity Ładunek Glikemiczny (ŁG) zestawu. Wskaż składniki, które mogą powodować późniejsze przedłużone uwalnianie glukozy.\n 3. <b>Dynamika Trawienia i Węglowodanów</b>: Opisz spodziewane tempo trawienia posiłku (szybkie vs wolne węglowodany, wpływ WBT). BEZWZGLĘDNY ZAKAZ: nie sugeruj dawek insuliny, jednostek leków ani procentowego podziału leku – użytkownik dobiera dawki osobiście według zaleceń lekarza diabetologa.\n 4. <b>Wskazówki</b>: Krótko (1 zdanie) na co zwrócić uwagę w profilu wchłaniania posiłku.\n \n Odpowiedź ma być konkretna, rzetelna i dostosowana do specyfiki użytych składników.", var0: JSON.stringify(plate.map((p) => ({ nazwa: getProductName(p, i18n.language), waga: p.weight, wegle: p.carbs, bialko: p.protein, tluszcz: p.fat, IG: p.gi }))), var1: cookingMethod === "raw" ? "Surowe / Brak" : cookingMethod === "boiled" ? "Gotowane" : cookingMethod === "baked" ? "Pieczone" : cookingMethod === "fried" ? i18n.t('auto.smazone', { defaultValue: "Smażone" }) : "Zblendowane", var2: dietContext });
      const result = await geminiService.generateContent(prompt);
      setAnalysis(result);
    } catch (e) {
      console.error(e);
      setAnalysis(i18n.t('auto.blad_analizy_ai', { defaultValue: "Błąd analizy AI." }));
    } finally {
      setIsAnalyzing(false);
    }
  };

  const saveMealSet = async () => {
    if (!user || !mealName || plate.length === 0) return;
    Haptics.medium();
    try {
      const totalWeight = plate.reduce((sum: number, item: any) => {
        const w = Number(item.weight);
        return sum + (Number.isFinite(w) && w > 0 ? w : 100);
      }, 0);
      const totalCarbs = plate.reduce((sum: number, item: any) => {
        const w = Number(item.weight);
        const factor = (Number.isFinite(w) && w > 0 ? w : 100) / 100;
        return sum + Number(item.carbs || 0) * factor;
      }, 0);
      const totalProtein = plate.reduce((sum: number, item: any) => {
        const w = Number(item.weight);
        const factor = (Number.isFinite(w) && w > 0 ? w : 100) / 100;
        return sum + Number(item.protein || 0) * factor;
      }, 0);
      const totalFat = plate.reduce((sum: number, item: any) => {
        const w = Number(item.weight);
        const factor = (Number.isFinite(w) && w > 0 ? w : 100) / 100;
        return sum + Number(item.fat || 0) * factor;
      }, 0);
      const weightedGI = totalCarbs > 0
        ? plate.reduce((sum: number, item: any) => {
            const w = Number(item.weight);
            const itemCarbs = Number(item.carbs || 0) * ((Number.isFinite(w) && w > 0 ? w : 100) / 100);
            return sum + Number(item.gi || 50) * itemCarbs;
          }, 0) / totalCarbs
        : 50;

      const normFactor = totalWeight > 0 ? 100 / totalWeight : 1;
      const carbsPer100g = Number((totalCarbs * normFactor).toFixed(1));
      const proteinPer100g = Number((totalProtein * normFactor).toFixed(1));
      const fatPer100g = Number((totalFat * normFactor).toFixed(1));
      const roundedGI = Number(weightedGI.toFixed(0));

      // Zapis jako szablon (pełna lista składników z wagami)
      await addDoc(
        collection(
          db,
          "users",
          getEffectiveUid(user),
          "savedMeals",
        ),
        {
          name: mealName,
          items: plate,
          cookingMethod: cookingMethod,
          timestamp: Date.now(),
        },
      );

      // Zapis jako pojedynczy produkt przeliczony na 100g do wyszukiwania we Własnych
      await addDoc(
        collection(
          db,
          "users",
          getEffectiveUid(user),
          "customProducts",
        ),
        {
          name: mealName,
          carbs: carbsPer100g,
          protein: proteinPer100g,
          fat: fatPer100g,
          gi: roundedGI,
          category: "Zestawy",
          isCustom: true
        }
      );

      await dbService.saveFoodProduct({
        id: `meal_set_${Date.now()}`,
        name: mealName,
        carbs: carbsPer100g,
        protein: proteinPer100g,
        fat: fatPer100g,
        gi: roundedGI,
        category: "Zestawy",
        isCustom: true
      });
      
      queryClient.invalidateQueries({ queryKey: ["customProducts"] });
      queryClient.invalidateQueries({ queryKey: ["savedMeals"] });
      
      setIsSaveModalOpen(false);
      setMealName("");
      Haptics.success();
      toast.success(i18n.t('auto.zestaw_zapisany', { defaultValue: "Zestaw zapisany!" }));
    } catch (e) {
      console.error(e);
      toast.error(i18n.t('auto.blad_zapisu', { defaultValue: "Błąd zapisu." }));
    }
  };

  const addSavedMeal = (meal: any) => {
    Haptics.light();
    addRecentProduct(meal);
    const rawList = meal.items && meal.items.length > 0 ? meal.items : [meal];
    const normalizedItems: PlateItem[] = rawList.map((item: any) => {
      const base = item.product ? { ...item.product, weight: item.weight || 100 } : item;
      return {
        ...base,
        name: base.name || base.namePl || base.nameEn || meal.name || 'Produkt',
        carbs: Number(base.carbs || 0),
        protein: Number(base.protein || 0),
        fat: Number(base.fat || 0),
        gi: Number(base.gi || 50),
        weight: Number(base.weight || 100),
        plateItemId: Math.random().toString(36).substring(2, 9) + Date.now().toString(36),
      };
    });
    setPlate((prev: PlateItem[]) => [...prev, ...normalizedItems]);
    if (meal.cookingMethod) {
      setCookingMethod(meal.cookingMethod);
    }
    toast.success(`Danie "${meal.name || 'Posiłek'}" wrzucone na Talerz!`, { icon: '🍽️' });
  };

  const updateWeight = (idx: number, weight: number) => {
    setPlate((prev: PlateItem[]) => {
      const newPlate = [...prev];
      if (newPlate[idx]) {
        newPlate[idx] = {
          ...newPlate[idx],
          weight,
        };
      }
      return newPlate;
    });
  };

  const addToPlate = (product: Product, weight: number = 100) => {
    addRecentProduct(product);
    const newItem: PlateItem = {
      ...product,
      name: product.name || product.namePl || product.nameEn || 'Produkt',
      carbs: Number(product.carbs || 0),
      protein: Number(product.protein || 0),
      fat: Number(product.fat || 0),
      gi: Number(product.gi || 50),
      weight: Number(weight || 100),
      plateItemId: Math.random().toString(36).substring(2, 9) + Date.now().toString(36),
    };
    setPlate((prev: PlateItem[]) => [...prev, newItem]);
    toast.success(`Dodano: ${getProductName(product, i18n.language)} (${weight}g)`, { icon: '🍽️' });
  };

  const removeFromPlate = (idx: number) => {
    Haptics.light();
    setPlate((prev: PlateItem[]) => prev.filter((_, i) => i !== idx));
  };

 const {
   rawCarbs, rawPolyols, rawProtein, rawFat, totalWeight, rawCals,
   totalCarbs, totalProtein, totalFat, totalCalsFromMacros, totalCals,
   totalWW, totalWBT, rawGL, avgGI, totalGL
 } = useMealPlateLogic(plate, cookingMethod);

 const [currentTime, setCurrentTime] = useState(Date.now());

 useEffect(() => {
   setCurrentTime(Date.now());
 }, [logs]);

 useEffect(() => {
 const timer = setInterval(() => setCurrentTime(Date.now()), 10000);
 return () => clearInterval(timer);
 }, []);

  const cumulativeAbsorption = useMemo(() => {
    return getCumulativeAbsorption(logs || [], currentTime);
  }, [logs, currentTime]);

  const activeMeal = useMemo(() => {
    if (!logs) return null;

    // Jeśli trwa wchłanianie posiłków, preferujemy najświeższy aktywny posiłek jako reprezentanta głównego
    const activeMealsList = Array.isArray(cumulativeAbsorption?.activeMeals) ? cumulativeAbsorption.activeMeals : [];
    if (cumulativeAbsorption?.isAbsorbing && activeMealsList.length > 0) {
      const sortedByLatest = [...activeMealsList].sort((a, b) => b.startTime - a.startTime);
      return sortedByLatest[0].log;
    }

    // Jeśli żaden posiłek się obecnie nie wchłania, a ustawienie pokazuje widżet – weź ostatni posiłek
    if (settings?.showMealWidget) {
      const meals = logs.filter((l) => l.type === "meal" || l.type === "carbs" || l.linkedMeal);
      if (meals.length > 0) {
        const sorted = [...meals].sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));
        return sorted[0];
      }
    }

    return null;
  }, [logs, cumulativeAbsorption, settings?.showMealWidget]);

  const activeBolus = useMemo(() => {
    if (!logs || !activeMeal) return null;

    if (activeMeal.type === "bolus" || (activeMeal.type as string) === "insulin") {
      return activeMeal;
    }

    const boluses = logs.filter(
      (l) => l.type === "bolus" || (l.type as string) === "insulin",
    );
    for (const b of boluses) {
      if (
        Math.abs((b.timestamp || 0) - (activeMeal.timestamp || 0)) <
        1000 * 60 * 30
      ) {
        return b;
      }
    }
    return null;
  }, [logs, activeMeal]);

  const activeChartData = useMemo(() => {
    const activeMeals = Array.isArray(cumulativeAbsorption?.activeMeals) ? cumulativeAbsorption.activeMeals : [];
    if (!cumulativeAbsorption?.isAbsorbing || activeMeals.length === 0) {
      return [];
    }

    const { earliestStartTime, latestEndTime, totalActiveWW, totalActiveWBT } = cumulativeAbsorption;

    // Pobierz wszystkie bolusy w oknie czasowym aktywnych posiłków
    const windowStart = earliestStartTime - 1000 * 60 * 60; // 1h przed pierwszym posiłkiem
    const windowEnd = latestEndTime;
    const relevantBoluses = (logs || []).filter(
      (l) => (l.type === "bolus" || (l.type as string) === "insulin") &&
             (l.timestamp || 0) >= windowStart - 1000 * 60 * 60 &&
             (l.timestamp || 0) <= windowEnd
    );
    const bgLogs = (logs || [])
      .filter((l) => l.type === "glucose")
      .sort((a, b) => b.timestamp - a.timestamp);

    const insulinProfile: Record<number, number> = {
      0: 0,
      0.5: 0.15,
      1.0: 0.35,
      1.5: 0.25,
      2.0: 0.15,
      2.5: 0.08,
      3.0: 0.02,
      3.5: 0.0,
      4.0: 0.0,
    };

    const data = [];
    const stepMs = 30 * 60 * 1000; // krok co 30 minut

    // Normalizacja krzywych dla każdego aktywnego posiłku (spójna skala gramów na 30 min jak w projectedChartData)
    const mealNorms = activeMeals.map((m) => {
      const mGi = Number((m.mSrc as any)?.gi) || 50;
      let tCarbSum = 0;
      let tWbtSum = 0;
      for (let h = 0; h <= m.durationH; h += 0.5) {
        tCarbSum += getCarbAbsorptionRate(h, m.durationH, mGi);
        tWbtSum += getWbtAbsorptionRate(h, m.durationH);
      }
      return { m, mGi, tCarbSum, tWbtSum };
    });

    // Zaczynamy 30 min przed pierwszym posiłkiem, a kończymy dokładnie na latestEndTime (+30m bufor)
    const startTimeMs = Math.floor((earliestStartTime - stepMs) / stepMs) * stepMs;
    const endTimeMs = Math.ceil((latestEndTime + stepMs / 2) / stepMs) * stepMs;

    for (let pointTime = startTimeMs; pointTime <= endTimeMs; pointTime += stepMs) {
      let totalMealImpact = 0;
      let totalInsImpact = 0;

      // 1. Wpływ wszystkich aktywnych posiłków w tym punkcie czasowym (w gramach ekwiwalentu / 30 min)
      for (const { m, mGi, tCarbSum, tWbtSum } of mealNorms) {
        const timeFromMealH = (pointTime - m.startTime) / (1000 * 60 * 60);
        if (timeFromMealH >= 0 && timeFromMealH <= m.durationH) {
          const carbGrams = tCarbSum > 0 ? (getCarbAbsorptionRate(timeFromMealH, m.durationH, mGi) / tCarbSum) * m.ww * 10 : 0;
          const wbtGrams = tWbtSum > 0 ? (getWbtAbsorptionRate(timeFromMealH, m.durationH) / tWbtSum) * m.wbt * 10 : 0;
          totalMealImpact += carbGrams + wbtGrams;
        }
      }

      // 2. Wpływ bolusów w tym punkcie czasowym
      for (const b of relevantBoluses) {
        const bVal = Number(b.value) || 0;
        const timeFromBolusH = (pointTime - (b.timestamp || 0)) / (1000 * 60 * 60);
        const step = Math.round(timeFromBolusH * 2) / 2;
        if (step >= 0 && step <= 4 && insulinProfile[step] !== undefined) {
          totalInsImpact += insulinProfile[step] * bVal;
        }
      }

      // 3. Najbliższy cukier w zasięgu 15 min (tylko dla punktów w czasie teraźniejszym/przeszłym)
      let Cukier = null;
      if (pointTime <= currentTime + 15 * 60000) {
        const closestBg = bgLogs.find(
          (l) => Math.abs(l.timestamp - pointTime) < 1000 * 60 * 15,
        );
        if (closestBg) {
          Cukier = Number(closestBg.value);
        }
      }

      const pointDate = new Date(pointTime);
      data.push({
        time: pointDate.toLocaleTimeString([], {
          hour: "2-digit",
          minute: "2-digit",
        }),
        Posiłek: Math.round(totalMealImpact * 10) / 10,
        Insulina: -Math.round(totalInsImpact * 10),
        Netto: Math.round((totalMealImpact - totalInsImpact * 10) * 10) / 10,
        Cukier,
        WW: totalActiveWW,
        WBT: totalActiveWBT,
      });
    }

    return data;
  }, [cumulativeAbsorption, logs, currentTime]);

 const projectedChartData = useMemo(() => {
 const totalWeightsWithGi = plate.filter(i => typeof i.gi === 'number').reduce((s, i) => s + i.weight, 0);
 const weightedGiSum = plate.filter(i => typeof i.gi === 'number').reduce((s, i) => s + (i.gi as number) * i.weight, 0);
 const averageGi = totalWeightsWithGi > 0 ? weightedGiSum / totalWeightsWithGi : 50;

 const data = [];
 const rules = (() => {
 try { return JSON.parse(localStorage.getItem('glikosense_medical_rules') || '{}'); } catch { return {}; }
 })();
 const pkFast = rules.pkParams?.fastCarbDuration || 1.5;
 const pkNormal = rules.pkParams?.normalCarbDuration || 3.0;
 const pkSlow = rules.pkParams?.slowCarbDuration || 5.0;

 const getCarbAbsorption = (t: number, gi: number) => {
 let multiplier = 1.0;
 if (gi > 70) multiplier = pkFast / 1.5;
 else if (gi < 50) multiplier = pkSlow / 5.0;
 else multiplier = pkNormal / 3.0;

 let peakT = (gi > 70 ? 0.75 : gi < 50 ? 1.5 : 1.0) * multiplier;
 let duration = 1.5 * multiplier;
 return Math.max(0, 1 - Math.pow((t - peakT) / duration, 2));
 };

 const getWbtAbsorption = (t: number) => {
 let multiplier = pkSlow / 5.0;
 let adjT = t / multiplier;
 if (adjT < 1) return 0;
 if (adjT < 3) return (adjT - 1) * 0.5;
 return Math.max(0, 1 - (adjT - 3) * 0.5);
 };

 const startTime = new Date(entryTime).getTime();

 let maxChartHoursPlate = 2;
 const maxCarbMultiplierPlate = averageGi > 70 ? pkFast / 1.5 : averageGi < 50 ? pkSlow / 5.0 : pkNormal / 3.0;
 const maxCarbPeakPlate = averageGi > 70 ? 0.75 : averageGi < 50 ? 1.5 : 1.0;
 const maxCarbTimePlate = totalWW > 0 ? (maxCarbPeakPlate + 1.5) * maxCarbMultiplierPlate : 0;
 const maxWbtTimePlate = totalWBT > 0 ? 5 * (pkSlow / 5.0) : 0;
 maxChartHoursPlate = Math.max(maxCarbTimePlate, maxWbtTimePlate, 2);
 maxChartHoursPlate = Math.ceil(maxChartHoursPlate * 2) / 2;
 if (maxChartHoursPlate > 8) maxChartHoursPlate = 8;

 for (let currentHr = 0; currentHr <= maxChartHoursPlate; currentHr += 0.5) {
 let tCarbProfile = 0;
 for (let step = 0; step <= 8; step += 0.5) {
 tCarbProfile += getCarbAbsorption(step, averageGi);
 }
 let tWbtProfile = 0;
 for (let step = 0; step <= 8; step += 0.5) {
 tWbtProfile += getWbtAbsorption(step);
 }

 let c = tCarbProfile > 0 ? (getCarbAbsorption(currentHr, averageGi) / tCarbProfile) * totalWW : 0;
 let w = tWbtProfile > 0 ? (getWbtAbsorption(currentHr) / tWbtProfile) * totalWBT : 0;

 const chartTime = new Date(startTime + currentHr * 60 * 60 * 1000);

 data.push({
 time: chartTime.toLocaleTimeString([], {
 hour: "2-digit",
 minute: "2-digit",
 }),
 Posiłek: Math.round((c + w) * 10),
 WW: totalWW,
 WBT: totalWBT,
 });
 }

 return data;
 }, [plate, totalWW, totalWBT, entryTime]);

  const prepareToLogMeal = () => {
    if (!plate || plate.length === 0) {
      toast.error(t('meal.plate_empty', { defaultValue: 'Talerz jest pusty! Dodaj najpierw składniki.' }));
      return;
    }

    requireParentalAuth(settings, 'canAddMeals', {
      title: t('auto.plate_meal_auth_title', { defaultValue: 'Dodawanie Posiłku 🍲' }),
      description: t('auto.plate_meal_auth_desc', { defaultValue: 'Zapisywanie posiłków zostało zablokowane przez Opiekuna. Podaj PIN rodzica, aby zatwierdzić.' }),
      onSuccess: () => {
        const entryTimestamp = new Date(entryTime).getTime();
        const timeLimit = 3 * 60 * 60 * 1000;
        const rawCandidates = (logs || []).filter(l => {
          if (!l) return false;
          const isEligibleType = l.type === "bolus" || l.type === "meal" || (l.type as string) === "carbs";
          if (!isEligibleType) return false;

          const logTime = Number(l.timestamp || 0);
          if (Math.abs(logTime - entryTimestamp) >= timeLimit) return false;

          // Nie łącz z wpisami, które mają już skomponowany talerz składników
          const hasItems = (l.items && l.items.length > 0) || (l.linkedMeal?.items && l.linkedMeal.items.length > 0);
          if (hasItems) return false;

          // Musi zawierać węglowodany
          const hasCarbs = ((l as any).carbs > 0 || l.value > 0 || (l.linkedMeal?.carbs || 0) > 0);
          return hasCarbs;
        }).sort((a, b) => Number(b.timestamp || 0) - Number(a.timestamp || 0));

        // Grupuj osobny bolus i posiłek z tej samej minuty w jeden wpis na liście scalania
        const usedIds = new Set<string>();
        const candidates: any[] = [];
        for (let i = 0; i < rawCandidates.length; i++) {
          const item = rawCandidates[i];
          const itemId = item.id || item.nsId || (item as any)._id || `idx-${i}`;
          if (usedIds.has(itemId)) continue;
          const itemMin = Math.floor(Number(item.timestamp || 0) / 60_000);

          if (item.type === "bolus") {
            const matchMeal = rawCandidates.find((m, j) => {
              if (j === i) return false;
              const mId = m.id || m.nsId || (m as any)._id || `idx-${j}`;
              return !usedIds.has(mId) && (m.type === "meal" || (m.type as string) === "carbs") && Math.floor(Number(m.timestamp || 0) / 60_000) === itemMin;
            });
            if (matchMeal) {
              const mId = matchMeal.id || matchMeal.nsId || (matchMeal as any)._id;
              if (mId) usedIds.add(mId);
              const mealCarbs = Number((matchMeal as any).carbs || matchMeal.value || 0);
              candidates.push({
                ...item,
                pairedMealId: mId,
                linkedMeal: {
                  ...(item.linkedMeal || {}),
                  carbs: item.linkedMeal?.carbs || mealCarbs,
                },
              });
            } else {
              candidates.push(item);
            }
            usedIds.add(itemId);
          } else {
            const matchBolus = rawCandidates.find((b, j) => {
              if (j === i) return false;
              const bId = b.id || b.nsId || (b as any)._id || `idx-${j}`;
              return !usedIds.has(bId) && b.type === "bolus" && Math.floor(Number(b.timestamp || 0) / 60_000) === itemMin;
            });
            if (matchBolus) {
              const bId = matchBolus.id || matchBolus.nsId || (matchBolus as any)._id;
              if (bId) usedIds.add(bId);
              const mealCarbs = Number((item as any).carbs || item.value || 0);
              candidates.push({
                ...matchBolus,
                pairedMealId: item.id || item.nsId || (item as any)._id,
                linkedMeal: {
                  ...(matchBolus.linkedMeal || {}),
                  carbs: matchBolus.linkedMeal?.carbs || mealCarbs,
                },
              });
            } else {
              candidates.push(item);
            }
            usedIds.add(itemId);
          }
        }

        if (candidates.length > 0) {
          setMergeCandidates(candidates);
        } else {
          handleLogMeal();
        }
      }
    });
  };

  const handleMergeMeal = async (logIdOrNsId: string) => {
    if (!plate || plate.length === 0) return;
    Haptics.medium();
    
    try {
      const logToMerge = (logs || []).find(l => 
        (l.id && l.id === logIdOrNsId) || 
        (l.nsId && l.nsId === logIdOrNsId) || 
        ((l as any)._id && (l as any)._id === logIdOrNsId)
      );
      if (!logToMerge) {
        await handleLogMeal();
        return;
      }

      const plateLabel = plate.map((i) => i.name).join(", ");
      const isBolus = logToMerge.type === "bolus";
      const updates: any = {
        name: plateLabel,
        description: plateLabel,
        items: plate,
        polyols: rawPolyols,
        protein: totalProtein,
        fat: totalFat,
        calories: Math.round(totalCalsFromMacros),
        timestamp: logToMerge.timestamp || new Date(entryTime).getTime(),
      };
      
      const candidateObj = (mergeCandidates || []).find((c: any) => (c.id || c.nsId || c._id) === logIdOrNsId) as any;
      const targetMin = Math.floor(Number(logToMerge.timestamp || 0) / 60_000);
      const pairedMeal = candidateObj?.pairedMealId
        ? (logs || []).find(l => (l.id || l.nsId || (l as any)._id) === candidateObj.pairedMealId)
        : (isBolus ? (logs || []).find(l =>
            (l.type === "meal" || (l.type as string) === "carbs") &&
            Math.floor(Number(l.timestamp || 0) / 60_000) === targetMin &&
            !(l.items && l.items.length > 0)
          ) : undefined);

      if (isBolus) {
        updates.linkedMeal = {
          ...(logToMerge.linkedMeal || {}),
          polyols: rawPolyols,
          protein: totalProtein,
          fat: totalFat,
          name: plate.map((i) => i.name).join(", "),
          items: plate,
          calories: Math.round(totalCalsFromMacros),
        };
        // Preserve pump carbs (including from paired same-minute meal entry) if available, otherwise use plate carbs
        updates.linkedMeal.carbs =
          logToMerge.linkedMeal?.carbs ||
          Number(pairedMeal?.value || (pairedMeal as any)?.carbs || 0) ||
          totalCarbs;
      } else {
        updates.value = logToMerge.value || totalCarbs;
        updates.polyols = rawPolyols;
        updates.protein = totalProtein;
        updates.fat = totalFat;
        updates.calories = Math.round(totalCalsFromMacros);
        updates.type = "meal"; // Safety
      }

      const effectiveLogId = logToMerge.id || logToMerge.nsId || (logToMerge as any)._id;
      if (!effectiveLogId) throw new Error("Brak prawidłowego ID wpisu.");

      const mergedData = { ...logToMerge, id: effectiveLogId, ...updates, userModified: true };
      
      // Natychmiast aktualizujemy stan w Zustand oraz IndexedDB
      useLogsStore.getState().updateLog(effectiveLogId, mergedData);
      await dbService.saveLog(mergedData);
      window.dispatchEvent(new CustomEvent('localLogUpdate', { detail: { id: effectiveLogId, updates: mergedData } }));

      // Asynchroniczny zapis do Firestore
      const uid = getEffectiveUid(user);
      if (uid) {
        const logRef = doc(db, "users", uid, "logs", effectiveLogId);
        setDoc(logRef, mergedData, { merge: true }).catch(err => {
          console.warn("Firestore setDoc merge warning:", err);
        });
      }

      // Jeśli w tej samej minucie istniał osobny wpis posiłku (z pary bolus + posiłek), oznaczamy go jako scalony z bolusem,
      // aby nie tworzył duplikatu w Historii, Strumieniu Dnia ani w obliczeniach COB (także po resync z Nightscout)
      if (pairedMeal) {
        const pairedId = pairedMeal.id || pairedMeal.nsId || (pairedMeal as any)._id;
        if (pairedId && pairedId !== effectiveLogId) {
          const pairedUpdates = {
            ...pairedMeal,
            id: pairedId,
            mergedIntoBolusId: effectiveLogId,
            userModified: true,
          };
          useLogsStore.getState().updateLog(pairedId, pairedUpdates);
          await dbService.saveLog(pairedUpdates);
          window.dispatchEvent(new CustomEvent('localLogUpdate', { detail: { id: pairedId, updates: pairedUpdates } }));
          if (uid) {
            setDoc(doc(db, "users", uid, "logs", pairedId), pairedUpdates, { merge: true }).catch(() => {});
          }
        }
      }
      
      setPlate([]);
      setMergeCandidates(null);
      Haptics.success();
      toast.success(i18n.t('auto.polaczono_z_wpisem_z_pompy', { defaultValue: "Połączono z wpisem z pompy! 🍽️" }));
    } catch (e: any) { 
      console.error(e); 
      toast.error(i18n.t('auto.blad_scalania', { defaultValue: "Błąd scalania:" }) + " " + e.message); 
      Haptics.error(); 
    }
  };

  const handleLogMeal = async () => {
    if (!plate || plate.length === 0) return;
    Haptics.medium();
    try {
      const plateLabel = plate.map((i) => i.name).join(", ");
      const payload: any = {
        type: "meal",
        name: plateLabel,
        value: totalCarbs,
        carbs: totalCarbs,
        polyols: rawPolyols,
        protein: totalProtein,
        fat: totalFat,
        calories: Math.round(totalCalsFromMacros),
        timestamp: new Date(entryTime).getTime(),
        description: plateLabel,
        items: plate,
        createdAt: Date.now()
      };

      const uid = getEffectiveUid(user);
      let assignedId = `meal_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;

      if (uid) {
        try {
          const docRef = await addDoc(
            collection(
              db,
              "users",
              uid,
              "logs",
            ),
            payload,
          );
          if (docRef && docRef.id) {
            assignedId = docRef.id;
          }
        } catch (cloudErr) {
          console.warn("Firestore offline/failed, using generated ID:", cloudErr);
        }
      }

      const completePayload = { ...payload, id: assignedId };
      useLogsStore.getState().addLog(completePayload);
      await dbService.saveLog(completePayload);
      window.dispatchEvent(new CustomEvent("localLogAdd", { detail: completePayload }));
      
      setPlate([]);
      setMergeCandidates(null);
      Haptics.success();
      toast.success(t('meal.saved_successfully', { defaultValue: 'Posiłek zapisany w dzienniku! 🍽️' }));
    } catch (e: any) { 
      console.error(e); 
      toast.error(i18n.t('auto.blad_scalania', { defaultValue: "Błąd zapisu posiłku: " }) + e.message); 
      Haptics.error(); 
    }
  };


  const lastCameraTriggerRef = useRef<number>(0);

  const startCameraAnalysis = () => {
    const now = Date.now();
    if (now - lastGlobalCameraTrigger < 2500 || now - lastCameraTriggerRef.current < 2500) return; // Zapobiega wielokrotnym wibracjom i wywołaniom
    lastGlobalCameraTrigger = now;
    lastCameraTriggerRef.current = now;
    Haptics.light();
    setShowCameraModeModal(true);
  };

  useEffect(() => {
    const checkAndTriggerCam = () => {
      const initAct = useAppStore.getState().initialAction;
      if (initAct === 'open_camera_vision' || initAct === 'ai_camera') {
        useAppStore.getState().setInitialAction(null);
        startCameraAnalysis();
      }
    };

    checkAndTriggerCam();

    const handleOpenCam = () => {
      startCameraAnalysis();
    };
    window.addEventListener('open_meal_camera', handleOpenCam);

    return () => {
      window.removeEventListener('open_meal_camera', handleOpenCam);
    };
  }, []);

  const runPlateVisionAnalysis = async (dataUrl: string) => {
    setIsAnalyzing(true);
    setSearchError("");
    useAppStore.getState().startAiScan({
      mode: 'plate',
      imagePreview: dataUrl,
      title: i18n.t('camera.scanning_plate_title', { defaultValue: 'Analizuję Twój talerz' }),
      subtitle: i18n.t('camera.scanning_plate_subtitle', { defaultValue: 'Rozpoznawanie potrawy i szacowanie makroskładników...' })
    });
    try {
      const result = await geminiService.analyzeMeal(dataUrl, settings);
      addRecentAiScan({
        id: `plate_${Date.now()}`,
        source: 'plate',
        photo: dataUrl,
        result,
        timestamp: Date.now()
      });
      Haptics.success();

      const openPlateResult = () => {
        setAiMealPhoto(dataUrl);
        setAiMealResult(result);
        setShowAiMealModal(true);
      };

      if (useAppStore.getState().aiScanState.isMinimized) {
        useAppStore.getState().completeAiScan({
          title: i18n.t('camera.plate_ready_title', { defaultValue: 'Analiza posiłku gotowa' }),
          subtitle: i18n.t('camera.pull_up_results', { defaultValue: 'Pociągnij w górę, aby otworzyć kartę wyników' }),
          onOpenResult: openPlateResult
        });
      } else {
        useAppStore.getState().stopAiScan();
        openPlateResult();
      }
    } catch (err) {
      console.error("Camera vision analysis:", err);
      useAppStore.getState().stopAiScan();
      setSearchError(i18n.t('auto.blad_analizy_zdjecia_sprobuj_p', { defaultValue: "Błąd analizy zdjęcia posiłku." }));
    } finally {
      if (!useAppStore.getState().aiScanState.isCompleted) {
        useAppStore.getState().stopAiScan();
      }
      setIsAnalyzing(false);
    }
  };

  const startPlateCameraAnalysis = () => {
    setPendingPhotoMode('plate');
  };

  const handleConfirmAiMeal = (finalResult: AiMealResult) => {
    let htmlAnalysis = "";
    if (finalResult.analysis) {
      htmlAnalysis += `<div>${finalResult.analysis}</div>`;
    }
    if (finalResult.glycemicImpact) {
      htmlAnalysis += `<div style="margin-top: 10px; padding-top: 8px; border-top: 1px solid rgba(255,255,255,0.1);"><b>⚡ ${i18n.t('auto.przewidywany_wplyw_na_cukier', { defaultValue: 'Wpływ na glikemię' })}:</b> ${finalResult.glycemicImpact}</div>`;
    }
    if (finalResult.balanceAdvice) {
      htmlAnalysis += `<div style="margin-top: 6px;"><b>💡 ${i18n.t('auto.wskazowka_bilansowania', { defaultValue: 'Wskazówka bilansowania' })}:</b> ${finalResult.balanceAdvice}</div>`;
    }
    setAnalysis(htmlAnalysis);

    if (finalResult.mealName) {
      setMealName(finalResult.mealName);
    }

    if (finalResult.ingredients && Array.isArray(finalResult.ingredients) && finalResult.ingredients.length > 0) {
      const itemsToAdd: PlateItem[] = finalResult.ingredients.map((ing: any, idx: number) => {
        const ingWeight = ing.weight && ing.weight > 0 ? ing.weight : 100;
        const carbs100 = ing.carbsPer100g !== undefined ? ing.carbsPer100g : (ing.carbs ? ((ing.carbs / ingWeight) * 100) : 0);
        const prot100 = ing.proteinPer100g !== undefined ? ing.proteinPer100g : (ing.protein ? ((ing.protein / ingWeight) * 100) : 0);
        const fat100 = ing.fatPer100g !== undefined ? ing.fatPer100g : (ing.fat ? ((ing.fat / ingWeight) * 100) : 0);
        return {
          id: `ai_ing_${Date.now()}_${idx}`,
          name: ing.name || t('auto.plate_ingredient_n', { n: idx + 1, defaultValue: `Składnik ${idx + 1}` }),
          carbs: Number(Number(carbs100).toFixed(1)),
          protein: Number(Number(prot100).toFixed(1)),
          fat: Number(Number(fat100).toFixed(1)),
          fiber: ing.fiberPer100g !== undefined ? Number(ing.fiberPer100g) : (ing.fiber ? Number(ing.fiber) : 0),
          gi: ing.ig || finalResult.ig || 50,
          weight: ingWeight,
          category: "AI Wizja",
        };
      });

      setPlate((prev) => [...prev, ...itemsToAdd]);
      toast.success(
        finalResult.mealName 
          ? t('auto.plate_ai_added_named', { name: finalResult.mealName, count: itemsToAdd.length, defaultValue: `Dodano na talerz: ${finalResult.mealName} (${itemsToAdd.length} składników)` })
          : t('auto.plate_ai_added_count', { count: itemsToAdd.length, defaultValue: `Wykryto i dodano ${itemsToAdd.length} składników posiłku!` }),
        { icon: '🍽️', duration: 4000 }
      );
    } else {
      const estimatedWeight = finalResult.weight && finalResult.weight > 0 ? finalResult.weight : 100;
      const p: PlateItem = {
        id: `ai_${Date.now()}`,
        name: finalResult.mealName || i18n.t('auto.posilek_ai', { defaultValue: "Posiłek AI" }),
        carbs: Number((((finalResult.carbs || 0) / estimatedWeight) * 100).toFixed(1)),
        protein: Number((((finalResult.protein || 0) / estimatedWeight) * 100).toFixed(1)),
        fat: Number((((finalResult.fat || 0) / estimatedWeight) * 100).toFixed(1)),
        gi: finalResult.ig || 50,
        weight: estimatedWeight,
        category: "AI Wizja",
      };
      setPlate((prev) => [...prev, p]);
      toast.success(`Dodano: ${p.name} na talerz!`, { icon: '🍽️' });
    }

    setShowAiMealModal(false);
  };

  const runMenuVisionAnalysis = async (dataUrl: string) => {
    setIsAnalyzing(true);
    setSearchError("");
    useAppStore.getState().startAiScan({
      mode: 'menu',
      imagePreview: dataUrl,
      title: i18n.t('camera.scanning_menu_title', { defaultValue: 'Analizuję kartę dań' }),
      subtitle: i18n.t('camera.scanning_menu_subtitle', { defaultValue: 'Odczytywanie pozycji menu i dopasowanie do diety...' })
    });
    try {
      const result = await geminiService.analyzeRestaurantMenu(dataUrl, settings);

      if (result && Array.isArray(result.menuItems) && result.menuItems.length > 0) {
        addRecentAiScan({
          id: `menu_${Date.now()}`,
          source: 'menu',
          photo: dataUrl,
          result,
          timestamp: Date.now()
        });
        Haptics.success();

        const openMenuResult = () => {
          setRestaurantMenuResult(result);
          setShowRestaurantMenuModal(true);
          toast.success(i18n.t('menu_advisor.detected_success', {
            count: result.menuItems.length,
            defaultValue: `Rozpoznano ${result.menuItems.length} dań z karty menu!`
          }));
        };

        if (useAppStore.getState().aiScanState.isMinimized) {
          useAppStore.getState().completeAiScan({
            title: i18n.t('camera.menu_ready_title', { defaultValue: 'Karta dań gotowa' }),
            subtitle: i18n.t('camera.pull_up_results', { defaultValue: 'Pociągnij w górę, aby otworzyć kartę wyników' }),
            onOpenResult: openMenuResult
          });
        } else {
          useAppStore.getState().stopAiScan();
          openMenuResult();
        }
      } else {
        useAppStore.getState().stopAiScan();
        toast.error(i18n.t('menu_advisor.no_dishes_found', { defaultValue: 'Nie udało się rozpoznać dań z tego zdjęcia menu. Spróbuj zrobić wyraźniejsze ujęcie.' }));
      }
    } catch (err) {
      console.error("Menu vision analysis error:", err);
      useAppStore.getState().stopAiScan();
      toast.error(i18n.t('menu_advisor.err_analysis', { defaultValue: 'Błąd analizy karty menu. Spróbuj ponownie.' }));
    } finally {
      if (!useAppStore.getState().aiScanState.isCompleted) {
        useAppStore.getState().stopAiScan();
      }
      setIsAnalyzing(false);
    }
  };

  const startRestaurantMenuCameraAnalysis = () => {
    setPendingPhotoMode('menu');
  };

  const processLabelImageDataUrl = async (dataUrl: string) => {
    setIsAnalyzingLabel(true);
    useAppStore.getState().startAiScan({
      mode: 'label',
      imagePreview: dataUrl,
      title: t('camera.scanning_label_title', { defaultValue: 'Odczyt etykiety odżywczej' }),
      subtitle: t('camera.scanning_label_subtitle', { defaultValue: 'Przetwarzanie tabeli makroskładników na 100g...' })
    });
    try {
      const result = await geminiService.analyzeNutritionLabel(dataUrl);
      const product: Product = {
        id: `scan_${unrecognizedBarcode || Date.now()}`,
        name: result.name || 'Rozpoznany Produkt (AI)',
        namePl: result.name || 'Rozpoznany Produkt (AI)',
        nameEn: result.name || 'Recognized Product (AI)',
        carbs: result.carbs || 0,
        protein: result.protein || 0,
        fat: result.fat || 0,
        gi: result.gi || 50,
        category: 'Skanowane',
        barcode: unrecognizedBarcode || '',
        isCustom: true
      };
      if (unrecognizedBarcode) {
        dbService.saveFoodProduct(product).catch(() => {});
      }
      addRecentAiScan({
        id: `label_${Date.now()}`,
        source: 'label',
        photo: dataUrl,
        result: product,
        timestamp: Date.now()
      });
      Haptics.success();

      const openLabelResult = () => {
        setUnrecognizedBarcode(null);
        openWeightModal(product);
      };

      if (useAppStore.getState().aiScanState.isMinimized) {
        useAppStore.getState().completeAiScan({
          title: t('camera.label_ready_title', { defaultValue: 'Etykieta odczytana' }),
          subtitle: t('camera.pull_up_results', { defaultValue: 'Pociągnij w górę, aby otworzyć kartę wyników' }),
          onOpenResult: openLabelResult
        });
      } else {
        useAppStore.getState().stopAiScan();
        openLabelResult();
      }
    } catch (err) {
      console.error('Label vision analysis error:', err);
      useAppStore.getState().stopAiScan();
      toast.error(t('auto.blad_ai_podczas_odczytu_etyk', { defaultValue: 'Błąd AI podczas odczytu etykiety' }));
    } finally {
      if (!useAppStore.getState().aiScanState.isCompleted) {
        useAppStore.getState().stopAiScan();
      }
      setIsAnalyzingLabel(false);
    }
  };

  const startLabelCameraAnalysis = () => {
    setSearchError('');
    setPendingPhotoMode('label');
  };

  const runAnalysisForMode = (mode: 'plate' | 'menu' | 'label', dataUrl: string) => {
    if (mode === 'plate') return runPlateVisionAnalysis(dataUrl);
    if (mode === 'menu') return runMenuVisionAnalysis(dataUrl);
    return processLabelImageDataUrl(dataUrl);
  };

  const handlePhotoSourceChoice = async (chosenSource: 'camera' | 'gallery') => {
    const mode = pendingPhotoMode;
    setPendingPhotoMode(null);
    if (!mode) return;

    const quality = mode === 'plate' ? 75 : 80;
    const size = mode === 'plate' ? 1024 : 1280;

    try {
      const image = await CapCamera.getPhoto({
        quality,
        width: size,
        height: size,
        allowEditing: false,
        resultType: CameraResultType.DataUrl,
        source: chosenSource === 'camera' ? CameraSource.Camera : CameraSource.Photos,
      });

      if (image.dataUrl) {
        await runAnalysisForMode(mode, image.dataUrl);
      }
    } catch (e: any) {
      const msg = String(e?.message || e || '').toLowerCase();
      if (msg.includes('cancel')) return;
      if (chosenSource === 'gallery' && hiddenPhotoInputRef.current) {
        hiddenPhotoInputRef.current.dataset.mode = mode;
        hiddenPhotoInputRef.current.click();
        return;
      }
      console.error('Camera/Gallery capture failed:', e);
    }
  };

  const handleHiddenFileInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    const mode = (e.target.dataset.mode as 'plate' | 'menu' | 'label') || 'plate';
    e.target.value = '';
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        runAnalysisForMode(mode, reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSelectCameraMode = (selectedMode: 'plate' | 'menu' | 'label' | 'barcode') => {
    setShowCameraModeModal(false);
    if (selectedMode === 'plate') {
      startPlateCameraAnalysis();
    } else if (selectedMode === 'menu') {
      startRestaurantMenuCameraAnalysis();
    } else if (selectedMode === 'label') {
      startLabelCameraAnalysis();
    } else if (selectedMode === 'barcode') {
      setIsScannerOpen(true);
    }
  };

  const handleSelectRestaurantDish = (dish: MenuItemAnalysis) => {
    const weight = dish.estimatedWeight || 350;
    const carbsPer100 = Number((((dish.carbs || 0) / weight) * 100).toFixed(1));
    const protPer100 = Number((((dish.protein || 0) / weight) * 100).toFixed(1));
    const fatPer100 = Number((((dish.fat || 0) / weight) * 100).toFixed(1));
    
    const newItem: PlateItem = {
      id: `menu_${Date.now()}`,
      name: dish.name,
      carbs: carbsPer100,
      protein: protPer100,
      fat: fatPer100,
      gi: dish.ig || 50,
      weight: weight,
      category: dish.category || 'Menu restauracji',
    };

    setPlate(prev => [...prev, newItem]);
    setShowRestaurantMenuModal(false);
    toast.success(`Dodano: ${dish.name} (+${dish.carbs}g W)`);
  };

  const handleResumeAiScan = (scan: SavedAiMealScan) => {
    const src = scan.source || 'plate';
    if (src === 'menu') {
      setRestaurantMenuResult(scan.result);
      setShowRestaurantMenuModal(true);
    } else if (src === 'label' || src === 'barcode') {
      openWeightModal(scan.result);
    } else {
      setAiMealPhoto(scan.photo);
      setAiMealResult(scan.result);
      setShowAiMealModal(true);
    }
  };

 const startScanner = () => {
 setIsScannerOpen(true);
 };

 return (
 <motion.div
 initial={{ opacity: 0 }}
 animate={{ opacity: 1 }}
 className="space-y-6 pb-64"
 >
 { (mode === "plate" || mode === "both") && (
 <>
        <div className="flex items-center justify-between mb-2 px-2">
          <h1 className="text-3xl font-black tracking-tight dark:text-white">
            {t('auto.talerz', { defaultValue: "Centrum Żywieniowe" })}
          </h1>
          <div className="flex items-center gap-2">
            {(aiMealResult || lastAiMealScan) && (
              <button
                type="button"
                onClick={() => { 
                  Haptics.light(); 
                  if (!aiMealResult && lastAiMealScan) {
                    setAiMealPhoto(lastAiMealScan.photo);
                    setAiMealResult(lastAiMealScan.result);
                  }
                  setShowAiMealModal(true); 
                }}
                className="px-3 h-12 rounded-2xl bg-indigo-500/10 hover:bg-indigo-500/20 text-indigo-600 dark:text-indigo-400 border border-indigo-500/20 shadow-sm flex items-center gap-1.5 text-xs font-black uppercase tracking-wider transition-all active:scale-95 shrink-0 cursor-pointer"
                title="Popraw ostatnią analizę potrawy ze zdjęcia AI"
              >
                <Sparkles size={16} className="text-indigo-500 animate-pulse" />
                <span className="hidden sm:inline">Popraw AI</span>
              </button>
            )}
            <button
              type="button"
              onClick={startCameraAnalysis}
              className="w-12 h-12 rounded-2xl bg-slate-100 dark:bg-slate-900 shadow-xs flex items-center justify-center text-slate-500 hover:text-accent-500 transition-all active:scale-95 shrink-0 cursor-pointer"
            >
              <Camera size={24} />
            </button>
          </div>
        </div>

        {/* Rozwijany baner ostatnio przeanalizowanych skanów (ukryty gdy pusty talerz ma własny kafelek Bento) */}
        {!((mode === "plate" || mode === "both") && (!plate || plate.length === 0)) && (
          <RecentAiScansBanner onResumeScan={handleResumeAiScan} />
        )}
 </>
 )}

 <MealPlateModals
 labelFileInputRef={labelFileInputRef} setIsAnalyzingLabel={setIsAnalyzingLabel}
 onProcessLabelImage={processLabelImageDataUrl} onScanLabel={startLabelCameraAnalysis}
 unrecognizedBarcode={unrecognizedBarcode} setUnrecognizedBarcode={setUnrecognizedBarcode}
 openWeightModal={openWeightModal} isAnalyzingLabel={isAnalyzingLabel}
 isScannerOpen={isScannerOpen} handleCloseScanner={handleCloseScanner}
 scannerRef={scannerRef} customProducts={qCustomProducts} setIsSearching={setIsSearching}
 isWeightModalOpen={isWeightModalOpen} setIsWeightModalOpen={setIsWeightModalOpen}
 selectedProduct={selectedProduct} weightInput={weightInput} setWeightInput={setWeightInput}
 handleWeightSubmit={handleWeightSubmit} isShortcutConfirmModalOpen={isShortcutConfirmModalOpen}
 shortcutToConfirm={shortcutToConfirm} setIsShortcutConfirmModalOpen={setIsShortcutConfirmModalOpen}
 shortcutWeight={shortcutWeight} setShortcutWeight={setShortcutWeight}
 handleShortcutConfirm={handleShortcutConfirm} isSaveModalOpen={isSaveModalOpen}
 setIsSaveModalOpen={setIsSaveModalOpen} mealName={mealName} setMealName={setMealName}
 saveMealSet={saveMealSet} expandedMeal={expandedMeal} setExpandedMeal={setExpandedMeal}
 plate={plate} setPlate={setPlate} setCookingMethod={setCookingMethod}
 mergeCandidates={mergeCandidates} handleMergeMeal={handleMergeMeal}
 handleLogMeal={handleLogMeal} setMergeCandidates={setMergeCandidates}
 getProductName={getProductName} setIsScannerOpen={setIsScannerOpen}
 />

 <CameraModeModal
   isOpen={showCameraModeModal}
   onClose={() => setShowCameraModeModal(false)}
   onSelectMode={handleSelectCameraMode}
   onResumeLastScan={() => {
     if (lastAiMealScan) {
       setAiMealPhoto(lastAiMealScan.photo);
       setAiMealResult(lastAiMealScan.result);
       setShowAiMealModal(true);
     }
   }}
   onResumeScan={handleResumeAiScan}
   activeDiet={settings?.activeDiet || null}
 />

 <PhotoSourceSheet
   isOpen={pendingPhotoMode !== null}
   title={
     pendingPhotoMode === 'menu'
       ? i18n.t('camera.mode_menu_title', { defaultValue: 'Karta dań i Menu' })
       : pendingPhotoMode === 'label'
         ? i18n.t('camera.mode_label_title', { defaultValue: 'Etykieta odżywcza' })
         : i18n.t('camera.mode_plate_title', { defaultValue: 'Danie na talerzu' })
   }
   onClose={() => setPendingPhotoMode(null)}
   onSelectSource={handlePhotoSourceChoice}
 />

 <input
   ref={hiddenPhotoInputRef}
   type="file"
   accept="image/*"
   className="hidden"
   onChange={handleHiddenFileInputChange}
 />

 <RestaurantMenuModal
   isOpen={showRestaurantMenuModal}
   onClose={() => setShowRestaurantMenuModal(false)}
   result={restaurantMenuResult}
   onSelectDish={handleSelectRestaurantDish}
   activeDiet={settings?.activeDiet || null}
 />

 <AiMealVerificationModal
   isOpen={showAiMealModal}
   onClose={() => setShowAiMealModal(false)}
   imagePreview={aiMealPhoto}
   initialResult={aiMealResult}
   onConfirm={handleConfirmAiMeal}
   onRetakePhoto={() => {
     setShowAiMealModal(false);
     startPlateCameraAnalysis();
   }}
   settings={settings}
 />

 { (mode === "search" || mode === "both") && (
 <ProductSearch openWeightModal={openWeightModal} openShortcutConfirmModal={openShortcutConfirmModal} startScanner={startScanner} startCameraAnalysis={startCameraAnalysis} isAnalyzing={isAnalyzing} searchError={searchError} setSearchError={setSearchError} allLocal={allLocal} activeDiet={settings?.activeDiet || null} mode={mode} publishToCommunity={publishToCommunity} saveToCustomDb={saveToCustomDb} handleScrollHaptics={handleScrollHaptics} addToPlate={addToPlate} addSavedMeal={addSavedMeal} settings={settings} isLoadingSavedMeals={isLoadingSavedMeals} savedMeals={savedMeals} plate={plate} setPlate={setPlate} cookingMethod={cookingMethod} db={db} getEffectiveUid={getEffectiveUid} />
 )}

 <div className={cn(
   "space-y-4",
   (mode === "plate" || mode === "both") && activeMeal && "lg:grid lg:grid-cols-12 lg:gap-5 lg:space-y-0 lg:items-start"
 )}>
 <div className={cn(
   "space-y-4 min-w-0",
   (mode === "plate" || mode === "both") && activeMeal && "lg:col-span-7"
 )}>
 {(mode === "plate" || mode === "both") && (!plate || plate.length === 0) && (
 <div className="space-y-2.5">
 <motion.div
 initial={{ opacity: 0, scale: 0.96 }}
 animate={{ opacity: 1, scale: 1 }}
 className="grid grid-cols-12 gap-2.5"
 >
   {/* Lewy kafelek Bento: pusty talerz + przycisk bazy */}
   <div className="col-span-7 p-4 bg-slate-100/85 dark:bg-slate-900/65 rounded-[2rem] shadow-[0_8px_22px_-12px_rgba(15,23,42,0.1)] dark:shadow-[0_12px_26px_-12px_rgba(0,0,0,0.5)] flex flex-col justify-between gap-3">
     <div className="flex items-start gap-2.5">
       <div className="w-9 h-9 bg-white dark:bg-slate-800 rounded-full flex items-center justify-center shrink-0 shadow-xs">
         <Utensils size={18} className="text-accent-500/80 dark:text-accent-400/80" />
       </div>
       <div className="min-w-0">
         <h3 className="text-sm font-black text-slate-800 dark:text-white leading-tight font-display">
           {t('meal.plate_empty_title', { defaultValue: 'Talerz jeszcze pusty' })}
         </h3>
         <p className="text-[10.5px] text-slate-500 dark:text-slate-400 leading-snug line-clamp-2 mt-0.5">
           {t('meal.plate_empty_desc', { defaultValue: i18n.t('auto.twoj_talerz_czeka_na_smak', { defaultValue: "Twój talerz czeka na smakołyki! Odwiedź bazę i wybierz coś pysznego do przeliczenia." }) })}
         </p>
       </div>
     </div>

     <button
       type="button"
       onClick={() => {
         Haptics.medium();
         setTab("database");
       }}
       className="group w-full px-4 py-2.5 bg-accent-600 hover:bg-accent-700 active:scale-95 transition-all text-white rounded-full font-black text-[10px] uppercase tracking-[0.12em] inline-flex items-center justify-center gap-2 shadow-sm cursor-pointer"
     >
       <Database size={13} className="group-hover:rotate-12 transition-transform shrink-0" />
       <span className="truncate">{t('meal.browse_ingredients', { defaultValue: i18n.t('auto.przegladaj_skladniki', { defaultValue: "Przeglądaj Składniki" }) })}</span>
     </button>
   </div>

   {/* Prawy kafelek Bento: baza zdjęć ze skanera AI (foto ostatniego dania + rozwinięcie listy) */}
   <div
     role="button"
     tabIndex={0}
     onClick={() => {
       Haptics.medium();
       if (hasAiScans) {
         setShowAiScansDropdown((prev) => !prev);
       } else {
         startCameraAnalysis();
       }
     }}
     onKeyDown={(e) => {
       if (e.key === 'Enter' || e.key === ' ') {
         e.preventDefault();
         Haptics.medium();
         if (hasAiScans) {
           setShowAiScansDropdown((prev) => !prev);
         } else {
           startCameraAnalysis();
         }
       }
     }}
     aria-label={hasAiScans ? t('camera.last_scan_badge', { defaultValue: 'Ostatnie skany z aparatu' }) : t('meal.ai_photo_scan', { defaultValue: 'Skaner zdjęć AI' })}
     className="col-span-5 p-3.5 bg-accent-500/12 dark:bg-accent-500/15 hover:bg-accent-500/18 rounded-[2rem] active:scale-[0.97] transition-all flex flex-col items-center justify-center gap-2 cursor-pointer group"
   >
     <div className="relative w-16 h-16 sm:w-20 sm:h-20 rounded-full overflow-hidden bg-white dark:bg-slate-800 ring-2 ring-accent-500/40 group-hover:ring-accent-500/75 shadow-sm flex items-center justify-center shrink-0">
       {latestAiPhoto ? (
         <img
           src={latestAiPhoto}
           alt=""
           className="w-full h-full object-cover group-hover:scale-105 transition-transform"
         />
       ) : (
         <Camera size={24} strokeWidth={2.2} className="text-accent-600 dark:text-accent-400" />
       )}
     </div>
     <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-accent-600 text-white text-[9px] font-black uppercase tracking-wider shadow-xs">
       <Sparkles size={9} />
       {hasAiScans ? (
         <>
           <span>{aiScansCount}</span>
           <ChevronDown size={11} className={cn("transition-transform", showAiScansDropdown && "rotate-180")} />
         </>
       ) : (
         t('meal.ai_photo_short', { defaultValue: 'Skaner AI' })
       )}
     </span>
   </div>
 </motion.div>

 <AnimatePresence initial={false}>
   {showAiScansDropdown && hasAiScans && (
     <motion.div
       key="plate-ai-scans-drawer"
       initial={{ opacity: 0, height: 0 }}
       animate={{ opacity: 1, height: 'auto' }}
       exit={{ opacity: 0, height: 0 }}
       transition={{ duration: 0.2 }}
       className="overflow-hidden"
     >
       <RecentAiScansBanner
         onResumeScan={(scan) => {
           setShowAiScansDropdown(false);
           handleResumeAiScan(scan);
         }}
         forceExpanded
         hideHeader
       />
     </motion.div>
   )}
 </AnimatePresence>
 </div>
 )}

  {/* Plate Stats & Composed Products */}
  {(mode === "plate" || mode === "both") && (
    <MealComposer
      mode={mode}
      plate={plate}
      setPlate={setPlate}
      removeFromPlate={removeFromPlate}
      updateWeight={updateWeight}
      totalWW={totalWW}
      totalWBT={totalWBT}
      totalCarbs={totalCarbs}
      totalProtein={totalProtein}
      totalFat={totalFat}
      cookingMethod={cookingMethod}
      setCookingMethod={setCookingMethod}
      settings={settings}
      activeBolus={activeBolus}
      entryTime={entryTime}
      setEntryTime={setEntryTime}
      handleMergeMeal={handleMergeMeal}
      handleLogMeal={handleLogMeal}
      totalKcal={totalCarbs * 4 + totalProtein * 4 + totalFat * 9}
      saveMealToLibrary={saveMealToLibrary}
      setIsMealSaved={setIsMealSaved}
      totalGL={totalGL}
      prepareToLogMeal={prepareToLogMeal}
      analyzeMeal={analyzeMeal}
      isAnalyzing={isAnalyzing}
      analysis={analysis}
      setTab={setTab}
    />
  )}
 </div>

  {(mode === "plate" || mode === "both") && activeMeal && (
  <div className="mt-6 mb-6 space-y-4 lg:mt-0 lg:col-span-5 min-w-0">
  <div className="bg-white/95 dark:bg-slate-900/75 rounded-[2rem] p-5 sm:p-6 shadow-[0_10px_24px_-10px_rgba(15,23,42,0.12)] dark:shadow-[0_12px_26px_-10px_rgba(0,0,0,0.55)]">
  <div className="flex justify-between items-center mb-6">
  <div className="flex items-center gap-3">
  <div className="relative w-12 h-12 flex items-center justify-center">
  <svg
  className="absolute inset-0 w-full h-full transform -rotate-90"
  viewBox="0 0 48 48"
  >
  <circle
  cx="24"
  cy="24"
  r="22"
  stroke="currentColor"
  strokeWidth="3"
  fill="transparent"
  className="text-slate-200 dark:text-slate-800"
  />
  <circle
  cx="24"
  cy="24"
  r="22"
  stroke="currentColor"
  strokeWidth="3"
  fill="transparent"
  strokeDasharray="138.2"
  strokeDashoffset={
  138.2 * (cumulativeAbsorption.isAbsorbing ? cumulativeAbsorption.overallProgress : 1)
  }
  className={cn(
  "transition-all duration-1000",
  activeMeal.type === "meal" ? "text-amber-500" : "text-emerald-500"
  )}
  />
  </svg>
  <div className={cn(
  "w-full h-full rounded-full absolute",
  activeMeal.type === "meal" ? "bg-amber-500/10" : "bg-emerald-500/10"
  )} />
  {activeMeal.type === "meal" ? (
  <Utensils className="text-amber-500 z-10" size={20} />
  ) : (
  <Zap className="text-emerald-500 z-10" size={20} />
  )}
  </div>
  <div>
  <h3 className="font-bold text-slate-800 dark:text-white text-sm">
  {(cumulativeAbsorption?.activeMeals?.length || 0) > 1
  ? `${t('meal.active_meals_count', { defaultValue: 'Aktywne posiłki' })} (${cumulativeAbsorption?.activeMeals?.length || 0})`
  : activeMeal.type === "bolus" && activeMeal.linkedMeal
  ? activeMeal.linkedMeal.name || (activeMeal as any).description || t('meal.pump_meal_fallback', { defaultValue: i18n.t('auto.posilek_z_pompy', { defaultValue: "Posiłek z pompy" }) })
  : (activeMeal as any).name ||
  (activeMeal as any).description ||
  activeMeal.notes ||
  (Array.isArray(activeMeal.items) && activeMeal.items.length > 0 ? activeMeal.items.map((i: any) => i.name).filter(Boolean).join(", ") : null) ||
  t('meal.active_meal_fallback', { defaultValue: i18n.t('auto.aktywny_posilek', { defaultValue: "Aktywny posiłek" }) })}
  </h3>
  <p className="text-xs text-slate-500 dark:text-slate-400">
  {t('meal.given_at', { defaultValue: 'Podano:' })}{" "}
  {new Date(cumulativeAbsorption.earliestStartTime || activeMeal.timestamp).toLocaleTimeString([], {
  hour: "2-digit",
  minute: "2-digit",
  })}
  </p>
  </div>
  </div>
  </div>
 
  <div className="grid grid-cols-12 gap-2.5">
  <div className="col-span-7 bg-slate-100/85 dark:bg-slate-800/75 rounded-[1.5rem] p-3.5 flex flex-col justify-between">
  <div className="text-[9px] text-slate-500 dark:text-slate-400 font-black uppercase tracking-widest mb-2">
  {t('meal.estimated_macros', { defaultValue: 'Szacowane Makro' })}
  </div>
  <div className="text-sm font-black text-slate-800 dark:text-white flex items-center gap-1.5 flex-wrap">
  <span className="text-accent-600 dark:text-accent-400 bg-accent-500/12 px-2.5 py-1 rounded-full tabular-nums">
  {(cumulativeAbsorption.isAbsorbing ? cumulativeAbsorption.totalActiveWW : (activeChartData[0]?.WW || 0)).toFixed(1)} {t('auto.ww', { defaultValue: 'WW' })}
  </span>
  <span className="text-amber-600 dark:text-amber-400 bg-amber-500/12 px-2.5 py-1 rounded-full tabular-nums">
  {(cumulativeAbsorption.isAbsorbing ? cumulativeAbsorption.totalActiveWBT : (activeChartData[0]?.WBT || 0)).toFixed(1)} {t('auto.wbt', { defaultValue: 'WBT' })}
  </span>
  </div>
  </div>
  <div className="col-span-5 bg-emerald-500/10 rounded-[1.5rem] p-3.5 flex flex-col items-center justify-center text-center">
  <div className="text-[9px] text-emerald-700/80 dark:text-emerald-400 font-black uppercase tracking-wider mb-1">
  {t('meal.absorption_end', { defaultValue: i18n.t('auto.koniec_wchlaniania', { defaultValue: "Koniec wchłaniania" }) })}
  </div>
  <div className="text-lg font-black text-slate-900 dark:text-white tabular-nums leading-none">
  {cumulativeAbsorption.isAbsorbing && cumulativeAbsorption.latestEndTime > 0
  ? new Date(cumulativeAbsorption.latestEndTime).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
  : (() => {
  if (!activeMeal) return "--:--";
  const mSrc = activeMeal.linkedMeal ? activeMeal.linkedMeal : activeMeal;
  if (!mSrc) return "--:--";
  const mWW = (mSrc as any).value !== undefined ? (mSrc as any).value / 10 : (mSrc as any).carbs !== undefined ? (mSrc as any).carbs / 10 : 0;
  const mWBT = ((mSrc.protein || 0) * 4 + (mSrc.fat || 0) * 9) / 100;
  const durationH = getMealAbsorptionTime(mWW, mWBT);
  return new Date(
  activeMeal.timestamp + durationH * 60 * 60 * 1000,
  ).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  })()}
  </div>
  </div>
  </div>
 
  {/* Absorption Chart */}
  <div className="mt-6 pt-4 border-t border-slate-200/50 dark:border-slate-800">
  <div className="flex justify-between items-center mb-4">
  <div>
  <h4 className="font-bold text-slate-800 dark:text-white text-xs uppercase tracking-wider flex items-center gap-1.5">
  <Zap size={14} className="text-accent-500" />
  {t('meal.active_profile_title', { defaultValue: i18n.t('auto.profil_aktywnego_posilku_i_', { defaultValue: "Profil Aktywnego Posiłku i Bolusa" }) })}
  </h4>
  <p className="text-[10px] text-slate-500 dark:text-slate-400">
  {t('meal.active_profile_desc', { defaultValue: i18n.t('auto.krzywa_wchlaniania_glukozy', { defaultValue: "Krzywa wchłaniania glukozy z posiłku vs krzywa insuliny" }) })}
  </p>
  </div>
  </div>
 
  <div className="h-44 w-full">
  <ResponsiveContainer width="100%" height="100%">
  <AreaChart
  data={activeChartData}
  margin={{ top: 10, right: 10, left: -20, bottom: 0 }}
  >
  <defs>
  <linearGradient id="colorPosilekAct" x1="0" y1="0" x2="0" y2="1">
  <stop offset="5%" stopColor="#f43f5e" stopOpacity={0.4} />
  <stop offset="95%" stopColor="#f43f5e" stopOpacity={0.0} />
  </linearGradient>
  <linearGradient id="colorInsulinaAct" x1="0" y1="0" x2="0" y2="1">
  <stop offset="5%" stopColor="#3b82f6" stopOpacity={0.4} />
  <stop offset="95%" stopColor="#3b82f6" stopOpacity={0.0} />
  </linearGradient>
  </defs>
  <XAxis
  dataKey="time"
  stroke="#94a3b8"
  fontSize={9}
  tickLine={false}
  axisLine={false}
  />
  <YAxis
  yAxisId="left"
  stroke="#94a3b8"
  fontSize={9}
  tickLine={false}
  axisLine={false}
  domain={[0, "auto"]}
  />
  <YAxis
  yAxisId="right"
  orientation="right"
  stroke="#fbbf24"
  fontSize={9}
  tickLine={false}
  axisLine={false}
  domain={['dataMin - 10', 'dataMax + 10']}
  hide={false}
  />
  <Tooltip
  contentStyle={{
  backgroundColor: "rgba(15, 23, 42, 0.9)",
  borderColor: "rgba(255, 255, 255, 0.1)",
  borderRadius: "16px",
  fontSize: "12px",
  color: "#f8fafc",
  fontWeight: "bold",
  boxShadow: "0 10px 15px -3px rgba(0, 0, 0, 0.3)",
  backdropFilter: "blur(8px)",
  }}
  itemStyle={{ color: "#f8fafc" }}
  formatter={(value: any, name: any) => [`${value}`, name]}
  labelStyle={{ color: "#94a3b8", marginBottom: "4px" }}
  />
  <Area
  yAxisId="left"
  type="monotone"
  dataKey="Posiłek" name={i18n.t('auto.posilek', { defaultValue: 'Posiłek' })}
  stroke="#f43f5e"
  strokeWidth={3}
  fillOpacity={1}
  fill="url(#colorPosilekAct)"
  />
  <Area
  yAxisId="left"
  type="monotone"
  dataKey="Insulina"
  stroke="#3b82f6"
  strokeWidth={3}
  fillOpacity={1}
  fill="url(#colorInsulinaAct)"
  />
  <Area
  yAxisId="left"
  type="monotone"
  dataKey="Netto"
  stroke="#10b981"
  strokeWidth={3}
  fillOpacity={0}
  />
  <Area
  yAxisId="right"
  type="monotone"
  dataKey="Cukier"
  stroke="#fbbf24"
  strokeWidth={3}
  fillOpacity={0}
  strokeDasharray="4 4"
  connectNulls={true}
  />
  </AreaChart>
  </ResponsiveContainer>
  </div>
 
  <p className="text-[10px] text-slate-500 dark:text-slate-400 font-medium leading-relaxed mt-4">
  <span className="text-rose-500 font-bold">{t('meal.chart_legend_red_zone', { defaultValue: 'Czerwona strefa' })}</span>{" "}
  {t('meal.chart_legend_red_zone_desc', { defaultValue: i18n.t('auto.to_wchlanianie_posilku', { defaultValue: "to wchłanianie posiłku." }) })}{" "}
  <span className="text-blue-500 font-bold">{t('meal.chart_legend_blue_zone', { defaultValue: 'Niebieska' })}</span>{" "}
  {t('meal.chart_legend_blue_zone_desc', { defaultValue: i18n.t('auto.to_dzialanie_insuliny', { defaultValue: "to działanie insuliny." }) })}
  <span className="text-emerald-500 dark:text-emerald-400 font-bold">
  {" "}
  {t('meal.chart_legend_green_line', { defaultValue: 'Zielona linia' })}{" "}
  </span>
  {t('meal.chart_legend_green_line_desc', { defaultValue: 'to profil netto.' })}
  <span className="text-amber-500 dark:text-amber-400 font-bold">
  {" "}
  {t('meal.chart_legend_yellow_line', { defaultValue: i18n.t('auto.zolta_linia_przerywana', { defaultValue: "Żółta linia (przerywana)" }) })}{" "}
  </span>
  {t('meal.chart_legend_yellow_line_desc', { defaultValue: i18n.t('auto.to_rzeczywista_glikemia_p', { defaultValue: "to rzeczywista glikemia (prawa oś)." }) })}{" "}
  {activeBolus
  ? `${t('meal.bolus_included', { defaultValue: 'Obliczono z ujęciem bolusa:' })} ${Number(activeBolus.value).toFixed(1)}U.`
  : t('meal.no_bolus_registered', { defaultValue: 'Brak zarejestrowanego bolusa.' })}
  </p>
  </div>
  </div>
  </div>
  )}
 </div>
  </motion.div>
  );
}
