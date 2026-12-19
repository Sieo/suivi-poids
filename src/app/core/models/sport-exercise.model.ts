export type SportMuscleGroup =
  | 'chest'
  | 'back'
  | 'shoulders'
  | 'biceps'
  | 'triceps'
  | 'abs'
  | 'quadriceps'
  | 'hamstrings'
  | 'glutes'
  | 'adductors'
  | 'abductors'
  | 'calves'
  | 'forearms'
  | 'full_body'
  | 'other';

export type SportEquipmentType =
  'machine' | 'dumbbells' | 'barbell' | 'cable' | 'bodyweight' | 'band' | 'kettlebell' | 'other';

export type SportMeasurementType =
  | 'weight_reps'
  | 'bodyweight_reps'
  | 'duration'
  | 'distance_duration'
  | 'assistance_reps'
  | 'other';

export interface SportExercise {
  id: string;
  userId: string;
  templateKey: string | null;
  name: string;
  description: string | null;
  primaryMuscleGroup: SportMuscleGroup;
  secondaryMuscleGroups: SportMuscleGroup[];
  equipmentType: SportEquipmentType;
  measurementType: SportMeasurementType;
  imageUrl: string | null;
  notes: string | null;
  isArchived: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface SportExerciseInput {
  name: string;
  description: string | null;
  primaryMuscleGroup: SportMuscleGroup;
  secondaryMuscleGroups: SportMuscleGroup[];
  equipmentType: SportEquipmentType;
  measurementType: SportMeasurementType;
  imageUrl: string | null;
  notes: string | null;
}
