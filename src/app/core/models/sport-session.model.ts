import type { SportMeasurementType } from './sport-exercise.model';

export type SportActivityType =
  | 'strength'
  | 'walking'
  | 'hiking'
  | 'cycling'
  | 'running'
  | 'yoga'
  | 'climbing'
  | 'swimming'
  | 'other';

export type SportSessionStatus = 'draft' | 'in_progress' | 'completed' | 'cancelled';
export type SportSetType = 'warmup' | 'work' | 'other';

export interface SportSessionSet {
  id: string;
  sessionExerciseId: string;
  setNumber: number;
  setType: SportSetType;
  weightKg: number | null;
  repetitions: number | null;
  durationSeconds: number | null;
  distanceMeters: number | null;
  assistanceKg: number | null;
  rir: number | null;
  rpe: number | null;
  isCompleted: boolean;
  notes: string | null;
}

export interface SportSessionExercise {
  id: string;
  sessionId: string;
  exerciseId: string | null;
  exerciseNameSnapshot: string;
  measurementTypeSnapshot: SportMeasurementType;
  position: number;
  notes: string | null;
  discomfortNotes: string | null;
  sets: SportSessionSet[];
}

export interface SportSession {
  id: string;
  userId: string;
  programId: string | null;
  programNameSnapshot: string | null;
  activityType: SportActivityType;
  status: SportSessionStatus;
  sessionDate: string;
  startedAt: string | null;
  endedAt: string | null;
  durationSeconds: number | null;
  distanceMeters: number | null;
  elevationGainMeters: number | null;
  stepsCount: number | null;
  difficulty: number | null;
  averageHeartRateBpm: number | null;
  feeling: string | null;
  fatigueLevel: number | null;
  notes: string | null;
  exercises: SportSessionExercise[];
  createdAt: string;
  updatedAt: string;
}
