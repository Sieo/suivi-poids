import { inject, Injectable, signal } from '@angular/core';
import { AuthService } from './auth.service';
import { SPORT_EXERCISE_TEMPLATES } from '../data/sport-exercise-templates';
import type { SportExercise, SportExerciseInput } from '../models/sport-exercise.model';
import { SUPABASE_CLIENT } from '../supabase/supabase-client';
import type { Database } from '../supabase/database.types';

type ExerciseRow = Database['public']['Tables']['sport_exercises']['Row'];
type TemplateStatus = Pick<ExerciseRow, 'template_key' | 'name' | 'is_archived'>;

const normalizeName = (name: string): string => name.trim().toLocaleLowerCase();

const mapExercise = (row: ExerciseRow): SportExercise => ({
  id: row.id,
  userId: row.user_id,
  templateKey: row.template_key,
  name: row.name,
  description: row.description,
  primaryMuscleGroup: row.primary_muscle_group,
  secondaryMuscleGroups: row.secondary_muscle_groups,
  equipmentType: row.equipment_type,
  measurementType: row.measurement_type,
  imageUrl: row.image_url,
  notes: row.notes,
  isArchived: row.is_archived,
  createdAt: row.created_at,
  updatedAt: row.updated_at,
});

@Injectable({ providedIn: 'root' })
export class SportExerciseDataService {
  private readonly auth = inject(AuthService);
  private readonly client = inject(SUPABASE_CLIENT);
  private loadRequest = 0;

  readonly exercises = signal<SportExercise[]>([]);
  readonly loading = signal(false);
  readonly saving = signal(false);
  readonly error = signal<string | null>(null);

  async loadExercises(includeArchived = false): Promise<boolean> {
    const request = ++this.loadRequest;
    this.loading.set(true);
    this.error.set(null);

    try {
      const userId = this.auth.user()?.id;
      if (!userId) {
        throw new Error('Connectez-vous pour consulter le catalogue d’exercices.');
      }

      const client = await this.client;
      await this.ensureTemplateExercises(client, userId);

      let query = client.from('sport_exercises').select('*').eq('user_id', userId);
      if (!includeArchived) {
        query = query.eq('is_archived', false);
      }

      const { data, error } = await query.order('name', { ascending: true });
      if (error) {
        throw new Error(error.message);
      }
      if (request !== this.loadRequest || this.auth.user()?.id !== userId) {
        throw new Error('La session a changé pendant le chargement. Rechargez le catalogue.');
      }

      this.exercises.set(data.map(mapExercise));
      return true;
    } catch (error) {
      if (request === this.loadRequest) {
        this.exercises.set([]);
        this.error.set(
          error instanceof Error
            ? `Impossible de charger le catalogue d’exercices : ${error.message}`
            : 'Impossible de charger le catalogue d’exercices. Réessayez.',
        );
      }
      return false;
    } finally {
      if (request === this.loadRequest) {
        this.loading.set(false);
      }
    }
  }

  async saveExercise(
    input: SportExerciseInput,
    exerciseId: string | null = null,
  ): Promise<boolean> {
    this.saving.set(true);
    this.error.set(null);

    try {
      const userId = this.auth.user()?.id;
      if (!userId) {
        throw new Error('Connectez-vous avant d’enregistrer un exercice.');
      }

      const name = input.name.trim();
      if (!name) {
        throw new Error('Le nom de l’exercice est obligatoire.');
      }

      const fields = {
        name,
        description: this.optionalText(input.description),
        primary_muscle_group: input.primaryMuscleGroup,
        secondary_muscle_groups: input.secondaryMuscleGroups,
        equipment_type: input.equipmentType,
        measurement_type: input.measurementType,
        image_url: this.optionalText(input.imageUrl),
        notes: this.optionalText(input.notes),
      };
      const client = await this.client;
      const result = exerciseId
        ? await client
            .from('sport_exercises')
            .update(fields)
            .eq('user_id', userId)
            .eq('id', exerciseId)
            .select('*')
            .single()
        : await client
            .from('sport_exercises')
            .insert({ ...fields, user_id: userId })
            .select('*')
            .single();

      if (result.error) {
        if (
          result.error.code === '23505' &&
          result.error.message.includes('sport_exercises_active_name_idx')
        ) {
          throw new Error('Un exercice actif porte déjà ce nom.');
        }
        throw new Error(result.error.message);
      }
      if (this.auth.user()?.id !== userId) {
        throw new Error('La session a changé pendant l’enregistrement. Rechargez le catalogue.');
      }

      const savedExercise = mapExercise(result.data);
      this.exercises.update((exercises) =>
        [...exercises.filter((exercise) => exercise.id !== savedExercise.id), savedExercise].sort(
          (left, right) => left.name.localeCompare(right.name),
        ),
      );
      return true;
    } catch (error) {
      this.error.set(
        error instanceof Error
          ? `Impossible d’enregistrer l’exercice : ${error.message}`
          : 'Impossible d’enregistrer l’exercice. Réessayez.',
      );
      return false;
    } finally {
      this.saving.set(false);
    }
  }

