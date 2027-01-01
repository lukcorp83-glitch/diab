import { useAppStore } from '../../stores/useAppStore';
import { useShallow } from 'zustand/react/shallow';
import React from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence, MotionConfig } from "motion/react";
import { cn, scrollMainToTop } from "../../lib/utils";
import { Haptics } from '../../lib/haptics';
import { useTranslation } from "react-i18next";
import i18n from "../../i18n";
import { APP_VERSION, IS_BETA_CHANNEL } from "../../constants";
import { Toaster, toast, ToastBar } from "react-hot-toast";
import {
  Activity,
  LogOut,
  Moon,
  Sun,
  Menu,
  ArrowLeft,
  Home,
  CheckCircle2,
  X,
  TrendingUp,
  LayoutDashboard,
  Utensils,
  Plus,
  Beaker,
  History,
  Apple,
  Search,
  Camera,
  MessageSquare,
  Zap,
  Globe,
  Database,
  User,
  BarChart2,
  Pill,
  Signal,
  Bell,
  Plane,
  Trophy,
  Gamepad2,
  ShoppingBag,
  BookOpen,
  Dumbbell,
  Calculator,
  ChevronLeft,
} from "lucide-react";
import { doc, setDoc, addDoc, collection, serverTimestamp, query, onSnapshot } from "firebase/firestore";
import { db } from "../../lib/firebase";
import { getEffectiveUid } from "../../lib/utils";
import { dbService } from "../../services/databaseService";

import { NotificationListenerSync } from "../NotificationListenerSync";
import RemoteAlertsListener from "../RemoteAlertsListener";
import { MeshBackground } from "./MeshBackground";
import Sidebar from "../Sidebar";
import Logo from "../Logo";
import QuickStatusPopup from "../QuickStatusPopup";
const OnboardingTutorial = React.lazy(() => import("../OnboardingTutorial"));
const PrivacyPopup = React.lazy(() => import("../PrivacyPopup"));
const ChangelogPopup = React.lazy(() => import("../ChangelogPopup"));
const NewYearIntroModal = React.lazy(() => import("../common/NewYearIntroModal"));
const UpdateModal = React.lazy(() => import("../UpdateModal"));
const BedsideClockModal = React.lazy(() => import("../BedsideClockModal"));
import NotificationCenter from "../NotificationCenter";
const NotebookManager = React.lazy(() => import("../NotebookManager"));
import GlikoSenseIcon from "../GlikoSenseIcon";
import { NavButton } from "./NavButton";
import { DynamicActionCapsule } from "./DynamicActionCapsule";
import { useMealPlateStore } from "../../stores/useMealPlateStore";
import { resolveNavSlot, getNavSlotIcon } from "../../constants/navSlots";
import { prefetchTab } from "../../lib/tabPrefetch";
import { CURE_SPRING_SOFT } from "../../lib/cureMotion";
import { CureSkeleton } from "../common/CureSkeleton";

