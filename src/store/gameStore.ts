import { create } from 'zustand';
import { GameState, GameStage, YearLevel, Prescription } from '../types/game.types';
import { levels } from '../data/prescriptions';

type CaseOutcome =
  | { status: 'dispensed' }
  | { status: 'held'; reason: string };

// Keep the first attempt so a successful retry never erases a learning opportunity.
export interface LearningCheck {
  id: string;
  stage: GameStage;
  prompt: string;
  choices: string[];
  selected: string;
  answer: string;
  /** Every choice that counts as right, including safe alternatives to the preferred answer. */
  accepted: string[];
  explanation: string;
}

/** One star for each decision that was right first time. This is the only score in the game. */
export const isRight = ({ accepted, selected }: LearningCheck) => accepted.includes(selected);
export const countStars = (checks: LearningCheck[]) => checks.filter(isRight).length;

export type CaseResult = CaseOutcome & {
  chapterNumber: number;
  patientName: string;
  checks: LearningCheck[];
};

interface GameStore extends GameState {
  caseResults: CaseResult[];
  checks: LearningCheck[];
  recordCheck: (check: LearningCheck) => void;
  // Actions
  setYear: (year: YearLevel) => void;
  setStage: (stage: GameStage) => void;
  setPrescription: (prescription: Prescription) => void;
  completeStage: (stage: GameStage) => void;
  nextStage: () => void;
  completeLevel: (chapterNumber: number, outcome: CaseOutcome) => void;
  resetLevel: () => void;
  restartShift: (prescription: Prescription) => void;
  setAllergyConflictDetected: (detected: boolean) => void;
  addSelectedMedication: (medicationId: string) => void;
  clearSelectedMedications: () => void;
}

const getYearLevels = (year: YearLevel) =>
  levels
    .filter((level) => level.year === year)
    .sort((a, b) => a.chapterNumber - b.chapterNumber);

const getNextLevel = (year: YearLevel, currentLevel: number) => {
  const yearLevels = getYearLevels(year);

  const currentIndex = yearLevels.findIndex((l) => l.chapterNumber === currentLevel);
  return currentIndex === -1 ? undefined : yearLevels[currentIndex + 1];
};

const stageOrder: GameStage[] = ['receiving', 'typing', 'picking', 'dispensing'];

function resetShiftProgress(): Pick<GameStore, 'currentStage' | 'currentLevel' | 'selectedMedications' | 'allergyConflictDetected' | 'isLevelComplete' | 'stageProgress' | 'caseResults' | 'checks'> {
  return {
    currentStage: 'receiving',
    currentLevel: 1,
    selectedMedications: [],
    allergyConflictDetected: false,
    isLevelComplete: false,
    caseResults: [],
    checks: [],
    stageProgress: { receiving: false, typing: false, picking: false, dispensing: false },
  };
}

export const useGameStore = create<GameStore>((set, get) => ({
  // Initial state
  caseResults: [],
  checks: [],
  currentYear: 1,
  currentStage: 'receiving',
  currentLevel: 1,
  currentPrescription: null,
  selectedMedications: [],
  allergyConflictDetected: false,
  isLevelComplete: false,
  stageProgress: {
    receiving: false,
    typing: false,
    picking: false,
    dispensing: false,
  },

  // Actions
  recordCheck: (check) => set((state) => state.checks.some(({ id }) => id === check.id)
    ? state
    : { checks: [...state.checks, check] }),

  setYear: (year) => set({ currentYear: year, currentLevel: 1, isLevelComplete: false }),

  setStage: (stage) => set({ currentStage: stage }),

  setPrescription: (prescription) => set({ currentPrescription: prescription }),

  completeStage: (stage) =>
    set((state) => ({
      stageProgress: { ...state.stageProgress, [stage]: true },
    })),

  nextStage: () => {
    const currentStage = get().currentStage;
    const currentIndex = stageOrder.indexOf(currentStage);

    if (currentIndex < stageOrder.length - 1) {
      set({ currentStage: stageOrder[currentIndex + 1] });
    }
  },

  completeLevel: (chapterNumber, outcome) => set((state) => {
    if (state.isLevelComplete || chapterNumber !== state.currentLevel || !state.currentPrescription) return state;

    const caseResults = [...state.caseResults, {
      ...outcome,
      chapterNumber,
      patientName: state.currentPrescription.patientName,
      checks: state.checks,
    }];
    const nextLevel = getNextLevel(state.currentYear, state.currentLevel);
    if (!nextLevel) return { isLevelComplete: true, caseResults };

    return {
      ...resetShiftProgress(),
      currentLevel: nextLevel.chapterNumber,
      currentPrescription: nextLevel.prescription,
      caseResults,
    };
  }),

  resetLevel: () => set(resetShiftProgress()),

  restartShift: (prescription) =>
    set({ ...resetShiftProgress(), currentPrescription: prescription }),

  setAllergyConflictDetected: (detected) => set({ allergyConflictDetected: detected }),

  addSelectedMedication: (medicationId) =>
    set((state) => ({
      selectedMedications: [...state.selectedMedications, medicationId],
    })),

  clearSelectedMedications: () => set({ selectedMedications: [] }),

}));