  async setExerciseArchived(exerciseId: string, isArchived: boolean): Promise<boolean> {
    this.saving.set(true);
    this.error.set(null);

    try {
      const userId = this.auth.user()?.id;
      if (!userId) {
        throw new Error('Connectez-vous avant de modifier le catalogue.');
      }

      const client = await this.client;
      const { data, error } = await client
        .from('sport_exercises')
        .update({ is_archived: isArchived })
        .eq('user_id', userId)
        .eq('id', exerciseId)
        .select('*')
        .single();

      if (error) {
        throw new Error(error.message);
      }
      if (this.auth.user()?.id !== userId) {
        throw new Error('La session a changé pendant la modification. Rechargez le catalogue.');
      }

      const updatedExercise = mapExercise(data);
      this.exercises.update((exercises) =>
        [
          ...exercises.filter((exercise) => exercise.id !== updatedExercise.id),
          updatedExercise,
        ].sort((left, right) => left.name.localeCompare(right.name)),
      );
      return true;
    } catch (error) {
      this.error.set(
        error instanceof Error
          ? `Impossible de modifier l’exercice : ${error.message}`
          : 'Impossible de modifier l’exercice. Réessayez.',
      );
      return false;
    } finally {
      this.saving.set(false);
    }
  }

  private async ensureTemplateExercises(
    client: Awaited<typeof this.client>,
    userId: string,
  ): Promise<void> {
    const { data, error } = await client
      .from('sport_exercises')
      .select('template_key, name, is_archived')
      .eq('user_id', userId);
    if (error) {
      throw new Error(`Impossible de vérifier le catalogue initial : ${error.message}`);
    }

    const missingTemplates = this.missingTemplates(data);
    if (missingTemplates.length === 0) {
      return;
    }

    const { error: insertError } = await client.from('sport_exercises').insert(
      missingTemplates.map((template) => ({
        user_id: userId,
        template_key: template.templateKey,
        name: template.name,
        primary_muscle_group: template.primaryMuscleGroup,
        secondary_muscle_groups: template.secondaryMuscleGroups,
        equipment_type: template.equipmentType,
        measurement_type: template.measurementType,
      })),
    );
    if (!insertError) {
      return;
    }

    const { data: refreshed, error: refreshError } = await client
      .from('sport_exercises')
      .select('template_key, name, is_archived')
      .eq('user_id', userId);
    if (refreshError) {
      throw new Error(
        `Impossible d’ajouter les exercices de départ : ${insertError.message}. ` +
          `La vérification après échec a aussi échoué : ${refreshError.message}`,
      );
    }
    if (this.missingTemplates(refreshed).length > 0) {
      throw new Error(`Impossible d’ajouter les exercices de départ : ${insertError.message}`);
    }
  }

  private missingTemplates(existing: TemplateStatus[]): typeof SPORT_EXERCISE_TEMPLATES {
    const templateKeys = new Set(
      existing.flatMap((exercise) => (exercise.template_key ? [exercise.template_key] : [])),
    );
    const activeNames = new Set(
      existing
        .filter((exercise) => !exercise.is_archived)
        .map((exercise) => normalizeName(exercise.name)),
    );

    return SPORT_EXERCISE_TEMPLATES.filter(
      (template) =>
        !templateKeys.has(template.templateKey) && !activeNames.has(normalizeName(template.name)),
    );
  }

  private optionalText(value: string | null): string | null {
    return value?.trim() || null;
  }
}
