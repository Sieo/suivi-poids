import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import type {
  SportProgram,
  SportProgramExerciseInput,
  SportProgramInput,
} from '../../../core/models/sport-program.model';
import { SportExerciseDataService } from '../../../core/services/sport-exercise-data.service';
import { SportProgramDataService } from '../../../core/services/sport-program-data.service';

type ProgramTargetField =
  'targetSets' | 'targetReps' | 'targetWeightKg' | 'targetDurationSeconds' | 'restSeconds';

const emptyExercise = (exerciseId = ''): SportProgramExerciseInput => ({
  exerciseId,
  targetSets: null,
  targetReps: null,
  targetWeightKg: null,
  targetDurationSeconds: null,
  restSeconds: null,
  notes: null,
});

@Component({
  imports: [FormsModule, RouterLink],
  selector: 'app-sport-programs-page',
  styleUrl: './sport-programs-page.component.scss',
  templateUrl: './sport-programs-page.component.html',
})
export class SportProgramsPageComponent implements OnInit {
  protected readonly programs = inject(SportProgramDataService);
  protected readonly exerciseCatalog = inject(SportExerciseDataService);
  protected readonly showArchived = signal(false);
  protected readonly formOpen = signal(false);
  protected readonly editingProgramId = signal<string | null>(null);
  protected readonly duplicateDraft = signal(false);
  protected readonly draftName = signal('');
  protected readonly draftDescription = signal('');
  protected readonly draftExercises = signal<SportProgramExerciseInput[]>([]);
  protected readonly selectedExerciseId = signal('');
  protected readonly notice = signal<string | null>(null);
  protected readonly filteredPrograms = computed(() => {
    const archived = this.showArchived();
    return this.programs.programs().filter((program) => program.isArchived === archived);
  });

  ngOnInit(): void {
    void this.programs.loadPrograms(true);
    void this.exerciseCatalog.loadExercises(true);
  }

  protected activeExercises() {
    return this.exerciseCatalog.exercises().filter((exercise) => !exercise.isArchived);
  }

  protected exerciseOptions(selectedId: string) {
    return this.exerciseCatalog
      .exercises()
      .filter((exercise) => !exercise.isArchived || exercise.id === selectedId);
  }

  protected exerciseName(exerciseId: string): string {
    return (
      this.exerciseCatalog.exercises().find((exercise) => exercise.id === exerciseId)?.name ??
      'Exercice indisponible'
    );
  }

  protected startNewProgram(): void {
    this.editingProgramId.set(null);
    this.duplicateDraft.set(false);
    this.draftName.set('');
    this.draftDescription.set('');
    this.draftExercises.set([]);
    this.selectedExerciseId.set(this.activeExercises()[0]?.id ?? '');
    this.notice.set(null);
    this.programs.error.set(null);
    this.formOpen.set(true);
  }

  protected editProgram(program: SportProgram): void {
    this.editingProgramId.set(program.id);
    this.duplicateDraft.set(false);
    this.draftName.set(program.name);
    this.draftDescription.set(program.description ?? '');
    this.draftExercises.set(
      program.exercises.map((exercise) => ({
        exerciseId: exercise.exerciseId,
        targetSets: exercise.targetSets,
        targetReps: exercise.targetReps,
        targetWeightKg: exercise.targetWeightKg,
        targetDurationSeconds: exercise.targetDurationSeconds,
        restSeconds: exercise.restSeconds,
        notes: exercise.notes,
      })),
    );
    this.selectedExerciseId.set(this.activeExercises()[0]?.id ?? '');
    this.notice.set(null);
    this.programs.error.set(null);
    this.formOpen.set(true);
  }

  protected duplicateProgram(program: SportProgram): void {
    this.editingProgramId.set(null);
    this.duplicateDraft.set(true);
    this.draftName.set(`Copie de ${program.name}`);
    this.draftDescription.set(program.description ?? '');
    this.draftExercises.set(
      program.exercises.map((exercise) => ({
        exerciseId: exercise.exerciseId,
        targetSets: exercise.targetSets,
        targetReps: exercise.targetReps,
        targetWeightKg: exercise.targetWeightKg,
        targetDurationSeconds: exercise.targetDurationSeconds,
        restSeconds: exercise.restSeconds,
        notes: exercise.notes,
      })),
    );
    this.selectedExerciseId.set(this.activeExercises()[0]?.id ?? '');
    this.notice.set(null);
    this.programs.error.set(null);
    this.formOpen.set(true);
  }

  protected cancelEdit(): void {
    this.formOpen.set(false);
    this.programs.error.set(null);
  }

  protected addExercise(): void {
    const exerciseId = this.selectedExerciseId();
    if (!exerciseId || !this.activeExercises().some((exercise) => exercise.id === exerciseId)) {
      return;
    }

    this.draftExercises.update((exercises) => [...exercises, emptyExercise(exerciseId)]);
  }

  protected updateExerciseSelection(index: number, exerciseId: string): void {
    this.draftExercises.update((exercises) =>
      exercises.map((exercise, position) =>
        position === index ? { ...exercise, exerciseId } : exercise,
      ),
    );
  }

  protected removeExercise(index: number): void {
    this.draftExercises.update((exercises) =>
      exercises.filter((_, position) => position !== index),
    );
  }

  protected moveExercise(index: number, offset: -1 | 1): void {
    const destination = index + offset;
    this.draftExercises.update((exercises) => {
      if (destination < 0 || destination >= exercises.length) {
        return exercises;
      }

      const reordered = [...exercises];
      [reordered[index], reordered[destination]] = [reordered[destination], reordered[index]];
      return reordered;
    });
  }

  protected updateTarget(
    index: number,
    field: ProgramTargetField,
    value: string | number | null,
  ): void {
    const target = value === '' || value === null ? null : Number(value);
    if (target !== null && !Number.isFinite(target)) {
      return;
    }

    this.draftExercises.update((exercises) =>
      exercises.map((exercise, position) =>
        position === index ? { ...exercise, [field]: target } : exercise,
      ),
    );
  }

  protected updateExerciseNotes(index: number, notes: string): void {
    this.draftExercises.update((exercises) =>
      exercises.map((exercise, position) =>
        position === index ? { ...exercise, notes: notes || null } : exercise,
      ),
    );
  }

  protected async saveProgram(): Promise<void> {
    const input: SportProgramInput = {
      name: this.draftName(),
      description: this.draftDescription(),
      exercises: this.draftExercises(),
    };
    if (await this.programs.saveProgram(input, this.editingProgramId())) {
      this.formOpen.set(false);
      this.notice.set(this.editingProgramId() ? 'Programme mis à jour.' : 'Programme enregistré.');
    }
  }

  protected async setArchived(program: SportProgram, isArchived: boolean): Promise<void> {
    this.notice.set(null);
    if (await this.programs.setProgramArchived(program.id, isArchived)) {
      this.notice.set(isArchived ? 'Programme archivé.' : 'Programme restauré.');
    }
  }
}
