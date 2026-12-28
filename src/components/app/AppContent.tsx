import { useAuthStore } from "../../stores/useAuthStore";
import { useUserSettings, usePetStatus, useNightscoutSettings } from "../../hooks/queries/useProfileData";
import { useLogsStore } from "../../stores/useLogsStore";
import { useAppStore } from '../../stores/useAppStore';
import { useShallow } from 'zustand/react/shallow';
import React from 'react';
import { cn } from "../../lib/utils";
import { useMealPlateStore } from "../../stores/useMealPlateStore";
import { LocalErrorBoundary } from "../LocalErrorBoundary";
import { DEFAULT_SETTINGS } from "../../constants";
import { TAB_LOADERS, recordTabVisit, scheduleSmartPrefetch } from "../../lib/tabPrefetch";

import Dashboard from "../Dashboard";
import ChartFullView from "../ChartFullView";
import FloatingChatCapsule from "../common/FloatingChatCapsule";

const BolusCalculator = React.lazy(TAB_LOADERS.bolus);
const MealPlate = React.lazy(TAB_LOADERS.meal);
const NutritionHub = React.lazy(TAB_LOADERS.nutrition);
const AiReports = React.lazy(TAB_LOADERS.ai);
const Profile = React.lazy(TAB_LOADERS.profile);
const Achievements = React.lazy(TAB_LOADERS.achievements);
const HistoryView = React.lazy(TAB_LOADERS.history);
const GlikoGames = React.lazy(TAB_LOADERS.games);
const GlikoChat = React.lazy(TAB_LOADERS.chat);
const GlikoAssistant = React.lazy(TAB_LOADERS.assistant);
const InsulinDetective = React.lazy(TAB_LOADERS.insulin_detective);
const Diets = React.lazy(TAB_LOADERS.diets);
const JetLagMode = React.lazy(TAB_LOADERS.travel);

