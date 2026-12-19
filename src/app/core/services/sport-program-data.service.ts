import { inject, Injectable, signal } from '@angular/core';
import { AuthService } from './auth.service';
import type {
  SportProgram,
  SportProgramExercise,
  SportProgramInput,
} from '../models/sport-program.model';
import { SUPABASE_CLIENT } from '../supabase/supabase-client';
import type { Database } from '../supabase/database.types';

type ProgramRow = Database['public']['Tables']['sport_programs']['Row'];
type ProgramExerciseRow = Database['public']['Tables']['sport_program_exercises']['Row'];

const mapProgramExercise = (row: ProgramExerciseRow): SportProgramExercise => ({
  id: row.id,
  programId: row.program_id,
  exerciseId: row.exercise_id,
  position: row.position,
  targetSets: row.target_sets,
  targetReps: row.target_reps,
  targetWeightKg: row.target_weight_kg,
  targetDurationSeconds: row.target_duration_seconds,
  restSeconds: row.rest_seconds,
  notes: row.notes,
});

const mapProgram = (row: ProgramRow, exercises: SportProgramExercise[]): SportProgram => ({
  id: row.id,
  userId: row.user_id,
  name: row.name,
  description: row.description,
  isArchived: row.is_archived,
  exercises,
  createdAt: row.created_at,
  updatedAt: row.updated_at,
});

@Injectable({ providedIn: 'root' })
export class SportProgramDataService {
  private readonly auth = inject(AuthService);
  private readonly client = inject(SUPABASE_CLIENT);
  private loadRequest = 0;

  readonly programs = signal<SportProgram[]>([]);
  readonly loading = signal(false);
  readonly saving = signal(false);
  readonly error = signal<string | null>(null);

  async loadPrograms(includeArchived = false): Promise<boolean> {
    const request = ++this.loadRequest;
    this.loading.set(true);
    this.error.set(null);

    try {
      const userId = this.auth.user()?.id;
      if (!userId) {
        throw new Error('Connectez-vous pour consulter vos programmes.');
      }

      const client = await this.client;
      let query = client.from('sport_programs').select('*').eq('user_id', userId);
      if (!includeArchived) {
        query = query.eq('is_archived', false);
      }
      const { data: programRows, error: programError } = await query.order('name', {
        ascending: true,
      });
      if (programError) {
        throw new Error(programError.message);
      }

      const programIds = programRows.map((program) => program.id);
      let exerciseRows: ProgramExerciseRow[] = [];
      if (programIds.length > 0) {
        const { data, error } = await client
          .from('sport_program_exercises')
          .select('*')
          .eq('user_id', userId)
          .in('program_id', programIds)
          .order('position', { ascending: true });
        if (error) {
          throw new Error(error.message);
        }
        exerciseRows = data;
      }

      if (request !== this.loadRequest || this.auth.user()?.id !== userId) {
        throw new Error('La session a changé pendant le chargement. Rechargez les programmes.');
      }

      const exercisesByProgram = new Map<string, SportProgramExercise[]>();
      for (const row of exerciseRows) {
        const exercises = exercisesByProgram.get(row.program_id) ?? [];
        exercises.push(mapProgramExercise(row));
        exercisesByProgram.set(row.program_id, exercises);
      }

      this.programs.set(
        programRows.map((program) => mapProgram(program, exercisesByProgram.get(program.id) ?? [])),
      );
      return true;
    } catch (error) {
      if (request === this.loadRequest) {
        this.programs.set([]);
        this.error.set(
          error instanceof Error
            ? `Impossible de charger les programmes : ${error.message}`
            : 'Impossible de charger les programmes. Réessayez.',
        );
      }
      return false;
    } finally {
      if (request === this.loadRequest) {
        this.loading.set(false);
      }
    }
  }

  async saveProgram(input: SportProgramInput, programId: string | null = null): Promise<boolean> {
    this.saving.set(true);
    this.error.set(null);

    try {
      const userId = this.auth.user()?.id;
      if (!userId) {
        throw new Error('Connectez-vous avant d’enregistrer un programme.');
      }

      const name = input.name.trim();
      if (!name) {
        throw new Error('Le nom du programme est obligatoire.');
      }

      const client = await this.client;
      const { error } = await client.rpc('save_sport_program', {
        p_program_id: programId,
        p_name: name,
        p_description: input.description?.trim() || null,
        p_exercises: input.exercises.map((exercise) => ({
          exerciseId: exercise.exerciseId,
          targetSets: exercise.targetSets,
          targetReps: exercise.targetReps,
          targetWeightKg: exercise.targetWeightKg,
          targetDurationSeconds: exercise.targetDurationSeconds,
          restSeconds: exercise.restSeconds,
          notes: exercise.notes?.trim() || null,
        })),
      });
      if (error) {
        if (error.code === '23505' && error.message.includes('sport_programs_active_name_idx')) {
          throw new Error('Un programme actif porte déjà ce nom.');
        }
        throw new Error(error.message);
      }
      if (this.auth.user()?.id !== userId) {
        throw new Error('La session a changé pendant l’enregistrement. Rechargez les programmes.');
      }

      await this.loadPrograms(true);
      return true;
    } catch (error) {
      this.error.set(
        error instanceof Error
          ? `Impossible d’enregistrer le programme : ${error.message}`
          : 'Impossible d’enregistrer le programme. Réessayez.',
      );
      return false;
    } finally {
      this.saving.set(false);
    }
  }

  async setProgramArchived(programId: string, isArchived: boolean): Promise<boolean> {
    this.saving.set(true);
    this.error.set(null);

    try {
      const userId = this.auth.user()?.id;
      if (!userId) {
        throw new Error('Connectez-vous avant de modifier un programme.');
      }

      const client = await this.client;
      const { data, error } = await client
        .from('sport_programs')
        .update({ is_archived: isArchived })
        .eq('user_id', userId)
        .eq('id', programId)
        .select('*')
        .single();
      if (error) {
        throw new Error(error.message);
      }
      if (this.auth.user()?.id !== userId) {
        throw new Error('La session a changé pendant la modification. Rechargez les programmes.');
      }

      this.programs.update((programs) =>
        programs.map((program) =>
          program.id === data.id ? { ...program, isArchived: data.is_archived } : program,
        ),
      );
      return true;
    } catch (error) {
      this.error.set(
        error instanceof Error
          ? `Impossible de modifier le programme : ${error.message}`
          : 'Impossible de modifier le programme. Réessayez.',
      );
      return false;
    } finally {
      this.saving.set(false);
    }
  }
}
