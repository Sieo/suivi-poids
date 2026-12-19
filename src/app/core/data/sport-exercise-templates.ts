import type {
  SportEquipmentType,
  SportMeasurementType,
  SportMuscleGroup,
} from '../models/sport-exercise.model';

export interface SportExerciseTemplate {
  templateKey: string;
  name: string;
  primaryMuscleGroup: SportMuscleGroup;
  secondaryMuscleGroups: SportMuscleGroup[];
  equipmentType: SportEquipmentType;
  measurementType: SportMeasurementType;
}

export const SPORT_EXERCISE_TEMPLATES: SportExerciseTemplate[] = [
  {
    templateKey: 'hip-thrust',
    name: 'Hip thrust',
    primaryMuscleGroup: 'glutes',
    secondaryMuscleGroups: [],
    equipmentType: 'other',
    measurementType: 'weight_reps',
  },
  {
    templateKey: 'adductors',
    name: 'Adducteurs',
    primaryMuscleGroup: 'adductors',
    secondaryMuscleGroups: [],
    equipmentType: 'machine',
    measurementType: 'weight_reps',
  },
  {
    templateKey: 'abductors',
    name: 'Abducteurs',
    primaryMuscleGroup: 'abductors',
    secondaryMuscleGroups: [],
    equipmentType: 'machine',
    measurementType: 'weight_reps',
  },
  {
    templateKey: 'leg-press',
    name: 'Leg press',
    primaryMuscleGroup: 'quadriceps',
    secondaryMuscleGroups: ['glutes'],
    equipmentType: 'machine',
    measurementType: 'weight_reps',
  },
  {
    templateKey: 'leg-raises',
    name: 'Relevés de jambes',
    primaryMuscleGroup: 'abs',
    secondaryMuscleGroups: [],
    equipmentType: 'bodyweight',
    measurementType: 'bodyweight_reps',
  },
];
