import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import type { SportProgramInput } from '../models/sport-program.model';
import { AuthService } from './auth.service';
import { SUPABASE_CLIENT } from '../supabase/supabase-client';
import { SportProgramDataService } from './sport-program-data.service';

type QueryResult = { data: unknown; error: { message: string; code?: string } | null };

const queryFor = (response: QueryResult) => {
  const query = {
    select: vi.fn(() => query),
    eq: vi.fn(() => query),
    in: vi.fn(() => query),
    order: vi.fn(() => query),
    update: vi.fn(() => query),
    single: vi.fn(async () => response),
    then: (resolve: (value: QueryResult) => unknown, reject?: (reason: unknown) => unknown) =>
      Promise.resolve(response).then(resolve, reject),
  };
  return query;
};

const programRow = {
  id: 'program-1',
  user_id: 'user-1',
  name: 'Force',
  description: 'Programme de base',
  is_archived: false,
  created_at: '2026-12-07T12:00:00Z',
  updated_at: '2026-12-07T12:00:00Z',
};

const programExerciseRow = {
  id: 'program-exercise-1',
  user_id: 'user-1',
  program_id: 'program-1',
  exercise_id: 'exercise-1',
  position: 0,
  target_sets: 3,
  target_reps: 10,
  target_weight_kg: 25,
  target_duration_seconds: null,
  rest_seconds: 90,
  notes: 'Contrôler le mouvement',
  created_at: '2026-12-07T12:00:00Z',
  updated_at: '2026-12-07T12:00:00Z',
};

describe('SportProgramDataService', () => {
  const configureService = (client: {
    from: ReturnType<typeof vi.fn>;
    rpc: ReturnType<typeof vi.fn>;
  }) => {
    TestBed.configureTestingModule({
      providers: [
        {
          provide: AuthService,
          useValue: { user: signal({ id: 'user-1' }) },
        },
        {
          provide: SUPABASE_CLIENT,
          useValue: Promise.resolve(client),
        },
      ],
    });
    return TestBed.inject(SportProgramDataService);
  };

  it('loads programs with their exercises in position order', async () => {
    const programsQuery = queryFor({ data: [programRow], error: null });
    const exercisesQuery = queryFor({ data: [programExerciseRow], error: null });
    const from = vi.fn().mockReturnValueOnce(programsQuery).mockReturnValueOnce(exercisesQuery);
    const service = configureService({ from, rpc: vi.fn() });

    expect(await service.loadPrograms(true)).toBe(true);

    expect(from).toHaveBeenNthCalledWith(1, 'sport_programs');
    expect(from).toHaveBeenNthCalledWith(2, 'sport_program_exercises');
    expect(service.programs()).toEqual([
      expect.objectContaining({
        id: 'program-1',
        name: 'Force',
        exercises: [
          expect.objectContaining({
            exerciseId: 'exercise-1',
            position: 0,
            targetSets: 3,
            targetReps: 10,
            targetWeightKg: 25,
            restSeconds: 90,
          }),
        ],
      }),
    ]);
  });

  it('saves program details and ordered exercise targets atomically', async () => {
    const programsQuery = queryFor({ data: [], error: null });
    const from = vi.fn().mockReturnValue(programsQuery);
    const rpc = vi.fn(async () => ({ data: 'program-1', error: null }));
    const service = configureService({ from, rpc });
    const input: SportProgramInput = {
      name: '  Programme force  ',
      description: '  Travail progressif ',
      exercises: [
        {
          exerciseId: 'exercise-1',
          targetSets: 3,
          targetReps: 10,
          targetWeightKg: 25,
          targetDurationSeconds: null,
          restSeconds: 90,
          notes: '  Garder une bonne posture  ',
        },
      ],
    };

    expect(await service.saveProgram(input)).toBe(true);

    expect(rpc).toHaveBeenCalledWith('save_sport_program', {
      p_program_id: null,
      p_name: 'Programme force',
      p_description: 'Travail progressif',
      p_exercises: [
        {
          exerciseId: 'exercise-1',
          targetSets: 3,
          targetReps: 10,
          targetWeightKg: 25,
          targetDurationSeconds: null,
          restSeconds: 90,
          notes: 'Garder une bonne posture',
        },
      ],
    });
    expect(service.error()).toBeNull();
  });

  it('surfaces duplicate active program names from the database', async () => {
    const rpc = vi.fn(async () => ({
      data: null,
      error: {
        code: '23505',
        message: 'duplicate key violates sport_programs_active_name_idx',
      },
    }));
    const service = configureService({ from: vi.fn(), rpc });

    expect(await service.saveProgram({ name: 'Force', description: null, exercises: [] })).toBe(
      false,
    );
    expect(service.error()).toContain('Un programme actif porte déjà ce nom.');
  });

  it('archives a program without removing its history', async () => {
    const archivedRow = { ...programRow, is_archived: true };
    const archiveQuery = queryFor({ data: archivedRow, error: null });
    const service = configureService({
      from: vi.fn().mockReturnValue(archiveQuery),
      rpc: vi.fn(),
    });
    service.programs.set([
      {
        id: programRow.id,
        userId: programRow.user_id,
        name: programRow.name,
        description: programRow.description,
        isArchived: false,
        exercises: [],
        createdAt: programRow.created_at,
        updatedAt: programRow.updated_at,
      },
    ]);

    expect(await service.setProgramArchived(programRow.id, true)).toBe(true);

    expect(archiveQuery.update).toHaveBeenCalledWith({ is_archived: true });
    expect(service.programs()[0].isArchived).toBe(true);
  });
});
