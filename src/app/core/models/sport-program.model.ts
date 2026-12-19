export interface SportProgramExercise {
  id: string;
  programId: string;
  exerciseId: string;
  position: number;
  targetSets: number | null;
  targetReps: number | null;
  targetWeightKg: number | null;
  targetDurationSeconds: number | null;
  restSeconds: number | null;
  notes: string | null;
}

export interface SportProgramExerciseInput {
  exerciseId: string;
  targetSets: number | null;
  targetReps: number | null;
  targetWeightKg: number | null;
  targetDurationSeconds: number | null;
  restSeconds: number | null;
  notes: string | null;
}

export interface SportProgramInput {
  name: string;
  description: string | null;
  exercises: SportProgramExerciseInput[];
}

export interface SportProgram {
  id: string;
  userId: string;
  name: string;
  description: string | null;
  isArchived: boolean;
  exercises: SportProgramExercise[];
  createdAt: string;
  updatedAt: string;
}
