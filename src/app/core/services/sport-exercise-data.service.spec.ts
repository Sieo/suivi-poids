import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { SPORT_EXERCISE_TEMPLATES } from '../data/sport-exercise-templates';
import { AuthService } from './auth.service';
import { SUPABASE_CLIENT } from '../supabase/supabase-client';
import { SportExerciseDataService } from './sport-exercise-data.service';

type QueryResult = { data: unknown; error: unknown };

const queryFor = (response: QueryResult) => {
  const query = {
    select: vi.fn(() => query),
    eq: vi.fn(() => query),
    order: vi.fn(() => query),
    insert: vi.fn(() => query),
    update: vi.fn(() => query),
    single: vi.fn(async () => response),
    then: (resolve: (value: QueryResult) => unknown, reject?: (reason: unknown) => unknown) =>
      Promise.resolve(response).then(resolve, reject),
  };
  return query;
};

const exerciseRows = (archivedKey?: string) =>
  SPORT_EXERCISE_TEMPLATES.map((template, index) => ({
    id: `exercise-${index}`,
    user_id: 'user-1',
    template_key: template.templateKey,
    name: template.name,
    description: null,
    primary_muscle_group: template.primaryMuscleGroup,
    secondary_muscle_groups: template.secondaryMuscleGroups,
    equipment_type: template.equipmentType,
    measurement_type: template.measurementType,
    image_url: null,
    notes: null,
    is_archived: template.templateKey === archivedKey,
    created_at: '2026-12-07T12:00:00Z',
    updated_at: '2026-12-07T12:00:00Z',
  }));

describe('SportExerciseDataService', () => {
  const configureService = (from: ReturnType<typeof vi.fn>) => {
    TestBed.configureTestingModule({
      providers: [
        {
          provide: AuthService,
          useValue: { user: signal({ id: 'user-1' }) },
        },
        {
          provide: SUPABASE_CLIENT,
          useValue: Promise.resolve({ from }),
        },
      ],
    });
    return TestBed.inject(SportExerciseDataService);
  };

  it('seeds only the example exercises once for the signed-in user', async () => {
    const rows = exerciseRows();
    const initialQuery = queryFor({ data: [], error: null });
    const insertQuery = queryFor({ data: null, error: null });
    const listQuery = queryFor({ data: rows, error: null });
    const repeatedCheckQuery = queryFor({ data: rows, error: null });
    const repeatedListQuery = queryFor({ data: rows, error: null });
    const from = vi
      .fn()
      .mockReturnValueOnce(initialQuery)
      .mockReturnValueOnce(insertQuery)
      .mockReturnValueOnce(listQuery)
      .mockReturnValueOnce(repeatedCheckQuery)
      .mockReturnValueOnce(repeatedListQuery);
    const service = configureService(from);

    expect(await service.loadExercises()).toBe(true);
    expect(await service.loadExercises()).toBe(true);

    expect(insertQuery.insert).toHaveBeenCalledOnce();
    expect(insertQuery.insert).toHaveBeenCalledWith(
      expect.arrayContaining([
        expect.objectContaining({ user_id: 'user-1', name: 'Hip thrust' }),
        expect.objectContaining({ user_id: 'user-1', name: 'Relevés de jambes' }),
      ]),
    );
    expect(service.exercises().map((exercise) => exercise.name)).toEqual(
      rows.map((exercise) => exercise.name),
    );
    expect(from).not.toHaveBeenCalledWith('sport_sessions');
    expect(service.error()).toBeNull();
  });

  it('keeps archived templates archived instead of recreating them', async () => {
    const rows = exerciseRows('hip-thrust');
    const existingQuery = queryFor({ data: rows, error: null });
    const listQuery = queryFor({ data: rows, error: null });
    const from = vi.fn().mockReturnValueOnce(existingQuery).mockReturnValueOnce(listQuery);
    const service = configureService(from);

    expect(await service.loadExercises(true)).toBe(true);

    expect(existingQuery.insert).not.toHaveBeenCalled();
    expect(
      service.exercises().find((exercise) => exercise.templateKey === 'hip-thrust')?.isArchived,
    ).toBe(true);
  });

  it('surfaces seed insertion failures when the templates remain missing', async () => {
    const checkQuery = queryFor({ data: [], error: null });
    const insertQuery = queryFor({ data: null, error: { message: 'permission denied' } });
    const verifyQuery = queryFor({ data: [], error: null });
    const from = vi
      .fn()
      .mockReturnValueOnce(checkQuery)
      .mockReturnValueOnce(insertQuery)
      .mockReturnValueOnce(verifyQuery);
    const service = configureService(from);

    expect(await service.loadExercises()).toBe(false);

    expect(service.error()).toContain('permission denied');
    expect(service.exercises()).toEqual([]);
    expect(service.loading()).toBe(false);
  });

  it('creates a custom exercise and normalizes optional text fields', async () => {
    const savedRow = {
      ...exerciseRows()[0],
      id: 'custom-exercise',
      template_key: null,
      name: 'Soulevé de terre',
      description: null,
      notes: null,
    };
    const saveQuery = queryFor({ data: savedRow, error: null });
    const service = configureService(vi.fn().mockReturnValue(saveQuery));

    expect(
      await service.saveExercise({
        name: '  Soulevé de terre  ',
        description: '  ',
        primaryMuscleGroup: 'back',
        secondaryMuscleGroups: ['glutes'],
        equipmentType: 'barbell',
        measurementType: 'weight_reps',
        imageUrl: null,
        notes: '',
      }),
    ).toBe(true);

    expect(saveQuery.insert).toHaveBeenCalledWith(
      expect.objectContaining({
        user_id: 'user-1',
        name: 'Soulevé de terre',
        description: null,
        notes: null,
      }),
    );
    expect(service.exercises()[0].name).toBe('Soulevé de terre');
  });

  it('archives exercises without deleting them', async () => {
    const updatedRow = { ...exerciseRows()[0], is_archived: true };
    const archiveQuery = queryFor({ data: updatedRow, error: null });
    const service = configureService(vi.fn().mockReturnValue(archiveQuery));

    expect(await service.setExerciseArchived(updatedRow.id, true)).toBe(true);

    expect(archiveQuery.update).toHaveBeenCalledWith({ is_archived: true });
    expect(service.exercises()[0].isArchived).toBe(true);
    expect(service.error()).toBeNull();
  });
});
