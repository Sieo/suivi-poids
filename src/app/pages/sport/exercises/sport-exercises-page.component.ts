import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import type {
  SportEquipmentType,
  SportExercise,
  SportExerciseInput,
  SportMeasurementType,
  SportMuscleGroup,
} from '../../../core/models/sport-exercise.model';
import { SportExerciseDataService } from '../../../core/services/sport-exercise-data.service';

const muscleGroups: Array<{ value: SportMuscleGroup; label: string }> = [
  { value: 'chest', label: 'Pectoraux' },
  { value: 'back', label: 'Dos' },
  { value: 'shoulders', label: 'Épaules' },
  { value: 'biceps', label: 'Biceps' },
  { value: 'triceps', label: 'Triceps' },
  { value: 'abs', label: 'Abdominaux' },
  { value: 'quadriceps', label: 'Quadriceps' },
  { value: 'hamstrings', label: 'Ischio-jambiers' },
  { value: 'glutes', label: 'Fessiers' },
  { value: 'adductors', label: 'Adducteurs' },
  { value: 'abductors', label: 'Abducteurs' },
  { value: 'calves', label: 'Mollets' },
  { value: 'forearms', label: 'Avant-bras' },
  { value: 'full_body', label: 'Corps entier' },
  { value: 'other', label: 'Autre' },
];

const equipmentTypes: Array<{ value: SportEquipmentType; label: string }> = [
  { value: 'machine', label: 'Machine' },
  { value: 'dumbbells', label: 'Haltères' },
  { value: 'barbell', label: 'Barre' },
  { value: 'cable', label: 'Poulie' },
  { value: 'bodyweight', label: 'Poids du corps' },
  { value: 'band', label: 'Élastique' },
  { value: 'kettlebell', label: 'Kettlebell' },
  { value: 'other', label: 'Autre' },
];

const measurementTypes: Array<{ value: SportMeasurementType; label: string }> = [
  { value: 'weight_reps', label: 'Charge et répétitions' },
  { value: 'bodyweight_reps', label: 'Répétitions au poids du corps' },
  { value: 'duration', label: 'Durée' },
  { value: 'distance_duration', label: 'Distance et durée' },
  { value: 'assistance_reps', label: 'Assistance et répétitions' },
  { value: 'other', label: 'Autre mesure' },
];

const emptyDraft = (): SportExerciseInput => ({
  name: '',
  description: null,
  primaryMuscleGroup: 'other',
  secondaryMuscleGroups: [],
  equipmentType: 'other',
  measurementType: 'weight_reps',
  imageUrl: null,
  notes: null,
});

const isMuscleGroup = (value: string): value is SportMuscleGroup =>
  muscleGroups.some((group) => group.value === value);

const isEquipmentType = (value: string): value is SportEquipmentType =>
  equipmentTypes.some((equipment) => equipment.value === value);

const isMeasurementType = (value: string): value is SportMeasurementType =>
  measurementTypes.some((measurement) => measurement.value === value);

@Component({
  imports: [FormsModule, RouterLink],
  selector: 'app-sport-exercises-page',
  styleUrl: './sport-exercises-page.component.scss',
  templateUrl: './sport-exercises-page.component.html',
})
export class SportExercisesPageComponent implements OnInit {
  protected readonly exercises = inject(SportExerciseDataService);
  protected readonly muscleGroups = muscleGroups;
  protected readonly equipmentTypes = equipmentTypes;
  protected readonly measurementTypes = measurementTypes;
  protected readonly searchTerm = signal('');
  protected readonly selectedMuscleGroup = signal<SportMuscleGroup | 'all'>('all');
  protected readonly selectedEquipment = signal<SportEquipmentType | 'all'>('all');
  protected readonly showArchived = signal(false);
  protected readonly editingExerciseId = signal<string | null>(null);
  protected readonly formOpen = signal(false);
  protected readonly draft = signal(emptyDraft());
  protected readonly formError = signal<string | null>(null);
  protected readonly notice = signal<string | null>(null);
  protected readonly unavailableImageIds = signal<Set<string>>(new Set());
  protected readonly failedCustomImageIds = signal<Set<string>>(new Set());
  protected readonly filteredExercises = computed(() => {
    const search = this.searchTerm().trim().toLocaleLowerCase();
    const muscleGroup = this.selectedMuscleGroup();
    const equipment = this.selectedEquipment();
    const archived = this.showArchived();

    return this.exercises.exercises().filter((exercise) => {
      const matchesStatus = exercise.isArchived === archived;
      const matchesSearch =
        !search ||
        [exercise.name, exercise.description, exercise.notes]
          .filter((value): value is string => Boolean(value))
          .some((value) => value.toLocaleLowerCase().includes(search));
      const matchesMuscleGroup =
        muscleGroup === 'all' ||
        exercise.primaryMuscleGroup === muscleGroup ||
        exercise.secondaryMuscleGroups.includes(muscleGroup);
      const matchesEquipment = equipment === 'all' || exercise.equipmentType === equipment;

      return matchesStatus && matchesSearch && matchesMuscleGroup && matchesEquipment;
    });
  });

