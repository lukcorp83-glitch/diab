import React, { useState } from 'react';
import { HelpCircle, Gamepad2, Compass } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import GlikoQuiz, { QuizPetAppearance } from './GlikoQuiz';
import { GlikoExpeditionsView, ActiveExpeditionState } from './GlikoWorldModals';
import { PetExpedition } from '../data/petWorldData';
import { cn } from '../lib/utils';

const GlikoGames = React.lazy(() => import('./GlikoGames'));

interface PetAdventureModalProps {
  initialTab?: 'quiz' | 'games' | 'expeditions';
  user: any;
  petName: string;
  petLevel?: number;
  activeExpedition: ActiveExpeditionState | null;
  unlockedItems: string[];
  unlockedGear: string[];
  equippedGearId: string;
  onEquipGear: (gearId: string) => void;
  onStartExpedition: (exp: PetExpedition) => void;
  onClaimExpedition: (exp: PetExpedition) => void;
  onWalkBoost?: () => void;
  onQuizComplete: (coins: number, xp: number) => void;
  onOpenArcadeTab?: () => void;
  petAppearance?: QuizPetAppearance;
}

export default function PetAdventureModal({
  initialTab = 'quiz',
  user,
  petName,
  petLevel = 1,
  activeExpedition,
  unlockedItems,
  unlockedGear,
  equippedGearId,
  onEquipGear,
  onStartExpedition,
  onClaimExpedition,
  onWalkBoost,
  onQuizComplete,
  onOpenArcadeTab,
  petAppearance,
}: PetAdventureModalProps) {
  const { t } = useTranslation();
  const [tab, setTab] = useState<'quiz' | 'games' | 'expeditions'>(initialTab);

  return (
    <div className="flex flex-col flex-1 min-h-0 space-y-4">
      {/* Zakładki Przygody */}
      <div className="flex gap-1 bg-slate-100 dark:bg-slate-800/60 p-1 rounded-xl">
        <button
          type="button"
          onClick={() => setTab('quiz')}
          className={cn(
            'flex-1 py-2 rounded-lg text-[10px] font-black uppercase tracking-wider flex items-center justify-center gap-1 cursor-pointer transition-all',
            tab === 'quiz' ? 'bg-white dark:bg-slate-700 text-rose-500 shadow-sm' : 'text-slate-500'
          )}
        >
          <HelpCircle size={12} /> {t('pet_v2.tab_quiz', { defaultValue: 'Quiz' })}
        </button>
        <button
          type="button"
          onClick={() => setTab('games')}
          className={cn(
            'flex-1 py-2 rounded-lg text-[10px] font-black uppercase tracking-wider flex items-center justify-center gap-1 cursor-pointer transition-all',
            tab === 'games' ? 'bg-white dark:bg-slate-700 text-accent-500 shadow-sm' : 'text-slate-500'
          )}
        >
          <Gamepad2 size={12} /> {t('pet_v2.tab_games', { defaultValue: 'Arcade' })}
        </button>
        <button
          type="button"
          onClick={() => setTab('expeditions')}
          className={cn(
            'flex-1 py-2 rounded-lg text-[10px] font-black uppercase tracking-wider flex items-center justify-center gap-1 cursor-pointer transition-all',
            tab === 'expeditions' ? 'bg-white dark:bg-slate-700 text-sky-500 shadow-sm' : 'text-slate-500'
          )}
        >
          <Compass size={12} /> {t('pet_world.expeditions_short', { defaultValue: 'Wyprawy' })}
        </button>
      </div>

      {/* 1. Quiz edukacyjny */}
      {tab === 'quiz' && (
        <div className="flex-1 min-h-0 sm:max-h-[62vh] overflow-y-auto pr-1 custom-scrollbar">
          <GlikoQuiz onComplete={onQuizComplete} petAppearance={petAppearance} />
        </div>
      )}

      {/* 2. Pełna Arkada (GlikoGames) podpięta bezpośrednio */}
      {tab === 'games' && (
        <div className="flex-1 min-h-0 sm:max-h-[64vh] overflow-y-auto pr-1 custom-scrollbar">
          <React.Suspense
            fallback={
              <div className="w-full min-h-[220px] flex items-center justify-center">
                <div className="w-6 h-6 rounded-full border-2 border-accent-500/30 border-t-accent-500 animate-spin" />
              </div>
            }
          >
            <GlikoGames
              user={user}
              setTab={() => {
                if (onOpenArcadeTab) onOpenArcadeTab();
              }}
            />
          </React.Suspense>
        </div>
      )}

      {/* 3. Kozackie Wyprawy z grafikami i podglądem łupów */}
      {tab === 'expeditions' && (
        <div className="flex-1 min-h-0 sm:max-h-[62vh] overflow-y-auto pr-1 custom-scrollbar">
          <GlikoExpeditionsView
            petName={petName}
            petLevel={petLevel}
            activeExpedition={activeExpedition}
            unlockedItems={unlockedItems}
            unlockedGear={unlockedGear}
            equippedGearId={equippedGearId}
            onEquipGear={onEquipGear}
            onStart={onStartExpedition}
            onClaim={onClaimExpedition}
            onWalkBoost={onWalkBoost}
          />
        </div>
      )}
    </div>
  );
}
