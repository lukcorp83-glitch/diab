import { useAuthStore } from '../stores/useAuthStore';
import { getEffectiveUid } from '../lib/utils';
import React, { useState, useEffect, useRef, useMemo, useDeferredValue } from "react";
import { useQueryClient } from '@tanstack/react-query';
import { useCustomProducts, useCommunityProducts } from '../hooks/queries/useFoodDatabase';
import { useSavedMeals } from '../hooks/queries/useSavedMeals';
import { LIB_BASE } from '../data/foodDatabase';
import { dbService } from '../services/databaseService';
import { createPortal } from "react-dom";
import { Product } from "../types";
import { Search, Plus, Trash2, Tag, Info, X, ArrowUpDown, Globe, Mic, Scan, Camera, Loader2, Sparkles, Barcode, ChevronLeft, ChevronRight } from "lucide-react";
import { cureStaggerDelay } from "../lib/cureMotion";
import { CureWaveLoader } from "./common/CureSkeleton";
import { Camera as CapCamera, CameraResultType, CameraSource } from "@capacitor/camera";
import { SpeechRecognition as CapSpeechRecognition } from "@capacitor-community/speech-recognition";
import { Capacitor } from "@capacitor/core";
import { Haptics } from "../lib/haptics";
import toast from "react-hot-toast";
import SwipeableItem from "./SwipeableItem";
import { cn } from "../lib/utils";
import SegmentedButton from "./common/SegmentedButton";
import BottomSheet from "./common/BottomSheet";
import { db } from "../lib/firebase";
import {
 collection,
 query,
 addDoc,
 deleteDoc,
 doc,
} from "firebase/firestore";
import { CATEGORIES } from "../constants";
import { useTranslation } from "react-i18next";
import i18n from "../i18n";
import { geminiService } from "../services/gemini";
import { useAppStore } from "../stores/useAppStore";
import { getDietBadge, isProductDietFriendly, getDietName } from "../lib/dietHelper";

export const getProductName = (p: Product, lang: string) => {
 if (lang.startsWith("en") && p.nameEn) return p.nameEn;
 if (lang.startsWith("pl") && p.namePl) return p.namePl;
 return p.name;
};

export type NutrientFilter = 'all' | 'snack_free' | 'high_protein' | 'high_fiber' | 'fast_carbs' | 'diet_match';