export function AppLayout({
  children,
  userSettings,
  user,
  lastGlucoseValue,
  changeTab,
  handleLogout,
  toggleTheme,
  tabVariants,
  handleSwipe,
  logs,
  pumpStatus,
  getEffectiveIOB,
  handleAcceptPrivacy,
  handleCloseChangelog,
  setUserSettings,
  mainRef,
  mealProgress
}: any) {
  const {
    theme,
    isShortcutMode,
    isOffline,
    authError,
    isSidebarOpen,
    setIsSidebarOpen,
    activeTab,
    direction,
    showTutorial,
    setShowTutorial,
    showPrivacyPopup,
    setShowPrivacyPopup,
    showChangelog,
    setShowChangelog,
    showStatusPopup,
    setShowStatusPopup,
    isKeyboardOpen,
    setInitialAction,
    profileCategory,
    setProfileCategory,
    showBedsideClock,
    setShowBedsideClock
  } = useAppStore(useShallow((s) => ({
    theme: s.theme,
    isShortcutMode: s.isShortcutMode,
    isOffline: s.isOffline,
    authError: s.authError,
    isSidebarOpen: s.isSidebarOpen,
    setIsSidebarOpen: s.setIsSidebarOpen,
    activeTab: s.activeTab,
    direction: s.direction,
    showTutorial: s.showTutorial,
    setShowTutorial: s.setShowTutorial,
    showPrivacyPopup: s.showPrivacyPopup,
    setShowPrivacyPopup: s.setShowPrivacyPopup,
    showChangelog: s.showChangelog,
    setShowChangelog: s.setShowChangelog,
    showStatusPopup: s.showStatusPopup,
    setShowStatusPopup: s.setShowStatusPopup,
    isKeyboardOpen: s.isKeyboardOpen,
    setInitialAction: s.setInitialAction,
    profileCategory: s.profileCategory,
    setProfileCategory: s.setProfileCategory,
    showBedsideClock: s.showBedsideClock,
    setShowBedsideClock: s.setShowBedsideClock,
  })));
  const { t } = useTranslation();
  const rawSharedPlate = useMealPlateStore((state) => state.plate);
  const sharedPlate = Array.isArray(rawSharedPlate) ? rawSharedPlate : [];

  const [shortcuts, setShortcuts] = React.useState<any[]>([]);
  const [avatarError, setAvatarError] = React.useState(false);

  const currentNavSlot = React.useMemo(() => {
    const slotId = userSettings?.customNavSlot || 'assistant';
    return resolveNavSlot(slotId, !!userSettings?.childMode, userSettings?.treatmentMode || 'insulin');
  }, [userSettings?.customNavSlot, userSettings?.childMode, userSettings?.treatmentMode]);

  const isCustomSlotActive = React.useMemo(() => {
    if (currentNavSlot.id === 'bedside_clock') return false;
    if (currentNavSlot.category) {
      return activeTab === 'profile' && profileCategory === currentNavSlot.category;
    }
    return activeTab === currentNavSlot.tab;
  }, [currentNavSlot, activeTab, profileCategory]);

  const isProfileTabActive = React.useMemo(() => {
    if (activeTab !== 'profile') return false;
    if (currentNavSlot.category && profileCategory === currentNavSlot.category) return false;
    return true;
  }, [activeTab, currentNavSlot.category, profileCategory]);

  const handleCustomSlotClick = () => {
    if (currentNavSlot.id === 'bedside_clock') {
      setShowBedsideClock(true);
      return;
    }
    if (currentNavSlot.category) {
      setProfileCategory(currentNavSlot.category);
      handleNavClick('profile');
    } else {
      setProfileCategory(null);
      handleNavClick(currentNavSlot.tab);
    }
  };

  const [isV2Nav, setIsV2Nav] = React.useState<boolean>(() => {
    try {
      return localStorage.getItem('gliko_dashboard_v2') === 'true';
    } catch {
      return false;
    }
  });
  React.useEffect(() => {
    const syncV2 = (e?: Event) => {
      try {
        if (e instanceof CustomEvent && typeof e.detail === 'boolean') {
          setIsV2Nav(e.detail);
        } else {
          setIsV2Nav(localStorage.getItem('gliko_dashboard_v2') === 'true');
        }
      } catch {}
    };
    window.addEventListener('gliko_dashboard_v2_change', syncV2);
    window.addEventListener('storage', syncV2);
    return () => {
      window.removeEventListener('gliko_dashboard_v2_change', syncV2);
      window.removeEventListener('storage', syncV2);
    };
  }, []);

  const photoUrl = React.useMemo(() => {
    if (!user || user.isAnonymous) return null;
    return user.photoURL || user.providerData?.[0]?.photoURL || null;
  }, [user]);

  React.useEffect(() => {
    setAvatarError(false);
  }, [photoUrl]);

  const [showNewYearIntro, setShowNewYearIntro] = React.useState(false);
  React.useEffect(() => {
    const onOpenIntro = () => setShowNewYearIntro(true);
    window.addEventListener('openNewYearIntro', onOpenIntro);

    let timer: ReturnType<typeof setTimeout> | null = null;
    try {
      const now = new Date();
      const isJan2027 = now.getFullYear() === 2027 && now.getMonth() === 0;
      const seen = localStorage.getItem('gliko_ny2027_seen') === '1';
      if (isJan2027 && !seen && !showChangelog && !showPrivacyPopup) {
        timer = setTimeout(() => setShowNewYearIntro(true), 700);
      }
    } catch {}

    return () => {
      window.removeEventListener('openNewYearIntro', onOpenIntro);
      if (timer) clearTimeout(timer);
    };
  }, [showChangelog, showPrivacyPopup]);

  const userInitial = React.useMemo(() => {
    if (user?.displayName) return user.displayName.trim().charAt(0).toUpperCase();
    if (user?.email) return user.email.trim().charAt(0).toUpperCase();
    if (userSettings?.userName) return userSettings.userName.trim().charAt(0).toUpperCase();
    return null;
  }, [user, userSettings?.userName]);

  React.useEffect(() => {
    if (!user) return;
    const q = query(
      collection(
        db,
        "users",
        getEffectiveUid(user),
        "shortcuts",
      ),
    );
    const unsubscribe = onSnapshot(q, (snapshot) => {
      setShortcuts(snapshot.docs.map((doc) => ({ id: doc.id, ...doc.data() })));
    });
    return () => unsubscribe();
  }, [user]);

  React.useEffect(() => {
    const resetScroll = () => {
      if (mainRef && mainRef.current) {
        mainRef.current.scrollTop = 0;
      }
      scrollMainToTop('auto');
    };
    resetScroll();
    const rafId = window.requestAnimationFrame(resetScroll);
    const timerId = window.setTimeout(resetScroll, 60);
    return () => {
      window.cancelAnimationFrame(rafId);
      window.clearTimeout(timerId);
    };
  }, [activeTab, profileCategory, mainRef]);

  const handleNavClick = (tabKey: string) => {
    if (activeTab === tabKey) {
      if (mainRef && mainRef.current) {
        mainRef.current.scrollTo({ top: 0, behavior: "smooth" });
        Haptics.light();
      }
    } else {
      changeTab(tabKey);
    }
  };

  const tabOrder = ['chart', 'dashboard', 'database', 'meal', 'ai', 'profile'];
  const prevTabRef = React.useRef<string>(activeTab);
  const tabDirection = React.useMemo(() => {
    const prevIdx = tabOrder.indexOf(prevTabRef.current);
    const nextIdx = tabOrder.indexOf(activeTab);
    if (prevIdx === -1 || nextIdx === -1 || prevIdx === nextIdx) return 1;
    return nextIdx > prevIdx ? 1 : -1;
  }, [activeTab]);

  React.useEffect(() => {
    prevTabRef.current = activeTab;
  }, [activeTab]);

  const handleQuickAdd = async (s: any) => {
    if (s.carbs > 0) {
      if (!user) return;
      Haptics.medium();
      try {
        const payload = {
          type: "meal", createdAt: serverTimestamp(), source: "manual", value: s.carbs,
          timestamp: Date.now(),
          notes: i18n.t('auto.szybki_wybor_var0', { defaultValue: "Szybki wybór: {{var0}}", var0: s.name }),
          items: [{ name: s.name, carbs: s.carbs }],
        };
        const docRef = await addDoc(collection(db, "users", getEffectiveUid(user), "logs"), payload);
        await dbService.saveLog({ ...payload, id: docRef.id });
        toast.success(i18n.t('auto.dodano_var0', { defaultValue: "Dodano: {{var0}}", var0: s.name }), { icon: '🍽️', id: 'quick-add' });
      } catch (error) {
        toast.error(i18n.t('auto.błąd_podczas_zapisywan', { defaultValue: "Błąd podczas zapisywania" }));
      }
    }
  };

  return (
    <MotionConfig
      reducedMotion={userSettings?.ecoMode ? "always" : "user"}
      transition={CURE_SPRING_SOFT}
    >
      <div
        className={cn(
          "h-full h-[100dvh] max-h-[100dvh] flex flex-col transition-colors duration-500 overflow-hidden relative z-10",
          userSettings?.ecoMode && "eco-mode",
          isShortcutMode 
            ? "bg-transparent dark:bg-transparent"
            : (userSettings?.glassmorphismEnabled
                ? "bg-transparent dark:bg-transparent"
                : "bg-slate-50 dark:bg-[var(--app-bg-dark,#0f172a)]"),
        )}
      >
        <NotificationListenerSync user={user} />
        <RemoteAlertsListener />
        {!isShortcutMode && (
          <MeshBackground
            lastGlucose={lastGlucoseValue}
            isGlassmorphic={userSettings?.glassmorphismEnabled || false}
            ecoMode={userSettings?.ecoMode || false}
          />
        )}
        {!isShortcutMode && isOffline && (
          <motion.div
            initial={{ y: -50 }}
            animate={{ y: 0 }}
            className="bg-slate-900/80 dark:bg-slate-950/80 text-white text-[9px] font-black uppercase text-center py-2.5 z-[100] flex items-center justify-center gap-2 sticky top-0 backdrop-blur-xl border-b border-white/5"
          >
            <div className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-pulse" />
            <span className="tracking-widest">
              {t('auto.tryb_offline_funkcje_mogą_być_ogran', { defaultValue: i18n.t('auto.tryb_offline_funkcje_moga', { defaultValue: "Tryb Offline - Funkcje mogą być ograniczone" }) })}
            </span>
          </motion.div>
        )}
        {authError && user && (
          <motion.div
            initial={{ y: -50 }}
            animate={{ y: 0 }}
            className="bg-rose-500/90 text-white text-[9px] font-black uppercase text-center py-2.5 z-[100] flex items-center justify-center gap-2 sticky top-0 backdrop-blur-xl border-b border-white/10"
          >
            <Activity size={12} />
            <span className="tracking-widest">{authError}</span>
          </motion.div>
        )}
        {/* Header */}
        {!isShortcutMode && (
          <header className="bg-white/40 dark:bg-slate-950/75 backdrop-blur-lg p-4 sticky top-0 z-40 border-b border-black/5 dark:border-white/5 pt-12 transition-colors">
            <div className="flex justify-between items-center max-w-md md:max-w-5xl lg:max-w-7xl mx-auto">
              <div className="flex items-center gap-2.5 sm:gap-4 min-w-0">
                {isV2Nav && activeTab !== 'dashboard' ? (
                  <button
                    type="button"
                    onClick={() => {
                      Haptics.light();
                      handleNavClick('dashboard');
                    }}
                    aria-label="Wróć na Pulpit"
                    title="Wróć na Pulpit"
                    className="px-2.5 py-2 -ml-2 rounded-2xl bg-slate-100/90 dark:bg-slate-900/75 text-slate-700 dark:text-slate-200 hover:bg-slate-200/80 dark:hover:bg-slate-800 transition-all border-0 shadow-sm active:scale-90 flex items-center gap-1.5 shrink-0 cursor-pointer"
                  >
                    <ArrowLeft size={16} strokeWidth={2.5} />
                    <Home size={15} strokeWidth={2.3} className="sm:hidden" />
                    <span className="hidden sm:inline text-[11px] font-black">Pulpit</span>
                  </button>
                ) : (
                  <button
                    onClick={() => {
                      Haptics.medium();
                      setIsSidebarOpen(true);
                    }}
                    className="hidden md:flex p-2.5 -ml-2 rounded-2xl bg-slate-50 dark:bg-slate-900/50 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-all border border-transparent dark:border-slate-800 shadow-sm active:scale-90"
                  >
                    <Menu size={20} strokeWidth={2.5} />
                  </button>
                )}
                <div
                  className="flex items-center gap-3 cursor-pointer group active:scale-95 transition-transform"
                  onClick={() => {
                    Haptics.selection();
                    setShowStatusPopup(true);
                  }}
                >
                  <Logo className="w-10 h-10 drop-shadow-sm group-hover:rotate-12 transition-transform" />
                  <div>
                    <div
                      onClick={(e) => {
                        e.stopPropagation();
                        Haptics.medium();
                        setShowChangelog(true);
                      }}
                      title={t('auto.kliknij_aby_zobaczyć_co_nowego', { defaultValue: i18n.t('auto.kliknij_aby_zobaczyc_co_n', { defaultValue: "Kliknij, aby zobaczyć co nowego" }) })}
                      className="text-accent-500 hover:text-accent-400 text-[7px] font-black uppercase tracking-[0.2em] mt-1 opacity-90 flex items-center gap-1.5 font-mono cursor-pointer transition-colors hover:scale-105 active:scale-95"
                    >
                      <span className="w-1.5 h-1.5 rounded-full bg-accent-500 animate-pulse" />
                      <span>v{APP_VERSION}</span>
                      {IS_BETA_CHANNEL && (
                        <span className="px-1 py-0.2 text-[6.5px] font-black rounded bg-amber-500/20 text-amber-500 dark:text-amber-400 border border-amber-500/35">
                          BETA
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <React.Suspense fallback={<CureSkeleton className="w-8 h-8" />}>
                  <NotebookManager />
                </React.Suspense>
                <NotificationCenter userSettings={userSettings} theme={theme} setUserSettings={setUserSettings} />
                <button
                  onClick={() => {
                    Haptics.light();
                    toggleTheme();
                  }}
                  className="p-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-accent-400 border border-transparent dark:border-slate-700 transition-all active:scale-90"
                >
                  {theme === "light" ? <Moon size={18} /> : <Sun size={18} />}
                </button>
                {/* Zawsze widoczny awatar / profil użytkownika */}
                <button
                  onClick={() => {
                    Haptics.light();
                    setProfileCategory('account');
                    changeTab('profile');
                  }}
                  title={user?.email || user?.displayName || (user?.isAnonymous ? t('auto.gosc', { defaultValue: 'Gość' }) : t('auto.profil', { defaultValue: 'Profil' }))}
                  className="relative flex items-center justify-center w-8 h-8 rounded-full bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700/80 hover:border-accent-500/60 transition-all active:scale-90 shadow-sm shrink-0 overflow-visible ml-1"
                >
                  {photoUrl && !avatarError ? (
                    <img
                      src={photoUrl}
                      alt="Profile"
                      referrerPolicy="no-referrer"
                      crossOrigin="anonymous"
                      onError={() => {
                        console.warn("[AppLayout] Avatar image failed to load from:", photoUrl);
                        setAvatarError(true);
                      }}
                      className="w-full h-full rounded-full object-cover border border-accent-500/30"
                    />
                  ) : userInitial ? (
                    <span className="text-xs font-black text-accent-500 dark:text-accent-400 font-mono select-none">
                      {userInitial}
                    </span>
                  ) : (
                    <User size={15} className="text-slate-500 dark:text-slate-400" />
                  )}
                  {/* Dioda statusu online */}
                  <span className={cn(
                    "absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full border-2 border-white dark:border-slate-900 shadow-sm",
                    user?.isAnonymous ? "bg-amber-400" : (isOffline ? "bg-slate-400" : "bg-emerald-500 animate-pulse")
                  )} />
                </button>
              </div>
            </div>
          </header>
        )}

        <Sidebar
          isOpen={isSidebarOpen}
          onClose={() => setIsSidebarOpen(false)}
          activeTab={activeTab}
          changeTab={changeTab}
          onAction={(action) => {
            if (action === "bedside_clock" || action === "dash_bedside") {
              setShowBedsideClock(true);
            } else {
              setInitialAction(action);
            }
          }}
          theme={theme}
          isChildMode={userSettings?.childMode}
          settings={userSettings}
        />

        {/* Dyskretny boczny uchwyt w stylu Samsung Edge (portal do body, z płynną animacją zsynchronizowaną z panelem) */}
        {typeof document !== 'undefined' && createPortal(
          <AnimatePresence>
            {!isShortcutMode && !isSidebarOpen && !isKeyboardOpen && (
              <motion.div
                key="edge-menu-handle"
                role="button"
                tabIndex={0}
                aria-label={t('nav.more', { defaultValue: 'Menu' })}
                title={t('nav.more', { defaultValue: 'Menu' })}
                initial={{ opacity: 0, x: 14, scale: 0.85 }}
                animate={{ opacity: 1, x: 0, scale: 1 }}
                exit={{ opacity: 0, x: 14, scale: 0.8 }}
                whileTap={{ scale: 0.9, x: -3 }}
                transition={{ type: 'spring', stiffness: 380, damping: 28 }}
                onClick={() => {
                  Haptics.light();
                  setIsSidebarOpen(true);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    Haptics.light();
                    setIsSidebarOpen(true);
                  }
                }}
                className="md:hidden fixed right-0 bottom-32 z-[90] w-8 h-20 flex items-center justify-end cursor-pointer select-none group"
              >
                <span className="w-5 h-16 rounded-l-2xl bg-slate-800/65 dark:bg-slate-900/75 group-hover:bg-accent-500 group-active:bg-accent-500 text-white/90 dark:text-slate-100 ring-1 ring-white/25 dark:ring-white/15 backdrop-blur-md flex items-center justify-center transition-colors shadow-lg">
                  <ChevronLeft size={14} strokeWidth={2.5} className="-ml-0.5 transition-transform group-hover:-translate-x-0.5" />
                </span>
              </motion.div>
            )}
          </AnimatePresence>,
          document.body
        )}

        {/* Main Content */}
        <main
          ref={mainRef}
          className="flex-1 max-w-md md:max-w-5xl lg:max-w-7xl mx-auto w-full relative overflow-y-auto overscroll-y-auto overflow-x-hidden no-scrollbar"
        >
          <motion.div
            key={activeTab}
            initial={userSettings?.ecoMode ? false : { x: tabDirection * 16, opacity: 0 }}
            animate={{ x: 0, opacity: 1 }}
            transition={userSettings?.ecoMode ? { duration: 0 } : { duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
            className="w-full min-h-full p-4 pb-32 flex flex-col"
          >
            {children}
          </motion.div>
        </main>
        {/* Navigation */}
        {!isShortcutMode && (
          <nav className={cn(
            "fixed bottom-[max(1rem,env(safe-area-inset-bottom,1rem))] left-4 right-4 z-50 transition-[transform,opacity] duration-300 select-none",
            isV2Nav
              ? "pointer-events-none"
              : "glass backdrop-blur-xl border border-black/5 dark:border-white/10 rounded-[2rem] shadow-2xl",
            isKeyboardOpen ? "opacity-0 pointer-events-none translate-y-24" : "opacity-100 translate-y-0"
          )}>
            <div className={cn(
              "max-w-md md:max-w-5xl lg:max-w-7xl mx-auto flex items-center h-20 px-2 group relative",
              isV2Nav ? "justify-center" : "justify-around"
            )}>
              {!isV2Nav && (
                <>
                  <NavButton
                    active={activeTab === "chart"}
                    onClick={() => handleNavClick("chart")}
                    icon={<Activity />}
                    label={t("nav.chart")}
                    ecoMode={userSettings?.ecoMode}
                  />
                  <NavButton
                    active={activeTab === "dashboard"}
                    onClick={() => handleNavClick("dashboard")}
                    icon={<LayoutDashboard />}
                    label={t("nav.dashboard")}
                    ecoMode={userSettings?.ecoMode}
                  />
                  {!userSettings?.followerMode && (
                    <NavButton
                      active={activeTab === "database"}
                      onPointerDown={() => prefetchTab("database")}
                      onClick={() => handleNavClick("database")}
                      icon={<Database />}
                      label={t("sidebar.sections.database", { defaultValue: "Baza" })}
                      ecoMode={userSettings?.ecoMode}
                    />
                  )}
                </>
              )}
              
              {!userSettings?.followerMode && (
                  <DynamicActionCapsule 
                    lastGlucose={lastGlucoseValue ? Math.round(lastGlucoseValue) : null}
                    mealProgress={mealProgress}
                    shortcuts={shortcuts}
                    plateCount={Array.isArray(sharedPlate) ? sharedPlate.length : 0}
                    userSettings={userSettings}
                    getEffectiveIOB={getEffectiveIOB}
                    changeTab={changeTab}
                    user={user}
                    v2Mode={isV2Nav}
                    onClickMain={() => {
                      Haptics.light();
                      handleNavClick("meal");
                    }}
                    onQuickAdd={handleQuickAdd}
                  />
                )}

              {!isV2Nav && (
                <>
                  {!userSettings?.followerMode && (
                    <NavButton
                      active={activeTab === "ai"}
                      onPointerDown={() => prefetchTab("ai")}
                      onClick={() => handleNavClick("ai")}
                      icon={<GlikoSenseIcon size={24} isAnalyzing={activeTab === 'ai'} />}
                      label={"GlikoSense"}
                      ecoMode={userSettings?.ecoMode}
                    />
                  )}
                  {!userSettings?.followerMode && (
                    <NavButton
                      active={isCustomSlotActive}
                      onPointerDown={() => {
                        if (currentNavSlot.id !== 'bedside_clock') {
                          prefetchTab(currentNavSlot.category ? 'profile' : currentNavSlot.tab);
                        }
                      }}
                      onClick={handleCustomSlotClick}
                      icon={getNavSlotIcon(currentNavSlot.iconName, 22)}
                      label={t(currentNavSlot.labelKey, { defaultValue: currentNavSlot.defaultLabel })}
                      ecoMode={userSettings?.ecoMode}
                    />
                  )}
                  <NavButton
                    active={isProfileTabActive}
                    onPointerDown={() => prefetchTab("profile")}
                    onClick={() => {
                      setProfileCategory(null);
                      handleNavClick("profile");
                    }}
                    icon={<Menu />}
                    label={t("nav.more")}
                    ecoMode={userSettings?.ecoMode}
                  />
                </>
              )}
            </div>
          </nav>
        )}

        {/* Modals & Popups */}
        <React.Suspense fallback={null}>
          <UpdateModal />
          <BedsideClockModal
            isOpen={showBedsideClock}
            onClose={() => setShowBedsideClock(false)}
            logs={logs || []}
            userSettings={userSettings}
            pumpStatus={pumpStatus}
          />
          <Toaster
            position="top-center"
            containerStyle={{ top: 'max(env(safe-area-inset-top), 50px)' }}
            toastOptions={{
              className:
                "glass-card !text-slate-900 dark:!text-white !border-black/5 dark:!border-white/10 !shadow-2xl !rounded-[1.5rem] !text-[10px] !font-black !uppercase !tracking-widest !font-display !pl-6 !pr-2 !py-2 flex items-center justify-between min-w-[300px]",
              duration: 4000,
              success: {
                iconTheme: {
                  primary: "#10b981",
                  secondary: "#fff",
                },
              },
              error: {
                iconTheme: {
                  primary: "#f43f5e",
                  secondary: "#fff",
                },
              },
            }}
          >
            {(toastItem) => (
              <ToastBar toast={toastItem} style={{ padding: 0, background: 'transparent', boxShadow: 'none' }}>
                {({ icon, message }) => (
                  <div className="flex items-center gap-3 w-full">
                    {icon}
                    <div className="flex-1 min-w-0 pr-2">
                      {message}
                    </div>
                    {toastItem.type !== 'loading' && (
                      <button
                        onClick={() => toast.dismiss(toastItem.id)}
                        className="p-2 ml-auto rounded-xl hover:bg-rose-500/10 text-rose-500 transition-colors shrink-0 group flex items-center justify-center hover:scale-110 active:scale-95"
                        aria-label={t('auto.zamknij_powiadomienie', { defaultValue: 'Zamknij powiadomienie' })}
                      >
                        <X size={18} className="drop-shadow-sm group-hover:drop-shadow-md" strokeWidth={2.5} />
                      </button>
                    )}
                  </div>
                )}
              </ToastBar>
            )}
          </Toaster>
          <AnimatePresence>
            {showTutorial && (
              <OnboardingTutorial
                onComplete={async (mode) => {
                  setShowTutorial(false);
                  localStorage.setItem("hasSeenTutorial", "true");
                  localStorage.setItem("glikocontrol_privacy_accepted", "true");
                  setShowPrivacyPopup?.(false);
                  handleAcceptPrivacy?.();
                  localStorage.setItem("treatmentMode", mode); // Fallback offline
                  
                  setUserSettings((prev) => ({ 
                    ...(prev || {}), 
                    treatmentMode: mode 
                  }));

                  if (user) {
                    try {
                      await setDoc(
                        doc(
                          db,
                          "users",
                          getEffectiveUid(user),
                          "settings",
                          "profile",
                        ),
                        { treatmentMode: mode },
                        { merge: true },
                      );
                    } catch (e) {
                      console.error("Failed to save treatmentMode", e);
                    }
                  }
                }}
              />
            )}
            {showPrivacyPopup && <PrivacyPopup onAccept={handleAcceptPrivacy} />}
            {showChangelog && <ChangelogPopup onClose={handleCloseChangelog} />}
          </AnimatePresence>

          <QuickStatusPopup
            isOpen={showStatusPopup}
            onClose={() => setShowStatusPopup(false)}
            lastGlucose={lastGlucoseValue}
            iob={getEffectiveIOB(logs, pumpStatus, userSettings?.dia || 4)}
          />

          <NewYearIntroModal
            isOpen={showNewYearIntro}
            onClose={() => setShowNewYearIntro(false)}
          />
        </React.Suspense>
      </div>
    </MotionConfig>
  );
}