  ngOnInit(): void {
    void this.exercises.loadExercises(true);
  }

  protected muscleGroupLabel(value: SportMuscleGroup): string {
    return muscleGroups.find((group) => group.value === value)?.label ?? 'Autre';
  }

  protected equipmentLabel(value: SportEquipmentType): string {
    return equipmentTypes.find((equipment) => equipment.value === value)?.label ?? 'Autre';
  }

  protected measurementLabel(value: SportMeasurementType): string {
    return measurementTypes.find((measurement) => measurement.value === value)?.label ?? 'Autre';
  }

  protected exerciseImageUrl(exercise: SportExercise): string {
    if (!this.failedCustomImageIds().has(exercise.id) && exercise.imageUrl) {
      return exercise.imageUrl;
    }
    if (exercise.measurementType === 'duration') {
      return 'assets/sport/mobility.svg';
    }
    if (exercise.measurementType === 'distance_duration') {
      return 'assets/sport/cardio.svg';
    }
    if (exercise.equipmentType === 'bodyweight' || exercise.measurementType === 'bodyweight_reps') {
      return 'assets/sport/bodyweight.svg';
    }
    return 'assets/sport/strength.svg';
  }

  protected imageLoadFailed(exercise: SportExercise): void {
    if (exercise.imageUrl && !this.failedCustomImageIds().has(exercise.id)) {
      this.failedCustomImageIds.update((ids) => new Set(ids).add(exercise.id));
      return;
    }
    this.unavailableImageIds.update((ids) => new Set(ids).add(exercise.id));
  }

  protected startNewExercise(): void {
    this.editingExerciseId.set(null);
    this.draft.set(emptyDraft());
    this.formError.set(null);
    this.notice.set(null);
    this.exercises.error.set(null);
    this.formOpen.set(true);
  }

  protected editExercise(exercise: SportExercise): void {
    this.failedCustomImageIds.update((ids) => {
      const next = new Set(ids);
      next.delete(exercise.id);
      return next;
    });
    this.unavailableImageIds.update((ids) => {
      const next = new Set(ids);
      next.delete(exercise.id);
      return next;
    });
    this.editingExerciseId.set(exercise.id);
    this.draft.set({
      name: exercise.name,
      description: exercise.description,
      primaryMuscleGroup: exercise.primaryMuscleGroup,
      secondaryMuscleGroups: [...exercise.secondaryMuscleGroups],
      equipmentType: exercise.equipmentType,
      measurementType: exercise.measurementType,
      imageUrl: exercise.imageUrl,
      notes: exercise.notes,
    });
    this.formError.set(null);
    this.notice.set(null);
    this.exercises.error.set(null);
    this.formOpen.set(true);
  }

  protected cancelEdit(): void {
    this.formOpen.set(false);
    this.formError.set(null);
  }

  protected updateName(name: string): void {
    this.draft.update((draft) => ({ ...draft, name }));
  }

  protected updateDescription(description: string): void {
    this.draft.update((draft) => ({ ...draft, description }));
  }

  protected updatePrimaryMuscleGroup(value: string): void {
    if (isMuscleGroup(value)) {
      this.draft.update((draft) => ({ ...draft, primaryMuscleGroup: value }));
    }
  }

  protected updateSecondaryMuscleGroups(values: unknown): void {
    if (Array.isArray(values)) {
      const validValues = values.filter(
        (value): value is SportMuscleGroup => typeof value === 'string' && isMuscleGroup(value),
      );
      this.draft.update((draft) => ({ ...draft, secondaryMuscleGroups: validValues }));
    }
  }

  protected updateEquipmentType(value: string): void {
    if (isEquipmentType(value)) {
      this.draft.update((draft) => ({ ...draft, equipmentType: value }));
    }
  }

  protected updateMeasurementType(value: string): void {
    if (isMeasurementType(value)) {
      this.draft.update((draft) => ({ ...draft, measurementType: value }));
    }
  }

  protected updateImageUrl(imageUrl: string): void {
    this.draft.update((draft) => ({ ...draft, imageUrl }));
  }

  protected updateNotes(notes: string): void {
    this.draft.update((draft) => ({ ...draft, notes }));
  }

  protected async saveExercise(): Promise<void> {
    this.formError.set(null);
    this.notice.set(null);
    if (!this.draft().name.trim()) {
      this.formError.set('Saisissez un nom pour cet exercice.');
      return;
    }

    const saved = await this.exercises.saveExercise(this.draft(), this.editingExerciseId());
    if (saved) {
      this.formOpen.set(false);
      this.notice.set('Exercice enregistré.');
    }
  }

  protected async setArchived(exercise: SportExercise, isArchived: boolean): Promise<void> {
    this.notice.set(null);
    if (await this.exercises.setExerciseArchived(exercise.id, isArchived)) {
      this.notice.set(isArchived ? 'Exercice archivé.' : 'Exercice restauré.');
    }
  }
}
