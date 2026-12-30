import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import type { SportExercise } from '../models/sport-exercise.model';
import type { SportProgram } from '../models/sport-program.model';
import type { SportSession } from '../models/sport-session.model';
import type { Database } from '../supabase/database.types';
import { AuthService } from './auth.service';
import { SUPABASE_CLIENT } from '../supabase/supabase-client';
import { SportSessionDataService } from './sport-session-data.service';

describe('SportSessionDataService', () => {
  const rpc = vi.fn();

  const configureService = (from = vi.fn()) => {
    localStorage.clear();
    rpc.mockReset();
    TestBed.configureTestingModule({
      providers: [
        {
          provide: AuthService,
          useValue: { user: signal({ id: 'user-1' }) },
        },
        {
          provide: SUPABASE_CLIENT,
          useValue: Promise.resolve({ from, rpc }),
        },
      ],
    });
    return TestBed.inject(SportSessionDataService);
  };

  const exercise: SportExercise = {
    id: 'exercise-1',
    userId: 'user-1',
    templateKey: null,
    name: 'Hip thrust',
    description: null,
    primaryMuscleGroup: 'glutes',
    secondaryMuscleGroups: [],
    equipmentType: 'barbell',
    measurementType: 'weight_reps',
    imageUrl: null,
    notes: null,
    isArchived: false,
    createdAt: '2026-12-01T12:00:00Z',
    updatedAt: '2026-12-01T12:00:00Z',
  };

  const program: SportProgram = {
    id: 'program-1',
    userId: 'user-1',
    name: 'Bas du corps',
    description: null,
    isArchived: false,
    exercises: [
      {
        id: 'program-exercise-1',
        programId: 'program-1',
        exerciseId: exercise.id,
        position: 0,
        targetSets: 2,
        targetReps: 10,
        targetWeightKg: 20,
        targetDurationSeconds: null,
        restSeconds: 60,
        notes: null,
      },
    ],
    createdAt: '2026-12-01T12:00:00Z',
    updatedAt: '2026-12-01T12:00:00Z',
  };

  const queryFor = (response: { data: unknown; error: unknown; count?: number | null }) => {
    const query = {
      select: vi.fn(() => query),
      eq: vi.fn(() => query),
      gte: vi.fn(() => query),
      lte: vi.fn(() => query),
      in: vi.fn(() => query),
      order: vi.fn(() => query),
      range: vi.fn(() => query),
      limit: vi.fn(() => query),
      maybeSingle: vi.fn(async () => response),
      single: vi.fn(async () => response),
      then: (resolve: (value: typeof response) => unknown, reject?: (reason: unknown) => unknown) =>
        Promise.resolve(response).then(resolve, reject),
    };
    return query;
  };

  it('starts from a program and prefills previous values without marking sets completed', async () => {
    const service = configureService();
    rpc.mockImplementation(async (functionName: string) =>
      functionName === 'get_sport_previous_performance'
        ? {
            data: [
              {
                exercise_id: exercise.id,
                session_date: '2026-12-08',
                set_type: 'work',
                weight_kg: 25,
                repetitions: 9,
                duration_seconds: null,
                distance_meters: null,
                assistance_kg: null,
                rir: 2,
                rpe: null,
                notes: null,
              },
              {
                exercise_id: exercise.id,
                session_date: '2026-12-08',
                set_type: 'work',
                weight_kg: 27.5,
                repetitions: 8,
                duration_seconds: null,
                distance_meters: null,
                assistance_kg: null,
                rir: null,
                rpe: 8,
                notes: null,
              },
            ],
            error: null,
          }
        : { data: 'session-id', error: null },
    );
    const session = await service.startSession('strength', program, [exercise], null, '2026-12-10');
    await service.retrySync();

    expect(session?.programNameSnapshot).toBe('Bas du corps');
    expect(session?.sessionDate).toBe('2026-12-10');
    expect(session?.exercises[0].exerciseNameSnapshot).toBe('Hip thrust');
    expect(session?.exercises[0].sets.map((set) => [set.weightKg, set.repetitions])).toEqual([
      [25, 9],
      [27.5, 8],
    ]);
    expect(session?.exercises[0].sets.every((set) => !set.isCompleted)).toBe(true);
    expect(rpc).toHaveBeenCalledWith(
      'save_sport_session',
      expect.objectContaining({ p_session_id: session?.id }),
    );
    expect(rpc).toHaveBeenCalledWith(
      'get_sport_previous_performance',
      expect.objectContaining({ p_before_date: '2026-12-10' }),
    );
  });

  it('keeps an offline draft locally and restores the same session id', async () => {
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    const service = configureService();

    const session = await service.startSession('strength', null, []);
    expect(session).not.toBeNull();
    expect(service.syncState()).toBe('offline');
    expect(rpc).not.toHaveBeenCalled();

    service.session.set(null);
    const restored = await service.loadActiveSession();

    expect(restored?.id).toBe(session?.id);
    expect(service.session()?.id).toBe(session?.id);
    expect(rpc).not.toHaveBeenCalled();
  });

  it('retries the same session id so repeated synchronization cannot duplicate it', async () => {
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    const service = configureService();
    const session = await service.startSession('walking', null, []);
    expect(session).not.toBeNull();

    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(true);
    rpc.mockResolvedValue({ data: session?.id, error: null });
    await service.retrySync();
    await service.retrySync();

    const saves = rpc.mock.calls.filter(([functionName]) => functionName === 'save_sport_session');
    expect(saves).toHaveLength(2);
    expect(saves[0][1].p_session_id).toBe(session?.id);
    expect(saves[1][1].p_session_id).toBe(session?.id);
  });

  it('counts only exercises with validated work sets in paged history results', async () => {
    const today = new Date();
    const todayIso = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
    const sessionRow = {
      id: 'completed-session',
      activity_type: 'strength',
      session_date: '2026-12-18',
      duration_seconds: 3600,
      program_id: 'program-1',
      program_name_snapshot: 'Bas du corps',
      feeling: null,
    };
    const sessionQuery = queryFor({ data: [sessionRow], error: null, count: 1 });
    const exerciseQuery = queryFor({
      data: [
        { id: 'performed-exercise', session_id: sessionRow.id },
        { id: 'empty-exercise', session_id: sessionRow.id },
      ],
      error: null,
    });
    const setsQuery = queryFor({
      data: [{ session_exercise_id: 'performed-exercise' }],
      error: null,
    });
    const from = vi
      .fn()
      .mockReturnValueOnce(sessionQuery)
      .mockReturnValueOnce(exerciseQuery)
      .mockReturnValueOnce(setsQuery);
    const service = configureService(from);

    const result = await service.loadHistory({
      activityType: 'strength',
      fromDate: '2026-12-01',
      offset: 20,
      programId: 'program-1',
      toDate: todayIso,
    });

    expect(result).toEqual({
      items: [
        expect.objectContaining({
          id: 'completed-session',
          exerciseCount: 1,
        }),
      ],
      total: 1,
    });
    expect(sessionQuery.eq).toHaveBeenCalledWith('status', 'completed');
    expect(sessionQuery.eq).toHaveBeenCalledWith('activity_type', 'strength');
    expect(sessionQuery.eq).toHaveBeenCalledWith('program_id', 'program-1');
    expect(sessionQuery.gte).toHaveBeenCalledWith('session_date', '2026-12-01');
    expect(sessionQuery.lte).toHaveBeenCalledWith('session_date', todayIso);
    expect(sessionQuery.range).toHaveBeenCalledWith(20, 39);
    expect(setsQuery.eq).toHaveBeenCalledWith('is_completed', true);
    expect(setsQuery.eq).toHaveBeenCalledWith('set_type', 'work');
  });

  it('exports matching completed sessions with their exercises and sets', async () => {
    const sessionRow: Database['public']['Tables']['sport_sessions']['Row'] = {
      id: 'session-export',
      user_id: 'user-1',
      program_id: 'program-1',
      program_name_snapshot: 'Bas du corps',
      activity_type: 'strength',
      status: 'completed',
      session_date: '2026-12-18',
      started_at: '2026-12-18T10:00:00Z',
      ended_at: '2026-12-18T11:00:00Z',
      duration_seconds: 3600,
      distance_meters: null,
      elevation_gain_meters: null,
      steps_count: null,
      difficulty: 4,
      average_heart_rate_bpm: 120,
      feeling: 'Bonne énergie',
      fatigue_level: 2,
      notes: null,
      created_at: '2026-12-18T10:00:00Z',
      updated_at: '2026-12-18T11:00:00Z',
    };
    const exerciseRow: Database['public']['Tables']['sport_session_exercises']['Row'] = {
      id: 'session-exercise-export',
      user_id: 'user-1',
      session_id: sessionRow.id,
      exercise_id: 'exercise-1',
      exercise_name_snapshot: 'Hip thrust',
      measurement_type_snapshot: 'weight_reps',
      position: 0,
      notes: 'Amplitude contrôlée',
      discomfort_notes: null,
      created_at: '2026-12-18T10:00:00Z',
      updated_at: '2026-12-18T10:00:00Z',
    };
    const setRow: Database['public']['Tables']['sport_session_sets']['Row'] = {
      id: 'set-export',
      user_id: 'user-1',
      session_exercise_id: exerciseRow.id,
      set_number: 1,
      set_type: 'work',
      weight_kg: 40,
      repetitions: 10,
      duration_seconds: null,
      distance_meters: null,
      assistance_kg: null,
      rir: 2,
      rpe: 8,
      is_completed: true,
      notes: null,
      created_at: '2026-12-18T10:00:00Z',
      updated_at: '2026-12-18T10:00:00Z',
    };
    const sessionQuery = queryFor({ data: [sessionRow], error: null });
    const exerciseQuery = queryFor({ data: [exerciseRow], error: null });
    const setsQuery = queryFor({ data: [setRow], error: null });
    const from = vi
      .fn()
      .mockReturnValueOnce(sessionQuery)
      .mockReturnValueOnce(exerciseQuery)
      .mockReturnValueOnce(setsQuery);
    const service = configureService(from);

    const result = await service.loadSessionsForExport({
      activityType: 'strength',
      fromDate: '2026-12-01',
      programId: 'program-1',
      toDate: '2026-12-19',
    });

    expect(result).toHaveLength(1);
    expect(result?.[0]).toMatchObject({
      id: sessionRow.id,
      programNameSnapshot: 'Bas du corps',
      exercises: [
        {
          exerciseNameSnapshot: 'Hip thrust',
          notes: 'Amplitude contrôlée',
          sets: [{ weightKg: 40, repetitions: 10, isCompleted: true }],
        },
      ],
    });
    expect(sessionQuery.eq).toHaveBeenCalledWith('status', 'completed');
    expect(sessionQuery.eq).toHaveBeenCalledWith('activity_type', 'strength');
    expect(sessionQuery.eq).toHaveBeenCalledWith('program_id', 'program-1');
    expect(sessionQuery.gte).toHaveBeenCalledWith('session_date', '2026-12-01');
    expect(sessionQuery.lte).toHaveBeenCalledWith('session_date', '2026-12-19');
  });

  it('builds progression points from completed work sets only', async () => {
    const exerciseRowsQuery = queryFor({
      data: [
        {
          id: 'session-exercise-1',
          session_id: 'session-1',
          exercise_name_snapshot: 'Hip thrust',
          measurement_type_snapshot: 'weight_reps',
        },
      ],
      error: null,
    });
    const sessionsQuery = queryFor({
      data: [{ id: 'session-1', session_date: '2026-12-18' }],
      error: null,
    });
    const setsQuery = queryFor({
      data: [
        {
          session_exercise_id: 'session-exercise-1',
          set_type: 'work',
          weight_kg: 40,
          repetitions: 10,
          duration_seconds: null,
          distance_meters: null,
          assistance_kg: null,
          is_completed: true,
        },
        {
          session_exercise_id: 'session-exercise-1',
          set_type: 'warmup',
          weight_kg: 100,
          repetitions: 10,
          duration_seconds: null,
          distance_meters: null,
          assistance_kg: null,
          is_completed: true,
        },
        {
          session_exercise_id: 'session-exercise-1',
          set_type: 'work',
          weight_kg: 999,
          repetitions: 20,
          duration_seconds: null,
          distance_meters: null,
          assistance_kg: null,
          is_completed: false,
        },
      ],
      error: null,
    });
    const from = vi
      .fn()
      .mockReturnValueOnce(exerciseRowsQuery)
      .mockReturnValueOnce(sessionsQuery)
      .mockReturnValueOnce(setsQuery);
    const service = configureService(from);

    const result = await service.loadExerciseProgress('exercise-1', '2026-12-01');

    expect(result).toHaveLength(1);
    expect(result?.[0]).toMatchObject({
      sessionId: 'session-1',
      totalVolumeKg: 400,
      totalRepetitions: 10,
      bestWeightKg: 40,
      bestWeightRepetitions: 10,
    });
    expect(result?.[0].workSets).toHaveLength(1);
    expect(sessionsQuery.eq).toHaveBeenCalledWith('status', 'completed');
    expect(sessionsQuery.gte).toHaveBeenCalledWith('session_date', '2026-12-01');
  });

  it('excludes validated warmup sets from the completed-set count', () => {
    const service = configureService();
    const completedSession: SportSession = {
      id: 'session-summary',
      userId: 'user-1',
      programId: null,
      programNameSnapshot: null,
      activityType: 'strength',
      status: 'completed',
      sessionDate: '2026-12-18',
      startedAt: null,
      endedAt: null,
      durationSeconds: null,
      distanceMeters: null,
      elevationGainMeters: null,
      stepsCount: null,
      difficulty: null,
      averageHeartRateBpm: null,
      feeling: null,
      fatigueLevel: null,
      notes: null,
      exercises: [
        {
          id: 'session-exercise',
          sessionId: 'session-summary',
          exerciseId: 'exercise-1',
          exerciseNameSnapshot: 'Hip thrust',
          measurementTypeSnapshot: 'weight_reps',
          position: 0,
          notes: null,
          discomfortNotes: null,
          sets: [
            {
              id: 'warmup',
              sessionExerciseId: 'session-exercise',
              setNumber: 1,
              setType: 'warmup',
              weightKg: 20,
              repetitions: 10,
              durationSeconds: null,
              distanceMeters: null,
              assistanceKg: null,
              rir: null,
              rpe: null,
              isCompleted: true,
              notes: null,
            },
            {
              id: 'work',
              sessionExerciseId: 'session-exercise',
              setNumber: 2,
              setType: 'work',
              weightKg: 40,
              repetitions: 10,
              durationSeconds: null,
              distanceMeters: null,
              assistanceKg: null,
              rir: null,
              rpe: null,
              isCompleted: true,
              notes: null,
            },
          ],
        },
      ],
      createdAt: '2026-12-18T10:00:00Z',
      updatedAt: '2026-12-18T10:00:00Z',
    };

    expect(service.getCompletedSetCount(completedSession)).toBe(1);
  });

  it('duplicates a completed session with fresh ids and unvalidated sets', async () => {
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(true);
    const originalSession = {
      id: 'session-1',
      user_id: 'user-1',
      program_id: 'program-1',
      program_name_snapshot: 'Bas du corps',
      activity_type: 'strength',
      status: 'completed',
      session_date: '2026-12-10',
      started_at: '2026-12-10T10:00:00Z',
      ended_at: '2026-12-10T11:00:00Z',
      duration_seconds: 3600,
      distance_meters: null,
      elevation_gain_meters: null,
      steps_count: null,
      difficulty: null,
      average_heart_rate_bpm: null,
      feeling: 'Bonne énergie',
      fatigue_level: null,
      notes: null,
      created_at: '2026-12-10T10:00:00Z',
      updated_at: '2026-12-10T11:00:00Z',
    };
    const exerciseRow = {
      id: 'session-exercise-1',
      session_id: 'session-1',
      exercise_id: 'exercise-1',
      exercise_name_snapshot: 'Hip thrust',
      measurement_type_snapshot: 'weight_reps',
      position: 0,
      notes: null,
      discomfort_notes: null,
    };
    const setRow = {
      id: 'set-1',
      session_exercise_id: 'session-exercise-1',
      set_number: 1,
      set_type: 'work',
      weight_kg: 40,
      repetitions: 10,
      duration_seconds: null,
      distance_meters: null,
      assistance_kg: null,
      rir: null,
      rpe: null,
      is_completed: true,
      notes: null,
    };
    const activeQuery = queryFor({ data: null, error: null });
    const sessionQuery = queryFor({ data: originalSession, error: null });
    const exerciseQuery = queryFor({ data: [exerciseRow], error: null });
    const setsQuery = queryFor({ data: [setRow], error: null });
    const from = vi
      .fn()
      .mockReturnValueOnce(activeQuery)
      .mockReturnValueOnce(sessionQuery)
      .mockReturnValueOnce(exerciseQuery)
      .mockReturnValueOnce(setsQuery);
    const service = configureService(from);
    rpc.mockResolvedValue({ data: 'duplicate-session-id', error: null });

    const duplicated = await service.duplicateSession('session-1');

    expect(duplicated).not.toBeNull();
    expect(duplicated?.id).not.toBe('session-1');
    expect(duplicated?.status).toBe('in_progress');
    expect(duplicated?.programNameSnapshot).toBe('Bas du corps');
    expect(duplicated?.exercises[0].id).not.toBe('session-exercise-1');
    expect(duplicated?.exercises[0].sets[0].id).not.toBe('set-1');
    expect(duplicated?.exercises[0].sets[0]).toMatchObject({
      weightKg: 40,
      repetitions: 10,
      isCompleted: false,
    });
  });
});
