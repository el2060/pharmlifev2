import { create } from 'zustand';
import { GameState, GameStage, YearLevel, Prescription } from '../types/game.types';
import { levels } from '../data/prescriptions';

export type ShiftStartingStats = Pick<GameState, 'rxPoints' | 'playerLevel'>;

type CaseOutcome =
  | { status: 'dispensed'; correctReplies: number; totalReplies: number }
  | { status: 'held'; reason: string };

// Keep the first attempt so a successful retry never erases a learning opportunity.
export interface LearningCheck {
  id: string;
  stage: GameStage;
  prompt: string;
  choices: string[];
  selected: string;
  answer: string;
  explanation: string;
}

export type CaseResult = CaseOutcome & {
  chapterNumber: number;
  patientName: string;
  score: number;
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
  addScore: (points: number) => void;
  addRxPoints: (points: number) => void;
  completeStage: (stage: GameStage) => void;
  nextStage: () => void;
  completeLevel: (chapterNumber: number, outcome: CaseOutcome) => void;
  resetLevel: () => void;
  restartShift: (prescription: Prescription, startingStats: ShiftStartingStats) => void;
  setAllergyConflictDetected: (detected: boolean) => void;
  addSelectedMedication: (medicationId: string) => void;
  clearSelectedMedications: () => void;
  updatePlayerLevel: () => void;
}

const getPlayerLevel = (rxPoints: number): string => {
  if (rxPoints < 100) return 'Pharmacy Intern';
  if (rxPoints < 300) return 'Junior Pharmacy Technician';
  if (rxPoints < 600) return 'Pharmacy Technician';
  if (rxPoints < 1000) return 'Senior Pharmacy Technician';
  return 'Chief Pharmacy Technician';
};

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

function resetShiftProgress(): Pick<GameStore, 'currentStage' | 'currentLevel' | 'score' | 'selectedMedications' | 'allergyConflictDetected' | 'isLevelComplete' | 'stageProgress' | 'caseResults' | 'checks'> {
  return {
    currentStage: 'receiving',
    currentLevel: 1,
    score: 0,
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
  score: 0,
  rxPoints: 0,
  playerLevel: 'Pharmacy Trainee',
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

  addScore: (points) => set((state) => ({
    score: Math.max(0, state.score + points) // Prevent negative scores
  })),

  addRxPoints: (points) => {
    set((state) => {
      const newRxPoints = Math.max(0, state.rxPoints + points); // Prevent negative Rx Points
      return {
        rxPoints: newRxPoints,
        playerLevel: getPlayerLevel(newRxPoints),
      };
    });
  },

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
      score: state.score,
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

  restartShift: (prescription, startingStats) =>
    set({ ...resetShiftProgress(), ...startingStats, currentPrescription: prescription }),

  setAllergyConflictDetected: (detected) => set({ allergyConflictDetected: detected }),

  addSelectedMedication: (medicationId) =>
    set((state) => ({
      selectedMedications: [...state.selectedMedications, medicationId],
    })),

  clearSelectedMedications: () => set({ selectedMedications: [] }),

  updatePlayerLevel: () => {
    const rxPoints = get().rxPoints;
    set({ playerLevel: getPlayerLevel(rxPoints) });
  },
}));