function useIsDesktop(): boolean {
  const [isDesktop, setIsDesktop] = React.useState<boolean>(() =>
    typeof window !== "undefined" ? window.matchMedia("(min-width: 1024px)").matches : false
  );

  React.useEffect(() => {
    if (typeof window === "undefined") return;
    const mq = window.matchMedia("(min-width: 1024px)");
    const onChange = (e: MediaQueryListEvent) => setIsDesktop(e.matches);
    setIsDesktop(mq.matches);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  return isDesktop;
}

const TabLoadingFallback = () => (
  <div className="w-full min-h-[240px] flex items-center justify-center">
    <div className="w-7 h-7 rounded-full border-2 border-accent-500/30 border-t-accent-500 animate-spin" />
  </div>
);

export const AppContent = (props: any) => {
  const {
    assistantMessages, setAssistantMessages, isAssistantTyping, sendAssistantMessage,
    handleLogout, wsDevices, kickDevice, toggleTheme, pumpStatus: propPumpStatus
  } = props;

  const { user } = useAuthStore();
  const { data: userSettings = null } = useUserSettings(user) as any;
  const pumpStatus = propPumpStatus || null;
  const { data: petData = null } = usePetStatus(user);

  const { data: nsSettings = null } = useNightscoutSettings(user);
  const nsUrl = nsSettings?.url || "";
  const nsSecret = nsSettings?.secret || "";
  
  const logs = useLogsStore((state) => state.logs);

  const {
    activeTab,
    setActiveTab: changeTab,
    theme,
    initialAction,
    setInitialAction,
    syncStatus,
    isShortcutMode
  } = useAppStore(useShallow((s) => ({
    activeTab: s.activeTab,
    setActiveTab: s.setActiveTab,
    theme: s.theme,
    initialAction: s.initialAction,
    setInitialAction: s.setInitialAction,
    syncStatus: s.syncStatus,
    isShortcutMode: s.isShortcutMode,
  })));
  const rawSharedPlate = useMealPlateStore((state) => state.plate);
  const sharedPlate = Array.isArray(rawSharedPlate) ? rawSharedPlate : [];
  const setSharedPlate = useMealPlateStore((state) => state.setPlate);
  const isDesktop = useIsDesktop();
  const [useV2Layout, setUseV2Layout] = React.useState<boolean>(() => {
    try {
      return localStorage.getItem('gliko_dashboard_v2') === 'true';
    } catch {
      return false;
    }
  });
  React.useEffect(() => {
    const onV2Change = (e: Event) => {
      const detail = (e as CustomEvent<boolean>).detail;
      if (typeof detail === 'boolean') {
        setUseV2Layout(detail);
      } else {
        try {
          setUseV2Layout(localStorage.getItem('gliko_dashboard_v2') === 'true');
        } catch {}
      }
    };
    const onStorage = (e: StorageEvent) => {
      if (e.key === 'gliko_dashboard_v2') setUseV2Layout(e.newValue === 'true');
    };
    window.addEventListener('gliko_dashboard_v2_change', onV2Change);
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener('gliko_dashboard_v2_change', onV2Change);
      window.removeEventListener('storage', onStorage);
    };
  }, []);
  const [hasMountedDashboard, setHasMountedDashboard] = React.useState(
    () => activeTab === "dashboard" || activeTab === "chart"
  );

  React.useEffect(() => {
    if (activeTab === "dashboard" || activeTab === "chart") {
      setHasMountedDashboard(true);
    }
    recordTabVisit(activeTab);
  }, [activeTab]);

  React.useEffect(() => {
    return scheduleSmartPrefetch(2500);
  }, []);

  const isDashboardGroupActive = activeTab === "dashboard" || activeTab === "chart";

  const content = (
    <LocalErrorBoundary>
      <React.Suspense fallback={<TabLoadingFallback />}>
      <div className="flex-1 w-full relative z-0">
        {/* 1. Grupa 1: Wykres i Pulpit (utrzymujemy Pulpit w pamięci, by powrót był natychmiastowy) */}
        {hasMountedDashboard && (
          <div className={cn("w-full", !isDashboardGroupActive && "hidden")}>
            {(!isDesktop || useV2Layout) ? (
              <div className="w-full">
                <div className={cn("w-full", activeTab !== "dashboard" && "hidden")}>
                  <Dashboard
                    setTab={changeTab}
                    theme={theme}
                    initialAction={initialAction}
                    onClearInitialAction={() => setInitialAction(null)}
                    onAction={(action) => setInitialAction(action)}
                    pumpStatus={pumpStatus}
                    nsUrl={nsUrl}
                    nsSecret={nsSecret}
                    petData={petData}
                    syncStatus={syncStatus}
                    settings={userSettings || DEFAULT_SETTINGS}
                    isShortcutMode={isShortcutMode}
                  />
                </div>
                {activeTab === "chart" && (
                  <ChartFullView
                    settings={userSettings || DEFAULT_SETTINGS}
                    theme={theme}
                    setTab={changeTab}
                    pumpStatus={pumpStatus}
                  />
                )}
              </div>
            ) : (
              <div className="grid grid-cols-12 gap-6 w-full items-start">
                <div className="col-span-12 xl:col-span-8">
                  <ChartFullView
                    settings={userSettings || DEFAULT_SETTINGS}
                    theme={theme}
                    setTab={changeTab}
                    pumpStatus={pumpStatus}
                  />
                </div>
                <div className="col-span-12 xl:col-span-4">
                  <Dashboard
                    setTab={changeTab}
                    theme={theme}
                    initialAction={initialAction}
                    onClearInitialAction={() => setInitialAction(null)}
                    onAction={(action) => setInitialAction(action)}
                    pumpStatus={pumpStatus}
                    nsUrl={nsUrl}
                    nsSecret={nsSecret}
                    petData={petData}
                    syncStatus={syncStatus}
                    settings={userSettings || DEFAULT_SETTINGS}
                    isShortcutMode={isShortcutMode}
                  />
                </div>
              </div>
            )}
          </div>
        )}

        {/* 2. Grupa 2: Baza i Talerz (Centrum Żywienia) */}
        {["database", "meal"].includes(activeTab) && !userSettings?.followerMode && (
          !isDesktop ? (
            <div className="w-full">
              <NutritionHub
                key="nutrition-hub"
                user={user}
                setTab={changeTab}
                sharedPlate={sharedPlate}
                setSharedPlate={setSharedPlate}
                settings={userSettings || undefined}
                logs={logs}
                initialSubTab={activeTab === "database" ? "database" : "creator"}
              />
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-6 w-full items-start">
              <div>
                <MealPlate
                  key="db-plate-desktop"
                  setTab={changeTab}
                  sharedPlate={sharedPlate}
                  setSharedPlate={setSharedPlate}
                  mode="search"
                  openHistory={() => changeTab("history")}
                  settings={userSettings || undefined}
                />
              </div>
              <div>
                <NutritionHub
                  key="nutrition-hub-desktop"
                  user={user}
                  setTab={changeTab}
                  sharedPlate={sharedPlate}
                  setSharedPlate={setSharedPlate}
                  settings={userSettings || undefined}
                  logs={logs}
                />
              </div>
            </div>
          )
        )}

        {/* 3. Grupa 3: Czat i GlikoSense */}
        {["chat", "assistant", "ai"].includes(activeTab) && !userSettings?.followerMode && (
          !isDesktop ? (
            <div
              className={cn(
                "w-full",
                (activeTab === "chat" || activeTab === "assistant") && "flex-1 flex flex-col h-full",
              )}
            >
              {activeTab === "chat" && <GlikoChat petData={petData} settings={userSettings || undefined} />}
              {activeTab === "assistant" && (
                <GlikoAssistant
                  settings={userSettings || undefined}
                  petData={petData}
                  onAddToPlate={(item) =>
                    setSharedPlate((prev) => [
                      ...prev,
                      {
                        ...item,
                        plateItemId: Math.random().toString(36).substr(2, 9),
                      },
                    ])
                  }
                  messages={assistantMessages}
                  setMessages={setAssistantMessages}
                  isTyping={isAssistantTyping}
                  onSend={(text) => sendAssistantMessage(text, petData)}
                />
              )}
              {activeTab === "ai" && (
                <AiReports settings={userSettings} setTab={changeTab} />
              )}
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-6 w-full items-start">
              <div>
                <GlikoAssistant
                  settings={userSettings || undefined}
                  petData={petData}
                  onAddToPlate={(item) =>
                    setSharedPlate((prev) => [
                      ...prev,
                      {
                        ...item,
                        plateItemId: Math.random().toString(36).substr(2, 9),
                      },
                    ])
                  }
                  messages={assistantMessages}
                  setMessages={setAssistantMessages}
                  isTyping={isAssistantTyping}
                  onSend={(text) => sendAssistantMessage(text, petData)}
                />
              </div>
              <div>
                <AiReports settings={userSettings} setTab={changeTab} />
              </div>
            </div>
          )
        )}

        {/* 4. Inne zakładki */}
        {![
          "dashboard",
          "chart",
          "database",
          "meal",
          "chat",
          "assistant",
          "ai",
        ].includes(activeTab) && (
          <div className="w-full max-w-4xl mx-auto">
            {activeTab === "bolus" && !userSettings?.followerMode && (
              <BolusCalculator
                setTab={changeTab}
                setSharedPlate={setSharedPlate}
                pumpStatus={pumpStatus}
                isShortcutMode={isShortcutMode}
              />
            )}
            {activeTab === "history" && (
              <HistoryView
                onBack={() => changeTab("dashboard")}
                settings={userSettings!}
              />
            )}
            {activeTab === "profile" && (
              <Profile
                handleLogout={handleLogout}
                theme={theme}
                toggleTheme={toggleTheme}
                setTab={changeTab}
                initialAction={initialAction}
                onClearInitialAction={() => setInitialAction(null)}
                settings={userSettings || DEFAULT_SETTINGS}
                wsDevices={wsDevices}
                kickDevice={kickDevice}
              />
            )}
            {activeTab === "achievements" && (
              userSettings?.childMode ? (
                <Achievements
                  user={user}
                  setTab={changeTab}
                  petData={petData}
                />
              ) : null
            )}
            {activeTab === "games" && (
              userSettings?.childMode ? (
                <GlikoGames setTab={changeTab} />
              ) : null
            )}
            {activeTab === "diets" && (
              <Diets
                setTab={changeTab}
                settings={userSettings || undefined}
              />
            )}
            {activeTab === "travel" && (
              <JetLagMode onClose={() => changeTab('dashboard')} />
            )}
            {activeTab === "insulin_detective" && (
              <InsulinDetective onClose={() => changeTab('dashboard')} />
            )}
          </div>
        )}

        {/* Pływająca Pigułka Asystenta AI (Floating Chat Capsule) */}
        <FloatingChatCapsule
          settings={userSettings || undefined}
          petData={petData}
          onAddToPlate={(item) =>
            setSharedPlate((prev) => [
              ...prev,
              {
                ...item,
                plateItemId: Math.random().toString(36).substr(2, 9),
              },
            ])
          }
          messages={assistantMessages}
          setMessages={setAssistantMessages}
          isTyping={isAssistantTyping}
          onSend={(text) => sendAssistantMessage(text, petData)}
          activeTab={activeTab}
        />
      </div>
      </React.Suspense>
    </LocalErrorBoundary>
  );

  return content;
};