export default function FoodDatabase({ onAddToPlate}: {  onAddToPlate?: (p: Product) => void }) {
  const user = useAuthStore(state => state.user);

  const { t } = useTranslation();
  const [searchTerm, setSearchTerm] = useState("");
  const [isSearchingOnline, setIsSearchingOnline] = useState(false);
  const [isAnalyzingPhoto, setIsAnalyzingPhoto] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [aiSearchResults, setAiSearchResults] = useState<Product[]>([]);

  const { data: customProductsData } = useCustomProducts(user);
  const { data: communityProductsData } = useCommunityProducts();
  const customProducts = customProductsData || [];
  const communityProducts = communityProductsData || [];
  const [activeNutrientFilter, setActiveNutrientFilter] = useState<NutrientFilter>('all');
  const [sortBy, setSortBy] = useState<'date_desc' | 'name_asc' | 'carbs_desc' | 'carbs_asc'>('name_asc');
  const [visibleCount, setVisibleCount] = useState(40);

  const { activeDiet, ecoMode } = React.useMemo(() => {
    try {
      const s = localStorage.getItem('glikocontrol_user_settings');
      const parsed = s ? JSON.parse(s) : null;
      return {
        activeDiet: parsed?.activeDiet || null,
        ecoMode: Boolean(parsed?.ecoMode),
      };
    } catch {
      return { activeDiet: null, ecoMode: false };
    }
  }, []);
  const motionEnabled = !ecoMode;
  const searchEnter = cureStaggerDelay(0, motionEnabled);
  const chipsEnter = cureStaggerDelay(60, motionEnabled);
  const actionsEnter = cureStaggerDelay(120, motionEnabled);
  const filtersEnter = cureStaggerDelay(170, motionEnabled);

 const handleOnlineSearch = async () => {
   if (!searchTerm.trim()) return;
   setIsSearchingOnline(true);
   try {
     const results = await geminiService.searchFood(searchTerm);
     if (results && results.length > 0) {
       setAiSearchResults(results);
       toast.success(t('auto.food_found_online', { count: results.length, defaultValue: `Znaleziono ${results.length} produktów w internecie!` }));
     } else {
       toast.error(t('auto.food_not_found_ai', { defaultValue: "Nie znaleziono produktów w chmurze AI." }));
     }
   } catch(e) {
     console.error(e);
     toast.error(t('auto.food_ai_err', { defaultValue: "Błąd wyszukiwania AI." }));
   } finally {
     setIsSearchingOnline(false);
   }
 };

 const handleVoiceSearch = async () => {
   if (isListening) return;
   if (Capacitor.isNativePlatform()) {
     try {
       const permStatus = await CapSpeechRecognition.checkPermissions();
       if (permStatus.speechRecognition !== 'granted') {
         await CapSpeechRecognition.requestPermissions();
       }
       setIsListening(true);
       Haptics.light();
       const { matches } = await CapSpeechRecognition.start({
         language: 'pl-PL',
         maxResults: 1,
         prompt: t('auto.food_voice_prompt', { defaultValue: 'Mów nazwę produktu...' }),
         popup: true
       });
       if (matches && matches.length > 0) {
         setSearchTerm(matches[0]);
       }
     } catch (e) {
       console.error(e);
     } finally {
       setIsListening(false);
     }
     return;
   }
   if (!("webkitSpeechRecognition" in window || "SpeechRecognition" in window)) {
     toast.error(t('auto.food_no_voice', { defaultValue: "Brak obsługi rozpoznawania głosu." }));
     return;
   }
   const SpeechRecAPI = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
   const recognition = new SpeechRecAPI();
   recognition.lang = "pl-PL";
   recognition.onstart = () => setIsListening(true);
   recognition.onresult = (e: any) => setSearchTerm(e.results[0][0].transcript);
   recognition.onend = () => setIsListening(false);
   recognition.start();
 };

 const handleCameraPhoto = async () => {
   setIsAnalyzingPhoto(true);
   try {
     const image = await CapCamera.getPhoto({
       quality: 80,
       allowEditing: false,
       resultType: CameraResultType.DataUrl,
       source: CameraSource.Camera
     });
     if (image.dataUrl) {
       useAppStore.getState().startAiScan({
         mode: 'product',
         imagePreview: image.dataUrl,
         title: t('camera.scanning_food_title', { defaultValue: 'Identyfikacja produktu' }),
         subtitle: t('camera.scanning_food_subtitle', { defaultValue: 'Rozpoznawanie produktu w bazie AI...' })
       });
       try {
         const result = await geminiService.analyzeMeal(image.dataUrl);
         if (result.ingredients && result.ingredients.length > 0) {
           toast.success(t('auto.food_ai_identified', { items: result.ingredients.map((i: any) => i.name).join(', '), defaultValue: `AI zidentyfikowało: ${result.ingredients.map((i: any) => i.name).join(', ')}` }));
           setSearchTerm(result.ingredients[0].name || "");
         }
       } catch(err) {
         console.error("AI photo analyze failed:", err);
         toast.error(t('auto.blad_analizy_zdjecia_sprobuj_p', { defaultValue: 'Błąd analizy zdjęcia posiłku.' }));
       } finally {
         useAppStore.getState().stopAiScan();
       }
     }
   } catch(e: any) {
     console.error(e);
     useAppStore.getState().stopAiScan();
   } finally {
     setIsAnalyzingPhoto(false);
   }
 };
 const queryClient = useQueryClient();
 const [activeCategory, setActiveCategory] = useState("Wszystko");
 const [activeSource, setActiveSource] = useState<'all' | 'system' | 'own' | 'community'>('all');

 useEffect(() => {
   setVisibleCount(40);
 }, [searchTerm, activeCategory, activeNutrientFilter, sortBy]);

 // Obsługa przeciągania myszką (drag-to-scroll) oraz przycisków lewo/prawo na komputerze
 const categoryScrollRef = useRef<HTMLDivElement>(null);
 const [isDraggingCat, setIsDraggingCat] = useState(false);
 const [startCatX, setStartCatX] = useState(0);
 const [scrollLeftCat, setScrollLeftCat] = useState(0);
 const hasMovedCatRef = useRef(false);

 const handleCatMouseDown = (e: React.MouseEvent) => {
   if (!categoryScrollRef.current) return;
   setIsDraggingCat(true);
   setStartCatX(e.pageX - categoryScrollRef.current.offsetLeft);
   setScrollLeftCat(categoryScrollRef.current.scrollLeft);
   hasMovedCatRef.current = false;
 };

 const handleCatMouseMove = (e: React.MouseEvent) => {
   if (!isDraggingCat || !categoryScrollRef.current) return;
   const x = e.pageX - categoryScrollRef.current.offsetLeft;
   const walk = (x - startCatX) * 1.4;
   if (Math.abs(walk) > 4) {
     hasMovedCatRef.current = true;
     e.preventDefault();
   }
   categoryScrollRef.current.scrollLeft = scrollLeftCat - walk;
 };

 const handleCatMouseUp = () => {
   setIsDraggingCat(false);
 };

 const scrollCategorySide = (direction: 'left' | 'right') => {
   if (!categoryScrollRef.current) return;
   Haptics.light();
   categoryScrollRef.current.scrollBy({
     left: direction === 'left' ? -220 : 220,
     behavior: 'smooth'
   });
 };

 const nutrientScrollRef = useRef<HTMLDivElement>(null);
 const [isDraggingNutrient, setIsDraggingNutrient] = useState(false);
 const [startNutrientX, setStartNutrientX] = useState(0);
 const [scrollLeftNutrient, setScrollLeftNutrient] = useState(0);
 const hasMovedNutrientRef = useRef(false);

 const handleNutrientMouseDown = (e: React.MouseEvent) => {
   if (!nutrientScrollRef.current) return;
   setIsDraggingNutrient(true);
   setStartNutrientX(e.pageX - nutrientScrollRef.current.offsetLeft);
   setScrollLeftNutrient(nutrientScrollRef.current.scrollLeft);
   hasMovedNutrientRef.current = false;
 };

 const handleNutrientMouseMove = (e: React.MouseEvent) => {
   if (!isDraggingNutrient || !nutrientScrollRef.current) return;
   const x = e.pageX - nutrientScrollRef.current.offsetLeft;
   const walk = (x - startNutrientX) * 1.4;
   if (Math.abs(walk) > 4) {
     hasMovedNutrientRef.current = true;
     e.preventDefault();
   }
   nutrientScrollRef.current.scrollLeft = scrollLeftNutrient - walk;
 };

 const handleNutrientMouseUp = () => {
   setIsDraggingNutrient(false);
 };

 const scrollNutrientSide = (direction: 'left' | 'right') => {
   if (!nutrientScrollRef.current) return;
   Haptics.light();
   nutrientScrollRef.current.scrollBy({
     left: direction === 'left' ? -180 : 180,
     behavior: 'smooth'
   });
 };
 const [isModalOpen, setIsModalOpen] = useState(false);
 const [newProduct, setNewProduct] = useState({
 name: "",
 carbs: 0,
 polyols: 0,
 protein: 0,
 fat: 0,
 gi: 50,
 category: "Inne",
 });
 const [shareWithCommunity, setShareWithCommunity] = useState(false);

 

 const handleAddProduct = async () => {
 if (!user || !newProduct.name) return;
 try {
 let finalNamePl = newProduct.name;
 let finalNameEn = newProduct.name;

 // Translate the product for database (always translate to keep 2 languages)
 const translation = await geminiService.translateProduct(newProduct.name);
 if (translation.namePl) finalNamePl = translation.namePl;
 if (translation.nameEn) finalNameEn = translation.nameEn;


 const prodData = {
 name: newProduct.name,
 namePl: finalNamePl,
 nameEn: finalNameEn,
 carbs: newProduct.carbs,
 polyols: newProduct.polyols,
 protein: newProduct.protein,
 fat: newProduct.fat,
 gi: newProduct.gi,
 category: newProduct.category,
 author: getEffectiveUid(user),
 isCommunity: shareWithCommunity,
 id: `custom_${Date.now()}`,
 };

 await addDoc(
 collection(
 db,
 "users",
 getEffectiveUid(user),
 "customProducts",
 ),
 prodData,
 );

 if (shareWithCommunity) {
 await addDoc(
 collection(db, "communityProducts"),
 prodData,
 );
 }

 // Trwały zapis w bazie SQLite telefonu (odporny na czyszczenie i restarty)
 await dbService.saveFoodProduct(prodData);

 setIsModalOpen(false);
 setNewProduct({
 name: "",
 carbs: 0,
 polyols: 0,
 protein: 0,
 fat: 0,
 gi: 50,
 category: "Inne",
 });
 setShareWithCommunity(false);
 queryClient.invalidateQueries({ queryKey: ['customProducts'] });
 if (shareWithCommunity) {
 queryClient.invalidateQueries({ queryKey: ['communityProducts'] });
 }
 } catch (e) {
 console.error(e);
 }
 };

  const libBase = LIB_BASE;
  const deferredSearchTerm = useDeferredValue(searchTerm);

  const uniqueProducts = useMemo(() => {
    const allProducts = [...customProducts, ...communityProducts, ...aiSearchResults, ...libBase];
    return Array.from(
      new Map(
        allProducts
          .filter((item) => item && item.name)
          .map((item) => [getProductName(item, i18n.language).toLowerCase(), item]),
      ).values(),
    );
  }, [customProducts, communityProducts, aiSearchResults, libBase, i18n.language]);

  const filtered = useMemo(() => {
    const searchLower = deferredSearchTerm.toLowerCase();
    return uniqueProducts.filter((p) => {
      const displayName = getProductName(p, i18n.language).toLowerCase();

      const matchesSearch = !searchLower ||
        displayName.includes(searchLower) ||
        (p.name && p.name.toLowerCase().includes(searchLower)) ||
        (p.namePl && p.namePl.toLowerCase().includes(searchLower)) ||
        (p.nameEn && p.nameEn.toLowerCase().includes(searchLower));
      const matchesCategory =
        activeCategory === "Wszystko" || p.category === activeCategory;

      let matchesNutrient = true;
      if (activeNutrientFilter === 'diet_match' && activeDiet) {
        matchesNutrient = isProductDietFriendly(p, activeDiet);
      } else if (activeNutrientFilter === 'snack_free') {
        matchesNutrient = (p.carbs || 0) <= 5;
      } else if (activeNutrientFilter === 'high_protein') {
        matchesNutrient = (p.protein || 0) >= 15;
      } else if (activeNutrientFilter === 'high_fiber') {
        matchesNutrient = ((p as any).fiber || 0) >= 5;
      } else if (activeNutrientFilter === 'fast_carbs') {
        matchesNutrient = ((p.gi || 0) >= 65) || ((p.carbs || 0) >= 20) || p.category === 'Owoce' || p.category === 'Napoje';
      }

      return matchesSearch && matchesCategory && matchesNutrient;
    }).sort((a, b) => {
      if (sortBy === 'date_desc') return (b.createdAt || b.timestamp || 0) - (a.createdAt || a.timestamp || 0);
      if (sortBy === 'carbs_desc') return (b.carbs || 0) - (a.carbs || 0);
      if (sortBy === 'carbs_asc') return (a.carbs || 0) - (b.carbs || 0);
      return getProductName(a, i18n.language).localeCompare(getProductName(b, i18n.language), 'pl');
    });
  }, [uniqueProducts, deferredSearchTerm, activeCategory, activeNutrientFilter, activeDiet, sortBy, i18n.language]);

 return (
 <div className="space-y-6">
  <div className="flex flex-col gap-3 mb-4">
  <div
    style={searchEnter.style}
    className={cn("flex flex-wrap sm:flex-nowrap gap-2", searchEnter.className)}
  >
  <div className="relative flex-1 min-w-[200px]">
  <Search
  className="absolute left-6 top-1/2 -translate-y-1/2 text-slate-400"
  size={18}
  />
  <input
  type="text"
  placeholder={t('auto.szukaj_produktu', { defaultValue: 'Szukaj produktu...' })}
  value={searchTerm}
  onChange={(e) => setSearchTerm(e.target.value)}
  onKeyDown={(e) => { if (e.key === 'Enter') handleOnlineSearch(); }}
  className="w-full bg-white dark:bg-slate-900 p-5 pl-14 pr-12 rounded-[2rem] text-sm font-bold dark:text-white outline-none focus:ring-2 ring-accent-500/20 shadow-sm"
  />
  {searchTerm && (
  <button
  onClick={() => setSearchTerm("")}
  className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-1"
  >
  <X size={16} />
  </button>
  )}
  </div>

  <div className="flex items-center gap-1.5 text-xs font-bold text-slate-500 bg-white/95 dark:bg-slate-900/85 px-4 py-3 rounded-[1.5rem] border-0 shadow-sm shrink-0">
  <ArrowUpDown size={14} className="text-slate-400" />
  <select
  value={sortBy}
  onChange={e => setSortBy(e.target.value as any)}
  className="bg-transparent text-slate-900 dark:text-white text-xs font-bold focus:outline-none cursor-pointer"
  >
  <option className="bg-white dark:bg-slate-900 text-slate-900 dark:text-white font-bold" value="date_desc">{t('auto.food_sort_newest', { defaultValue: '📅 Najnowsze' })}</option>
  <option className="bg-white dark:bg-slate-900 text-slate-900 dark:text-white font-bold" value="name_asc">{t('auto.food_sort_name', { defaultValue: '🔤 Nazwa (A-Z)' })}</option>
  <option className="bg-white dark:bg-slate-900 text-slate-900 dark:text-white font-bold" value="carbs_desc">{t('auto.food_sort_carbs_desc', { defaultValue: '📈 Węglowodany (Najwięcej)' })}</option>
  <option className="bg-white dark:bg-slate-900 text-slate-900 dark:text-white font-bold" value="carbs_asc">{t('auto.food_sort_carbs_asc', { defaultValue: '📉 Węglowodany (Najmniej)' })}</option>
  </select>
  </div>

  <button
  onClick={() => setIsModalOpen(true)}
  className="bg-accent-600 text-white p-5 rounded-[1.5rem] shadow-lg active:scale-95 transition-all shrink-0"
  title={t('auto.food_add_product', { defaultValue: "Dodaj nowy produkt" })}
  >
  <Plus size={24} />
  </button>
  </div>

  {/* Szybkie pigułki kategorii w stylu Gliko UI */}
  <div
    style={chipsEnter.style}
    className={cn("flex gap-1.5 overflow-x-auto pb-1 scrollbar-none select-none", chipsEnter.className)}
  >
    {[
      { label: t('auto.food_chip_fruits', { defaultValue: '🍎 Owoce' }), q: 'jabłko' },
      { label: t('auto.food_chip_bread', { defaultValue: '🍞 Pieczywo' }), q: 'chleb' },
      { label: t('auto.food_chip_dairy', { defaultValue: '🥛 Nabiał' }), q: 'mleko' },
      { label: t('auto.food_chip_meat', { defaultValue: '🥩 Mięso' }), q: 'kurczak' },
      { label: t('auto.food_chip_rice', { defaultValue: '🍚 Ryż / Kasze' }), q: 'ryż' },
      { label: t('auto.food_chip_snacks', { defaultValue: '🍫 Przekąski' }), q: 'czekolada' }
    ].map((chip) => (
      <button
        key={chip.q}
        type="button"
        onClick={() => {
          Haptics.tick();
          setSearchTerm(chip.q);
        }}
        className={cn(
          "px-3.5 py-1.5 rounded-full text-[11px] font-bold transition-all shrink-0 cursor-pointer active:scale-95",
          searchTerm.toLowerCase() === chip.q.toLowerCase()
            ? "bg-accent-500/20 text-accent-700 dark:text-accent-300 shadow-xs"
            : "bg-slate-100/85 dark:bg-slate-900/75 text-slate-600 dark:text-slate-300 hover:bg-slate-200/80 dark:hover:bg-slate-800/80"
        )}
      >
        {chip.label}
      </button>
    ))}
  </div>

  {/* Quick Action Search Bar */}
  <div
    style={actionsEnter.style}
    className={cn("flex gap-2 pb-1 overflow-x-auto hide-scrollbar snap-x snap-mandatory", actionsEnter.className)}
  >
  <button
  onClick={() => {
  window.dispatchEvent(new CustomEvent('open_barcode_scanner'));
  }}
  className="snap-start shrink-0 flex items-center gap-2 bg-white/95 dark:bg-slate-900/75 px-4 py-2.5 rounded-2xl border-0 hover:text-accent-500 transition-all active:scale-95 shadow-[0_6px_16px_-8px_rgba(15,23,42,0.12)] dark:shadow-[0_8px_18px_-8px_rgba(0,0,0,0.55)] cursor-pointer"
  >
  <Barcode size={18} strokeWidth={2.5} className="text-accent-500" />
  <span className="text-[10px] font-black uppercase tracking-widest text-slate-700 dark:text-white">{t('auto.food_codes', { defaultValue: 'Kody' })}</span>
  </button>

  <button
  onClick={handleCameraPhoto}
  className="snap-start shrink-0 flex items-center gap-2 bg-white/95 dark:bg-slate-900/75 px-4 py-2.5 rounded-2xl border-0 hover:text-accent-500 transition-all active:scale-95 shadow-[0_6px_16px_-8px_rgba(15,23,42,0.12)] dark:shadow-[0_8px_18px_-8px_rgba(0,0,0,0.55)] cursor-pointer"
  >
  {isAnalyzingPhoto ? <Loader2 size={18} className="animate-spin text-rose-500" /> : <Camera size={18} strokeWidth={2.5} className="text-accent-500" />}
  <span className="text-[10px] font-black uppercase tracking-widest text-slate-700 dark:text-white">{t('auto.food_cam_ai', { defaultValue: 'Aparat AI' })}</span>
  </button>

  <button
  onClick={handleVoiceSearch}
  className="snap-start shrink-0 flex items-center gap-2 bg-white/95 dark:bg-slate-900/75 px-4 py-2.5 rounded-2xl border-0 hover:text-accent-500 transition-all active:scale-95 shadow-[0_6px_16px_-8px_rgba(15,23,42,0.12)] dark:shadow-[0_8px_18px_-8px_rgba(0,0,0,0.55)] cursor-pointer"
  >
  <Mic size={18} strokeWidth={2.5} className={isListening ? "text-rose-500 animate-pulse" : "text-accent-500"} />
  <span className="text-[10px] font-black uppercase tracking-widest text-slate-700 dark:text-white">{t('auto.food_voice', { defaultValue: 'Głosowe' })}</span>
  </button>

  <button
  onClick={handleOnlineSearch}
  disabled={!searchTerm.trim() || isSearchingOnline}
  className="snap-start shrink-0 flex items-center gap-2 bg-accent-500 text-white px-4 py-2.5 rounded-2xl hover:bg-accent-600 disabled:opacity-50 transition-all active:scale-95 shadow-sm cursor-pointer"
  >
  {isSearchingOnline ? <Loader2 size={18} className="animate-spin" /> : <Globe size={18} strokeWidth={2.5} />}
  <span className="text-[10px] font-black uppercase tracking-widest">Szukaj w Internecie (AI)</span>
  </button>
  </div>
  </div>

 <BottomSheet
   isOpen={isModalOpen}
   onClose={() => setIsModalOpen(false)}
   maxWidthClass="max-w-md"
   zIndexClass="z-[120]"
   className="max-h-[90vh] overflow-y-auto scrollbar-none relative"
 >
 <button 
 onClick={() => setIsModalOpen(false)} 
 className="absolute top-5 right-5 p-2 bg-slate-200/80 dark:bg-slate-800 rounded-full text-slate-500 hover:text-slate-700 dark:hover:text-white transition-colors cursor-pointer"
 >
 <X size={18} />
 </button>
 <h2 className="text-xl font-black mb-5 dark:text-white pr-8 leading-tight">
 
 {t('auto.dodaj_własny_produkt', { defaultValue: i18n.t('auto.dodaj_wlasny_produkt', { defaultValue: "Dodaj własny produkt" }) })}
 </h2>
 <div className="space-y-4">
 <div>
 <label className="text-[8px] font-black uppercase text-slate-400 tracking-widest ml-2 mb-1 block">
 
 {t('auto.nazwa_produktu', { defaultValue: 'Nazwa produktu' })}
 </label>
 <input
 type="text"
 value={newProduct.name}
 onChange={(e) =>
 setNewProduct({ ...newProduct, name: e.target.value })
 }
 className="w-full bg-white dark:bg-slate-800 p-4 rounded-2xl font-bold text-sm outline-none dark:text-white"
 />
 </div>
 <div className="grid grid-cols-2 gap-3">
 <div>
 <label className="text-[8px] font-black uppercase text-slate-400 tracking-widest ml-2 mb-1 block">
 
 {t('auto.węglowodany_g', { defaultValue: i18n.t('auto.weglowodany_g', { defaultValue: "Węglowodany (g)" }) })}
 </label>
 <input
 type="number"
 value={newProduct.carbs}
 onChange={(e) =>
 setNewProduct({
 ...newProduct,
 carbs: parseFloat(e.target.value) || 0,
 })
 }
 className="w-full bg-white dark:bg-slate-800 p-4 rounded-2xl font-bold text-sm outline-none dark:text-white"
 />
 </div>
 <div>
 <label className="text-[8px] font-black uppercase text-accent-500 tracking-widest ml-2 mb-1 block">
 
 {t('auto.poliole_g', { defaultValue: 'Poliole (g)' })}
 </label>
 <input
 type="number"
 value={newProduct.polyols}
 onChange={(e) =>
 setNewProduct({
 ...newProduct,
 polyols: parseFloat(e.target.value) || 0,
 })
 }
 className="w-full bg-white dark:bg-slate-800 p-4 rounded-2xl font-bold text-sm outline-none dark:text-white"
 />
 </div>
 </div>
 <div className="grid grid-cols-2 gap-3">
 <div>
 <label className="text-[8px] font-black uppercase text-slate-400 tracking-widest ml-2 mb-1 block">
 
 {t('auto.ig_indeks', { defaultValue: 'IG (Indeks)' })}
 </label>
 <input
 type="number"
 value={newProduct.gi}
 onChange={(e) =>
 setNewProduct({
 ...newProduct,
 gi: parseFloat(e.target.value) || 0,
 })
 }
 className="w-full bg-white dark:bg-slate-800 p-4 rounded-2xl font-bold text-sm outline-none dark:text-white"
 />
 </div>
 </div>
 <div className="grid grid-cols-2 gap-3">
 <div>
 <label className="text-[8px] font-black uppercase text-slate-400 tracking-widest ml-2 mb-1 block">
 
 {t('auto.białko_g', { defaultValue: i18n.t('auto.bialko_g', { defaultValue: "Białko (g)" }) })}
 </label>
 <input
 type="number"
 value={newProduct.protein}
 onChange={(e) =>
 setNewProduct({
 ...newProduct,
 protein: parseFloat(e.target.value) || 0,
 })
 }
 className="w-full bg-white dark:bg-slate-800 p-4 rounded-2xl font-bold text-sm outline-none dark:text-white"
 />
 </div>
 <div>
 <label className="text-[8px] font-black uppercase text-slate-400 tracking-widest ml-2 mb-1 block">
 
 {t('auto.tłuszcz_g', { defaultValue: i18n.t('auto.tluszcz_g', { defaultValue: "Tłuszcz (g)" }) })}
 </label>
 <input
 type="number"
 value={newProduct.fat}
 onChange={(e) =>
 setNewProduct({
 ...newProduct,
 fat: parseFloat(e.target.value) || 0,
 })
 }
 className="w-full bg-white dark:bg-slate-800 p-4 rounded-2xl font-bold text-sm outline-none dark:text-white"
 />
 </div>
 </div>
 <div>
 <label className="text-[8px] font-black uppercase text-slate-400 tracking-widest ml-2 mb-1 block">
 
 {t('auto.kategoria', { defaultValue: 'Kategoria' })}
 </label>
 <select
 value={newProduct.category}
 onChange={(e) =>
 setNewProduct({ ...newProduct, category: e.target.value })
 }
 className="w-full bg-white dark:bg-slate-800 p-4 rounded-2xl font-bold text-sm outline-none dark:text-white appearance-none"
 >
 {CATEGORIES.map((c) => (
 <option key={c} value={c}>
 {c}
 </option>
 ))}
 </select>
 </div>

 <div className="flex items-center gap-3 mt-4 bg-slate-100 dark:bg-slate-800 p-4 rounded-[1.5rem]">
 <input
 type="checkbox"
 id="shareCommunity"
 checked={shareWithCommunity}
 onChange={(e) => setShareWithCommunity(e.target.checked)}
 className="w-5 h-5 rounded text-accent-600 focus:ring-accent-500"
 />
 <label
 htmlFor="shareCommunity"
 className="text-xs font-bold text-slate-600 dark:text-slate-300"
 >
 
 {t('auto.udostępnij_w_bazie_społeczności', { defaultValue: i18n.t('auto.udostepnij_w_bazie_spolec', { defaultValue: "Udostępnij w bazie społeczności" }) })}
 </label>
 </div>
 </div>
 <div className="flex gap-3 mt-6">
 <button
 onClick={handleAddProduct}
 className="w-full bg-accent-600 hover:bg-accent-500 text-white py-4 rounded-2xl font-black text-xs uppercase tracking-widest shadow-lg transition-all active:scale-95 cursor-pointer"
 >
 
 {t('auto.dodaj_produkt', { defaultValue: 'Dodaj Produkt' })}
 </button>
 </div>
 </BottomSheet>

 <div
   style={filtersEnter.style}
   className={cn("flex flex-col gap-3", filtersEnter.className)}
 >
 <SegmentedButton
   size="sm"
   value={activeSource}
   onChange={(val) => {
     Haptics.light();
     setActiveSource(val as any);
   }}
   options={[
     { value: 'all', label: 'Wszystkie' },
     { value: 'system', label: i18n.t('auto.baza_glowna', { defaultValue: 'Baza Główna' }) },
     { value: 'own', label: i18n.t('auto.wlasne', { defaultValue: 'Własne' }) },
     { value: 'community', label: i18n.t('auto.spolecznosc', { defaultValue: 'Społeczność' }) },
   ]}
   className="mx-auto max-w-sm w-full"
 />
 <div className="relative group/cats flex items-center w-full">
   <button
     type="button"
     onClick={() => scrollCategorySide('left')}
     className="hidden sm:flex absolute left-0 z-10 w-7 h-7 -ml-2 rounded-full bg-white/95 dark:bg-slate-900/95 shadow-md items-center justify-center text-slate-600 dark:text-slate-300 hover:text-accent-600 dark:hover:text-accent-400 hover:scale-105 active:scale-95 transition-all cursor-pointer opacity-70 hover:opacity-100"
     title={t('auto.food_scroll_cat_left', { defaultValue: "Przewiń kategorie w lewo" })}
   >
     <ChevronLeft size={16} />
   </button>

   <div 
     ref={categoryScrollRef}
     onMouseDown={handleCatMouseDown}
     onMouseMove={handleCatMouseMove}
     onMouseUp={handleCatMouseUp}
     onMouseLeave={handleCatMouseUp}
     onWheel={(e) => {
       if (e.deltaY !== 0) {
         e.currentTarget.scrollLeft += e.deltaY;
       }
     }}
     className={cn(
       "flex gap-2 overflow-x-auto pb-1.5 mb-1.5 scrollbar-none no-scrollbar hide-scrollbar select-none w-full scroll-smooth cursor-grab",
       isDraggingCat && "cursor-grabbing"
     )}
   >
   <button
   onClick={() => {
     if (!hasMovedCatRef.current) setActiveCategory("Wszystko");
   }}
   className={`shrink-0 px-5 py-2.5 rounded-full text-[10px] font-black uppercase tracking-widest transition-all ${activeCategory === "Wszystko" ? "bg-accent-600 text-white shadow-lg" : "bg-white dark:bg-slate-900 text-slate-400 hover:text-slate-600 dark:hover:text-slate-300"}`}
   >
   
   {t('auto.wszystko', { defaultValue: 'Wszystko' })}
   </button>
   {CATEGORIES.map((cat) => (
   <button
   key={cat}
   onClick={() => {
     if (!hasMovedCatRef.current) setActiveCategory(cat);
   }}
   className={`shrink-0 px-5 py-2.5 rounded-full text-[10px] font-black uppercase tracking-widest transition-all ${activeCategory === cat ? "bg-accent-600 text-white shadow-lg" : "bg-white dark:bg-slate-900 text-slate-400 hover:text-slate-600 dark:hover:text-slate-300"}`}
   >
   {cat}
   </button>
   ))}
   </div>

   <button
     type="button"
     onClick={() => scrollCategorySide('right')}
     className="hidden sm:flex absolute right-0 z-10 w-7 h-7 -mr-2 rounded-full bg-white/95 dark:bg-slate-900/95 shadow-md items-center justify-center text-slate-600 dark:text-slate-300 hover:text-accent-600 dark:hover:text-accent-400 hover:scale-105 active:scale-95 transition-all cursor-pointer opacity-70 hover:opacity-100"
     title={t('auto.food_scroll_cat_right', { defaultValue: "Przewiń kategorie w prawo" })}
   >
     <ChevronRight size={16} />
   </button>
 </div>

 {/* Szybkie filtry kulinarne makroskładników z przyciskami przewijania */}
 <div className="relative group/nuts flex items-center w-full">
   <button
     type="button"
     onClick={() => scrollNutrientSide('left')}
     className="hidden sm:flex absolute left-0 z-10 w-6 h-6 -ml-1 rounded-full bg-white/95 dark:bg-slate-900/95 shadow-md items-center justify-center text-slate-600 dark:text-slate-300 hover:text-accent-600 dark:hover:text-accent-400 hover:scale-105 active:scale-95 transition-all cursor-pointer opacity-70 hover:opacity-100"
     title={t('auto.food_scroll_filt_left', { defaultValue: "Przewiń filtry w lewo" })}
   >
     <ChevronLeft size={14} />
   </button>

   <div 
     ref={nutrientScrollRef}
     onMouseDown={handleNutrientMouseDown}
     onMouseMove={handleNutrientMouseMove}
     onMouseUp={handleNutrientMouseUp}
     onMouseLeave={handleNutrientMouseUp}
     onWheel={(e) => {
       if (e.deltaY !== 0) {
         e.currentTarget.scrollLeft += e.deltaY;
       }
     }}
     className={cn(
       "flex gap-1.5 overflow-x-auto pb-1.5 pt-0.5 scrollbar-none no-scrollbar hide-scrollbar items-center select-none w-full scroll-smooth cursor-grab",
       isDraggingNutrient && "cursor-grabbing"
     )}
   >
     {[
       { id: 'all', label: t('food.filter_all', { defaultValue: 'Wszystkie' }), icon: null },
       ...(activeDiet ? [{ id: 'diet_match', label: t('auto.food_diet_match', { diet: getDietName(activeDiet), defaultValue: `Zgodne z dietą (${getDietName(activeDiet)})` }), icon: '✨' }] : []),
       { id: 'snack_free', label: t('food.filter_snack_free', { defaultValue: 'Lekkie (<5g W)' }), icon: '🌱' },
       { id: 'high_protein', label: t('food.filter_high_protein', { defaultValue: 'Wysokobiałkowe (≥15g B)' }), icon: '🍗' },
       { id: 'high_fiber', label: t('food.filter_high_fiber', { defaultValue: 'Bogate w błonnik (≥5g Bł)' }), icon: '🌾' },
       { id: 'fast_carbs', label: t('food.filter_fast_carbs', { defaultValue: 'Szybka energia' }), icon: '⚡' },
     ].map((f) => (
       <button
         key={f.id}
         onClick={() => {
           if (!hasMovedNutrientRef.current) {
             Haptics.selectionStart();
             setActiveNutrientFilter(f.id as NutrientFilter);
           }
         }}
         className={cn(
           "shrink-0 px-3.5 py-2 rounded-full text-[10px] font-black uppercase tracking-wider transition-all flex items-center gap-1.5 active:scale-95 cursor-pointer",
           activeNutrientFilter === f.id
             ? "bg-accent-500 text-white shadow-md shadow-accent-500/20"
             : "bg-slate-100/85 dark:bg-slate-900/75 text-slate-600 dark:text-slate-300 hover:bg-slate-200/80 dark:hover:bg-slate-800/80"
         )}
       >
         {f.icon && <span className="text-xs">{f.icon}</span>}
         <span>{f.label}</span>
       </button>
     ))}
   </div>

   <button
     type="button"
     onClick={() => scrollNutrientSide('right')}
     className="hidden sm:flex absolute right-0 z-10 w-6 h-6 -mr-1 rounded-full bg-white/95 dark:bg-slate-900/95 shadow-md items-center justify-center text-slate-600 dark:text-slate-300 hover:text-accent-600 dark:hover:text-accent-400 hover:scale-105 active:scale-95 transition-all cursor-pointer opacity-70 hover:opacity-100"
     title={t('auto.food_scroll_filt_right', { defaultValue: "Przewiń filtry w prawo" })}
   >
     <ChevronRight size={14} />
   </button>
 </div>
 </div>

 {(isSearchingOnline || isAnalyzingPhoto) && (
   <div className="flex items-center justify-center gap-3 py-3 px-4 rounded-[1.5rem] bg-slate-100/85 dark:bg-slate-900/75">
     <CureWaveLoader />
     <span className="text-xs font-bold text-slate-500 dark:text-slate-400">
       {isAnalyzingPhoto
         ? t('camera.scanning_food_subtitle', { defaultValue: 'Rozpoznawanie produktu w bazie AI...' })
         : t('food.searching_online', { defaultValue: 'Szukam w bazie online AI...' })}
     </span>
   </div>
 )}

 <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5 will-change-transform pixel-stretch-scroll">
 {filtered.length === 0 && !isSearchingOnline && !isAnalyzingPhoto && (
   <div
     style={cureStaggerDelay(180, motionEnabled).style}
     className={cn(
       "col-span-full p-8 rounded-[2rem] bg-slate-100/85 dark:bg-slate-900/65 text-center space-y-3",
       cureStaggerDelay(180, motionEnabled).className
     )}
   >
     <p className="text-sm font-black text-slate-700 dark:text-slate-200">
       {t('food.no_results', { defaultValue: 'Nie znaleziono pasujących produktów' })}
     </p>
     <div className="flex items-center justify-center gap-2 flex-wrap">
       {(searchTerm || activeCategory !== 'Wszystko' || activeNutrientFilter !== 'all') && (
         <button
           type="button"
           onClick={() => {
             Haptics.light();
             setSearchTerm('');
             setActiveCategory('Wszystko');
             setActiveNutrientFilter('all');
           }}
           className="px-4 py-2 rounded-full bg-white dark:bg-slate-800 text-xs font-black text-slate-700 dark:text-slate-200 shadow-xs active:scale-95 transition-all cursor-pointer"
         >
           {t('food.reset_filters', { defaultValue: 'Wyczyść filtry' })}
         </button>
       )}
       {searchTerm.trim() && (
         <button
           type="button"
           onClick={() => {
             Haptics.medium();
             handleOnlineSearch();
           }}
           className="px-4 py-2 rounded-full bg-accent-600 text-white text-xs font-black shadow-xs active:scale-95 transition-all cursor-pointer inline-flex items-center gap-1.5"
         >
           <Globe size={14} />
           <span>{t('food.search_ai_online', { defaultValue: 'Szukaj w Internecie (AI)' })}</span>
         </button>
       )}
     </div>
   </div>
 )}
 {filtered.slice(0, visibleCount).map((p, idx) => {
 const isCustom = p.author === user?.uid && !p.isCommunity;
 const isOwnCommunity = p.author === user?.uid && p.isCommunity;
 const itemKey = p.id || p.name || `food-item-${idx}`;
 const cardEnter = idx < 12 ? cureStaggerDelay(190 + idx * 28, motionEnabled) : { className: '', style: undefined };

 const content = (
 <div
 onClick={() => {
 onAddToPlate?.(p);
 }}
 className="bg-white/95 dark:bg-slate-900/75 p-4 sm:p-5 rounded-[1.75rem] border-0 shadow-[0_6px_18px_-8px_rgba(15,23,42,0.1)] dark:shadow-[0_10px_22px_-10px_rgba(0,0,0,0.55)] flex justify-between items-center group mb-2 cursor-pointer hover:shadow-md active:scale-[0.99] transition-[transform,box-shadow]"
 >
 <div className="flex-1 min-w-0 pr-4">
 <div className="flex items-center gap-2 mb-1 flex-wrap">
 <h4 className="font-black text-sm dark:text-white truncate">
 {getProductName(p, i18n.language)}
 </h4>
 {getDietBadge(p, activeDiet)}
 {p.isCommunity && (
 <span className="text-[8px] font-black px-2 py-0.5 rounded-full uppercase tracking-widest bg-accent-50 dark:bg-accent-950 text-accent-500">
 
 {t('auto.społeczność', { defaultValue: i18n.t('auto.spolecznosc', { defaultValue: "Społeczność" }) })}
 </span>
 )}
 {(isCustom || isOwnCommunity) && (
 <span className="text-[8px] font-black px-2 py-0.5 rounded-full uppercase tracking-widest bg-emerald-50 dark:bg-emerald-950 text-emerald-500">
 
 {t('auto.własne', { defaultValue: i18n.t('auto.wlasne', { defaultValue: "Własne" }) })}
 </span>
 )}
 <span
 className={cn(
 "text-[8px] font-black px-2 py-0.5 rounded-full uppercase tracking-widest",
 typeof p.gi === 'number' && p.gi <= 55
 ? "bg-emerald-50 dark:bg-emerald-950 text-emerald-500"
 : typeof p.gi === 'number' && p.gi < 70
 ? "bg-amber-50 dark:bg-amber-950 text-amber-500"
 : "bg-rose-50 dark:bg-rose-950 text-rose-500",
 )}
 >
 
 {t('auto.ig', { defaultValue: 'IG:' })} {typeof p.gi === 'number' ? p.gi : "??"}
 </span>
 {(() => {
 if (typeof p.gi !== 'number') return null;
 const glValue = (Number(p.carbs) * Number(p.gi)) / 100;
 return (
 <span
 className={cn(
 "text-[8px] font-black px-2 py-0.5 rounded-full uppercase tracking-widest",
 glValue <= 10
 ? "bg-emerald-50 dark:bg-emerald-950 text-emerald-500"
 : glValue < 20
 ? "bg-amber-50 dark:bg-amber-950 text-amber-500"
 : "bg-rose-50 dark:bg-rose-950 text-rose-500",
 )}
 >
 
 {t('auto.łg', { defaultValue: i18n.t('auto.lg', { defaultValue: "ŁG:" }) })} {glValue.toFixed(1)}
 </span>
 );
 })()}
 </div>
 <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">
 
 {t('auto.w', { defaultValue: 'W:' })} {Number(p.carbs || 0).toFixed(1).replace(/\.0$/, "")}g {p.polyols ? `(w tym ${p.polyols}g pol.) ` : ''}{t('auto.b', { defaultValue: '| B:' })} {Number(p.protein || 0).toFixed(1).replace(/\.0$/, "")}{t('auto.g_t', { defaultValue: 'g | T:' })} {Number(p.fat || 0).toFixed(1).replace(/\.0$/, "")}{t('auto.g_w_100g', { defaultValue: 'g (w 100g)' })}
 </p>
 </div>
 </div>
 );

 const isDeletable =
 p.author === user?.uid || p.id?.startsWith("custom_");

 if (isDeletable && p.id) {
 return (
 <div
 key={itemKey}
 style={cardEnter.style}
 className={cn("cv-auto", cardEnter.className)}
 >
 <SwipeableItem
 key={`swipe-${itemKey}`}
 id={p.id}
 onDelete={async () => {
 try {
 if (p.id) {
 await dbService.deleteFoodProduct(p.id);
 }
 await deleteDoc(doc(db, "users", getEffectiveUid(user), "customProducts", p.id!));
 queryClient.invalidateQueries({ queryKey: ['customProducts'] });
 } catch (err) {
 console.error("Delete product failed:", err);
 }
 }}
 >
 {content}
 </SwipeableItem>
 </div>
 );
 }

 return (
 <div
 key={itemKey}
 style={cardEnter.style}
 className={cn("cv-auto", cardEnter.className)}
 >
 {content}
 </div>
 );
 })}

 {visibleCount < filtered.length && (
   <div className="col-span-full pt-2 pb-6 text-center">
     <button
       onClick={() => {
         Haptics.light();
         setVisibleCount((prev) => Math.min(prev + 40, filtered.length));
       }}
       className="w-full sm:w-auto sm:px-8 py-3.5 px-4 rounded-full bg-white/95 dark:bg-slate-900/85 text-xs font-black text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-all border-0 shadow-sm active:scale-95 cursor-pointer"
     >
       {t('common.loadMore', { defaultValue: 'Pokaż więcej produktów' })} ({filtered.length - visibleCount} pozostało)
     </button>
   </div>
 )}
 </div>
 </div>
 );
}

