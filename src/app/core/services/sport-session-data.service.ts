import { DestroyRef, inject, Injectable, signal } from '@angular/core';
import { AuthService } from './auth.service';
import type { SportExercise } from '../models/sport-exercise.model';
import type { SportProgram } from '../models/sport-program.model';
import type {
  SportActivityType,
  SportSession,
  SportSessionExercise,
  SportSessionSet,
} from '../models/sport-session.model';
import { SUPABASE_CLIENT } from '../supabase/supabase-client';
import type { Database } from '../supabase/database.types';

type SessionRow = Database['public']['Tables']['sport_sessions']['Row'];
type SessionExerciseRow = Database['public']['Tables']['sport_session_exercises']['Row'];
type SessionSetRow = Database['public']['Tables']['sport_session_sets']['Row'];
type PreviousPerformance =
  Database['public']['Functions']['get_sport_previous_performance']['Returns'][number];

export interface SportHistoryFilters {
  activityType: SportActivityType | 'all';
  fromDate: string | null;
  offset: number;
  programId: string | 'all';
  toDate: string | null;
}

export interface SportHistoryItem {
  id: string;
  activityType: SportActivityType;
  sessionDate: string;
  durationSeconds: number | null;
  programId: string | null;
  programNameSnapshot: string | null;
  feeling: string | null;
  exerciseCount: number;
}

export interface SportProgressSet {
  setType: SportSessionSet['setType'];
  weightKg: number | null;
  repetitions: number | null;
  durationSeconds: number | null;
  distanceMeters: number | null;
  assistanceKg: number | null;
}

export interface SportExerciseProgressPoint {
  sessionId: string;
  sessionDate: string;
  exerciseName: string;
  measurementType: SportSessionExercise['measurementTypeSnapshot'];
  workSets: SportProgressSet[];
  totalRepetitions: number;
  totalDurationSeconds: number;
  totalDistanceMeters: number;
  totalVolumeKg: number;
  bestWeightKg: number | null;
  bestWeightRepetitions: number | null;
}

export interface SportHistoryPage {
  items: SportHistoryItem[];
  total: number;
}

const HISTORY_PAGE_SIZE = 20;
const QUERY_BATCH_SIZE = 100;

export type SessionSyncState =
  'idle' | 'local' | 'pending' | 'saving' | 'synced' | 'offline' | 'error';

const localDate = (date: Date): string =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;

const createId = (): string => {
  if (typeof globalThis.crypto.randomUUID === 'function') {
    return globalThis.crypto.randomUUID();
  }
  const bytes = globalThis.crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = [...bytes].map((byte) => byte.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
};

const localDraftKey = (userId: string): string => `sport-session-draft:${userId}`;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null;

const isSessionDraft = (value: unknown): value is SportSession => {
  if (!isRecord(value)) {
    return false;
  }
  const statuses = ['draft', 'in_progress', 'completed', 'cancelled'];
  const activities = [
    'strength',
    'walking',
    'hiking',
    'cycling',
    'running',
    'yoga',
    'climbing',
    'swimming',
    'other',
  ];
  return (
    typeof value['id'] === 'string' &&
    typeof value['userId'] === 'string' &&
    typeof value['sessionDate'] === 'string' &&
    typeof value['activityType'] === 'string' &&
    activities.includes(value['activityType']) &&
    typeof value['status'] === 'string' &&
    statuses.includes(value['status']) &&
    Array.isArray(value['exercises']) &&
    value['exercises'].every(
      (exercise) =>
        isRecord(exercise) &&
        typeof exercise['id'] === 'string' &&
        typeof exercise['exerciseNameSnapshot'] === 'string' &&
        typeof exercise['measurementTypeSnapshot'] === 'string' &&
        Array.isArray(exercise['sets']) &&
        exercise['sets'].every(
          (set) =>
            isRecord(set) &&
            typeof set['id'] === 'string' &&
            typeof set['setNumber'] === 'number' &&
            typeof set['isCompleted'] === 'boolean',
        ),
    )
  );
};

const mapSet = (row: SessionSetRow): SportSessionSet => ({
  id: row.id,
  sessionExerciseId: row.session_exercise_id,
  setNumber: row.set_number,
  setType: row.set_type,
  weightKg: row.weight_kg,
  repetitions: row.repetitions,
  durationSeconds: row.duration_seconds,
  distanceMeters: row.distance_meters,
  assistanceKg: row.assistance_kg,
  rir: row.rir,
  rpe: row.rpe,
  isCompleted: row.is_completed,
  notes: row.notes,
});

const mapSessionExercise = (
  row: SessionExerciseRow,
  sets: SportSessionSet[],
): SportSessionExercise => ({
  id: row.id,
  sessionId: row.session_id,
  exerciseId: row.exercise_id,
  exerciseNameSnapshot: row.exercise_name_snapshot,
  measurementTypeSnapshot: row.measurement_type_snapshot,
  position: row.position,
  notes: row.notes,
  discomfortNotes: row.discomfort_notes,
  sets,
});

const mapSession = (row: SessionRow, exercises: SportSessionExercise[]): SportSession => ({
  id: row.id,
  userId: row.user_id,
  programId: row.program_id,
  programNameSnapshot: row.program_name_snapshot,
  activityType: row.activity_type,
  status: row.status,
  sessionDate: row.session_date,
  startedAt: row.started_at,
  endedAt: row.ended_at,
  durationSeconds: row.duration_seconds,
  distanceMeters: row.distance_meters,
  elevationGainMeters: row.elevation_gain_meters,
  stepsCount: row.steps_count,
  difficulty: row.difficulty,
  averageHeartRateBpm: row.average_heart_rate_bpm,
  feeling: row.feeling,
  fatigueLevel: row.fatigue_level,
  notes: row.notes,
  exercises,
  createdAt: row.created_at,
  updatedAt: row.updated_at,
});

const makeSet = (
  sessionExerciseId: string,
  setNumber: number,
  values: Partial<SportSessionSet> = {},
): SportSessionSet => ({
  id: createId(),
  sessionExerciseId,
  setNumber,
  setType: values.setType ?? 'work',
  weightKg: values.weightKg ?? null,
  repetitions: values.repetitions ?? null,
  durationSeconds: values.durationSeconds ?? null,
  distanceMeters: values.distanceMeters ?? null,
  assistanceKg: values.assistanceKg ?? null,
  rir: values.rir ?? null,
  rpe: values.rpe ?? null,
  isCompleted: false,
  notes: values.notes ?? null,
});

@Injectable({ providedIn: 'root' })
export class SportSessionDataService {
  private readonly auth = inject(AuthService);
  private readonly client = inject(SUPABASE_CLIENT);
  private readonly destroyRef = inject(DestroyRef);
  private syncTimer: ReturnType<typeof setTimeout> | null = null;
  private syncQueue: Promise<void> = Promise.resolve();
  private pendingSession: SportSession | null = null;
  private historyRequestId = 0;
  private progressRequestId = 0;
  private calendarRequestId = 0;

  readonly session = signal<SportSession | null>(null);
  readonly latestCompletedSession = signal<SportSession | null>(null);
  readonly loading = signal(false);
  readonly syncState = signal<SessionSyncState>('idle');
  readonly error = signal<string | null>(null);
  readonly historyLoading = signal(false);
  readonly historyError = signal<string | null>(null);
  readonly calendarError = signal<string | null>(null);

  constructor() {
    if (typeof window !== 'undefined') {
      const onOnline = () => void this.retrySync();
      window.addEventListener('online', onOnline);
      this.destroyRef.onDestroy(() => window.removeEventListener('online', onOnline));
    }
  }

  async loadSession(sessionId: string): Promise<boolean> {
    this.loading.set(true);
    this.error.set(null);

    try {
      const userId = this.requireUserId();
      const local = this.readLocalDraft(userId);
      if (local?.id === sessionId) {
        this.session.set(local);
        this.syncState.set('local');
        if (this.isOnline()) {
          void this.retrySync();
        }
        return true;
      }

      const session = await this.fetchSession(sessionId, userId);
      this.session.set(session);
      this.syncState.set('synced');
      return true;
    } catch (error) {
      this.error.set(
        error instanceof Error
          ? `Impossible de charger cette séance : ${error.message}`
          : 'Impossible de charger cette séance. Réessayez.',
      );
      return false;
    } finally {
      this.loading.set(false);
    }
  }

  async loadActiveSession(): Promise<SportSession | null> {
    this.error.set(null);
    const userId = this.auth.user()?.id;
    if (!userId) {
      this.error.set('Connectez-vous pour reprendre une séance.');
      return null;
    }

    const local = this.readLocalDraft(userId);
    if (local) {
      this.session.set(local);
      this.syncState.set('local');
      if (this.isOnline()) {
        void this.retrySync();
      }
      return local;
    }

    try {
      const client = await this.client;
      const { data, error } = await client
        .from('sport_sessions')
        .select('id')
        .eq('user_id', userId)
        .in('status', ['draft', 'in_progress'])
        .order('updated_at', { ascending: false })
        .limit(1)
        .maybeSingle();
      if (error) {
        throw new Error(error.message);
      }
      if (!data) {
        this.session.set(null);
        this.syncState.set('idle');
        return null;
      }

      const session = await this.fetchSession(data.id, userId);
      this.session.set(session);
      this.syncState.set('synced');
      this.writeLocalDraft(session);
      return session;
    } catch (error) {
      this.error.set(
        error instanceof Error
          ? `Impossible de rechercher une séance en cours : ${error.message}`
          : 'Impossible de rechercher une séance en cours.',
      );
      return null;
    }
  }

  async loadLatestCompletedSession(): Promise<SportSession | null> {
    this.error.set(null);
    try {
      const userId = this.requireUserId();
      const client = await this.client;
      const { data, error } = await client
        .from('sport_sessions')
        .select('id')
        .eq('user_id', userId)
        .eq('status', 'completed')
        .order('session_date', { ascending: false })
        .order('updated_at', { ascending: false })
        .limit(1)
        .maybeSingle();
      if (error) {
        throw new Error(error.message);
      }
      if (!data) {
        this.latestCompletedSession.set(null);
        return null;
      }

      const session = await this.fetchSession(data.id, userId);
      this.latestCompletedSession.set(session);
      return session;
    } catch (error) {
      this.error.set(
        error instanceof Error
          ? `Impossible de charger la dernière séance : ${error.message}`
          : 'Impossible de charger la dernière séance.',
      );
      return null;
    }
  }

  async loadHistory(filters: SportHistoryFilters): Promise<SportHistoryPage | null> {
    const requestId = ++this.historyRequestId;
    this.historyLoading.set(true);
    this.historyError.set(null);
    try {
      const userId = this.requireUserId();
      const client = await this.client;
      let query = client
        .from('sport_sessions')
        .select(
          'id, activity_type, session_date, duration_seconds, program_id, program_name_snapshot, feeling',
          { count: 'exact' },
        )
        .eq('user_id', userId)
        .eq('status', 'completed');
      if (filters.fromDate) {
        query = query.gte('session_date', filters.fromDate);
      }
      if (filters.toDate) {
        query = query.lte('session_date', filters.toDate);
      }
      if (filters.activityType !== 'all') {
        query = query.eq('activity_type', filters.activityType);
      }
      if (filters.programId !== 'all') {
        query = query.eq('program_id', filters.programId);
      }

      const { data, error, count } = await query
        .order('session_date', { ascending: false })
        .order('updated_at', { ascending: false })
        .range(filters.offset, filters.offset + HISTORY_PAGE_SIZE - 1);
      if (requestId !== this.historyRequestId) {
        return null;
      }
      if (error) {
        throw new Error(error.message);
      }

      const sessionIds = data.map((session) => session.id);
      let exerciseRows: Array<{ id: string; session_id: string }> = [];
      let completedExerciseIds = new Set<string>();
      if (sessionIds.length > 0) {
        const { data: rows, error: exerciseError } = await client
          .from('sport_session_exercises')
          .select('id, session_id')
          .eq('user_id', userId)
          .in('session_id', sessionIds);
        if (exerciseError) {
          throw new Error(exerciseError.message);
        }
        exerciseRows = rows;
        if (requestId !== this.historyRequestId) {
          return null;
        }
        if (rows.length > 0) {
          const { data: completedRows, error: setError } = await client
            .from('sport_session_sets')
            .select('session_exercise_id')
            .eq('user_id', userId)
            .eq('is_completed', true)
            .eq('set_type', 'work')
            .in(
              'session_exercise_id',
              rows.map((row) => row.id),
            );
          if (setError) {
            throw new Error(setError.message);
          }
          completedExerciseIds = new Set(completedRows.map((row) => row.session_exercise_id));
        }
      }
      if (requestId !== this.historyRequestId) {
        return null;
      }

      const counts = new Map<string, number>();
      for (const row of exerciseRows) {
        if (completedExerciseIds.has(row.id)) {
          counts.set(row.session_id, (counts.get(row.session_id) ?? 0) + 1);
        }
      }
      return {
        items: data.map((session) => ({
          id: session.id,
          activityType: session.activity_type,
          sessionDate: session.session_date,
          durationSeconds: session.duration_seconds,
          programId: session.program_id,
          programNameSnapshot: session.program_name_snapshot,
          feeling: session.feeling,
          exerciseCount: counts.get(session.id) ?? 0,
        })),
        total: count ?? 0,
      };
    } catch (error) {
      if (requestId === this.historyRequestId) {
        this.historyError.set(
          error instanceof Error
            ? `Impossible de charger l’historique sportif : ${error.message}`
            : 'Impossible de charger l’historique sportif. Réessayez.',
        );
      }
      return null;
    } finally {
      if (requestId === this.historyRequestId) {
        this.historyLoading.set(false);
      }
    }
  }

  async loadSessionsForExport(
    filters: Omit<SportHistoryFilters, 'offset'>,
  ): Promise<SportSession[] | null> {
    this.historyError.set(null);
    try {
      const userId = this.requireUserId();
      const client = await this.client;
      const sessionRows: SessionRow[] = [];

      for (let offset = 0; ; offset += QUERY_BATCH_SIZE) {
        let query = client
          .from('sport_sessions')
          .select('*')
          .eq('user_id', userId)
          .eq('status', 'completed');
        if (filters.fromDate) {
          query = query.gte('session_date', filters.fromDate);
        }
        if (filters.toDate) {
          query = query.lte('session_date', filters.toDate);
        }
        if (filters.activityType !== 'all') {
          query = query.eq('activity_type', filters.activityType);
        }
        if (filters.programId !== 'all') {
          query = query.eq('program_id', filters.programId);
        }

        const { data, error } = await query
          .order('session_date', { ascending: false })
          .order('updated_at', { ascending: false })
          .range(offset, offset + QUERY_BATCH_SIZE - 1);
        if (error) {
          throw new Error(error.message);
        }
        sessionRows.push(...data);
        if (data.length < QUERY_BATCH_SIZE) {
          break;
        }
      }

      const exerciseRows: SessionExerciseRow[] = [];
      const setRows: SessionSetRow[] = [];
      for (let index = 0; index < sessionRows.length; index += QUERY_BATCH_SIZE) {
        const sessionIds = sessionRows
          .slice(index, index + QUERY_BATCH_SIZE)
          .map((session) => session.id);
        for (let offset = 0; ; offset += QUERY_BATCH_SIZE) {
          const { data, error } = await client
            .from('sport_session_exercises')
            .select('*')
            .eq('user_id', userId)
            .in('session_id', sessionIds)
            .order('position', { ascending: true })
            .range(offset, offset + QUERY_BATCH_SIZE - 1);
          if (error) {
            throw new Error(error.message);
          }
          exerciseRows.push(...data);
          if (data.length < QUERY_BATCH_SIZE) {
            break;
          }
        }

        const exerciseIds = exerciseRows
          .filter((exercise) => sessionIds.includes(exercise.session_id))
          .map((exercise) => exercise.id);
        for (
          let exerciseIndex = 0;
          exerciseIndex < exerciseIds.length;
          exerciseIndex += QUERY_BATCH_SIZE
        ) {
          const batchIds = exerciseIds.slice(exerciseIndex, exerciseIndex + QUERY_BATCH_SIZE);
          for (let offset = 0; ; offset += QUERY_BATCH_SIZE) {
            const { data, error } = await client
              .from('sport_session_sets')
              .select('*')
              .eq('user_id', userId)
              .in('session_exercise_id', batchIds)
              .order('set_number', { ascending: true })
              .range(offset, offset + QUERY_BATCH_SIZE - 1);
            if (error) {
              throw new Error(error.message);
            }
            setRows.push(...data);
            if (data.length < QUERY_BATCH_SIZE) {
              break;
            }
          }
        }
      }

      const setsByExercise = new Map<string, SportSessionSet[]>();
      for (const row of setRows) {
        const sets = setsByExercise.get(row.session_exercise_id) ?? [];
        sets.push(mapSet(row));
        setsByExercise.set(row.session_exercise_id, sets);
      }
      const exercisesBySession = new Map<string, SportSessionExercise[]>();
      for (const row of exerciseRows) {
        const exercises = exercisesBySession.get(row.session_id) ?? [];
        exercises.push(mapSessionExercise(row, setsByExercise.get(row.id) ?? []));
        exercisesBySession.set(row.session_id, exercises);
      }

      return sessionRows.map((row) => mapSession(row, exercisesBySession.get(row.id) ?? []));
    } catch (error) {
      this.historyError.set(
        error instanceof Error
          ? `Impossible de préparer l’export sportif : ${error.message}`
          : 'Impossible de préparer l’export sportif. Réessayez.',
      );
      return null;
    }
  }

  async loadSessionDates(fromDate: string, toDate: string): Promise<string[] | null> {
    const requestId = ++this.calendarRequestId;
    this.calendarError.set(null);
    try {
      const userId = this.requireUserId();
      const client = await this.client;
      const { data, error } = await client
        .from('sport_sessions')
        .select('session_date')
        .eq('user_id', userId)
        .eq('status', 'completed')
        .gte('session_date', fromDate)
        .lte('session_date', toDate);
      if (error) {
        throw new Error(error.message);
      }
      if (requestId !== this.calendarRequestId) {
        return null;
      }
      return [...new Set(data.map((session) => session.session_date))];
    } catch (error) {
      if (requestId === this.calendarRequestId) {
        this.calendarError.set(
          error instanceof Error
            ? `Impossible de charger le calendrier sportif : ${error.message}`
            : 'Impossible de charger le calendrier sportif. Réessayez.',
        );
      }
      return null;
    }
  }

  async loadExerciseProgress(
    exerciseId: string,
    fromDate: string | null,
  ): Promise<SportExerciseProgressPoint[] | null> {
    const requestId = ++this.progressRequestId;
    this.historyLoading.set(true);
    this.historyError.set(null);
    try {
      const userId = this.requireUserId();
      const client = await this.client;
      const exerciseRows: Array<{
        id: string;
        session_id: string;
        exercise_name_snapshot: string;
        measurement_type_snapshot: SportSessionExercise['measurementTypeSnapshot'];
      }> = [];
      for (let offset = 0; ; offset += QUERY_BATCH_SIZE) {
        const { data, error } = await client
          .from('sport_session_exercises')
          .select('id, session_id, exercise_name_snapshot, measurement_type_snapshot')
          .eq('user_id', userId)
          .eq('exercise_id', exerciseId)
          .order('created_at', { ascending: true })
          .range(offset, offset + QUERY_BATCH_SIZE - 1);
        if (error) {
          throw new Error(error.message);
        }
        exerciseRows.push(...data);
        if (data.length < QUERY_BATCH_SIZE) {
          break;
        }
      }
      if (requestId !== this.progressRequestId) {
        return null;
      }

      const pointsBySession = new Map<string, SportExerciseProgressPoint>();
      for (let offset = 0; offset < exerciseRows.length; offset += QUERY_BATCH_SIZE) {
        const exercises = exerciseRows.slice(offset, offset + QUERY_BATCH_SIZE);
        const sessionIds = [...new Set(exercises.map((exercise) => exercise.session_id))];
        const exerciseIds = exercises.map((exercise) => exercise.id);
        let sessionsQuery = client
          .from('sport_sessions')
          .select('id, session_date')
          .eq('user_id', userId)
          .eq('status', 'completed')
          .in('id', sessionIds);
        if (fromDate) {
          sessionsQuery = sessionsQuery.gte('session_date', fromDate);
        }
        const [sessionsResult, setsResult] = await Promise.all([
          sessionsQuery.lte('session_date', localDate(new Date())),
          client
            .from('sport_session_sets')
            .select(
              'session_exercise_id, set_type, weight_kg, repetitions, duration_seconds, distance_meters, assistance_kg, is_completed',
            )
            .eq('user_id', userId)
            .eq('is_completed', true)
            .eq('set_type', 'work')
            .in('session_exercise_id', exerciseIds),
        ]);
        if (sessionsResult.error) {
          throw new Error(sessionsResult.error.message);
        }
        if (setsResult.error) {
          throw new Error(setsResult.error.message);
        }
        if (requestId !== this.progressRequestId) {
          return null;
        }

        const sessionById = new Map(
          sessionsResult.data
            .filter((session) => !fromDate || session.session_date >= fromDate)
            .map((session) => [session.id, session]),
        );
        const setsByExercise = new Map<string, typeof setsResult.data>();
        for (const set of setsResult.data) {
          const sets = setsByExercise.get(set.session_exercise_id) ?? [];
          sets.push(set);
          setsByExercise.set(set.session_exercise_id, sets);
        }

        for (const exercise of exercises) {
          const session = sessionById.get(exercise.session_id);
          if (!session) {
            continue;
          }
          const workSets = (setsByExercise.get(exercise.id) ?? [])
            .filter((set) => set.is_completed && set.set_type === 'work')
            .map((set) => ({
              setType: set.set_type,
              weightKg: set.weight_kg,
              repetitions: set.repetitions,
              durationSeconds: set.duration_seconds,
              distanceMeters: set.distance_meters,
              assistanceKg: set.assistance_kg,
            }));
          if (workSets.length === 0) {
            continue;
          }

          const point = pointsBySession.get(session.id) ?? {
            sessionId: session.id,
            sessionDate: session.session_date,
            exerciseName: exercise.exercise_name_snapshot,
            measurementType: exercise.measurement_type_snapshot,
            workSets: [],
            totalRepetitions: 0,
            totalDurationSeconds: 0,
            totalDistanceMeters: 0,
            totalVolumeKg: 0,
            bestWeightKg: null,
            bestWeightRepetitions: null,
          };
          point.workSets.push(...workSets);
          for (const set of workSets) {
            point.totalRepetitions += set.repetitions ?? 0;
            point.totalDurationSeconds += set.durationSeconds ?? 0;
            point.totalDistanceMeters += set.distanceMeters ?? 0;
            if (
              exercise.measurement_type_snapshot === 'weight_reps' &&
              set.weightKg !== null &&
              set.repetitions !== null
            ) {
              point.totalVolumeKg += set.weightKg * set.repetitions;
              if (point.bestWeightKg === null || set.weightKg > point.bestWeightKg) {
                point.bestWeightKg = set.weightKg;
                point.bestWeightRepetitions = set.repetitions;
              }
            }
          }
          pointsBySession.set(session.id, point);
        }
      }

      return [...pointsBySession.values()].sort((left, right) =>
        left.sessionDate.localeCompare(right.sessionDate),
      );
    } catch (error) {
      if (requestId === this.progressRequestId) {
        this.historyError.set(
          error instanceof Error
            ? `Impossible de charger la progression : ${error.message}`
            : 'Impossible de charger la progression. Réessayez.',
        );
      }
      return null;
    } finally {
      if (requestId === this.progressRequestId) {
        this.historyLoading.set(false);
      }
    }
  }

  async duplicateSession(sessionId: string): Promise<SportSession | null> {
    this.error.set(null);
    try {
      const userId = this.requireUserId();
      const client = await this.client;
      const { data: active, error: activeError } = await client
        .from('sport_sessions')
        .select('id')
        .eq('user_id', userId)
        .in('status', ['draft', 'in_progress'])
        .limit(1)
        .maybeSingle();
      if (activeError) {
        throw new Error(activeError.message);
      }
      const local = this.readLocalDraft(userId);
      if (active || local) {
        throw new Error(
          'Synchronisez ou terminez les modifications locales avant de dupliquer une séance.',
        );
      }

      const original = await this.fetchSession(sessionId, userId);
      if (original.status !== 'completed') {
        throw new Error('Seules les séances terminées peuvent être dupliquées.');
      }
      const now = new Date();
      const duplicateId = createId();
      const duplicate: SportSession = {
        ...original,
        id: duplicateId,
        status: 'in_progress',
        sessionDate: localDate(now),
        startedAt: now.toISOString(),
        endedAt: null,
        durationSeconds: null,
        feeling: null,
        fatigueLevel: null,
        notes: null,
        exercises: original.exercises.map((exercise, position) => {
          const sessionExerciseId = createId();
          return {
            ...exercise,
            id: sessionExerciseId,
            sessionId: duplicateId,
            position,
            discomfortNotes: null,
            sets: exercise.sets.map((set, index) => ({
              ...set,
              id: createId(),
              sessionExerciseId,
              setNumber: index + 1,
              isCompleted: false,
            })),
          };
        }),
        createdAt: now.toISOString(),
        updatedAt: now.toISOString(),
      };
      this.session.set(duplicate);
      this.saveDraft(duplicate);
      await this.retrySync();
      return duplicate;
    } catch (error) {
      this.error.set(
        error instanceof Error
          ? `Impossible de dupliquer la séance : ${error.message}`
          : 'Impossible de dupliquer la séance. Réessayez.',
      );
      return null;
    }
  }

  async deleteSession(sessionId: string): Promise<boolean> {
    this.error.set(null);
    try {
      const userId = this.requireUserId();
      const local = this.readLocalDraft(userId);
      if (local?.id === sessionId) {
        throw new Error('Synchronisez les corrections locales avant de supprimer cette séance.');
      }
      const client = await this.client;
      const { data, error } = await client
        .from('sport_sessions')
        .delete()
        .eq('id', sessionId)
        .eq('user_id', userId)
        .eq('status', 'completed')
        .select('id')
        .maybeSingle();
      if (error) {
        throw new Error(error.message);
      }
      if (!data) {
        throw new Error('La séance est introuvable ou ne peut plus être supprimée.');
      }
      if (this.session()?.id === sessionId) {
        this.session.set(null);
      }
      return true;
    } catch (error) {
      this.error.set(
        error instanceof Error
          ? `Impossible de supprimer la séance : ${error.message}`
          : 'Impossible de supprimer la séance. Réessayez.',
      );
      return false;
    }
  }

  async startSession(
    activityType: SportActivityType,
    program: SportProgram | null,
    catalog: SportExercise[],
    previousSession: SportSession | null = null,
    sessionDate = localDate(new Date()),
  ): Promise<SportSession | null> {
    this.error.set(null);
    try {
      const userId = this.requireUserId();
      const now = new Date();
      const parsedSessionDate = new Date(`${sessionDate}T12:00:00`);
      if (
        !/^\d{4}-\d{2}-\d{2}$/.test(sessionDate) ||
        Number.isNaN(parsedSessionDate.getTime()) ||
        localDate(parsedSessionDate) !== sessionDate ||
        sessionDate > localDate(now)
      ) {
        throw new Error('Choisissez une date de séance valide, qui n’est pas dans le futur.');
      }
      const sessionId = createId();
      let exercises: SportSessionExercise[] = [];

      if (previousSession) {
        exercises = previousSession.exercises.map((previous, position) => {
          const sessionExerciseId = createId();
          return {
            id: sessionExerciseId,
            sessionId,
            exerciseId: previous.exerciseId,
            exerciseNameSnapshot: previous.exerciseNameSnapshot,
            measurementTypeSnapshot: previous.measurementTypeSnapshot,
            position,
            notes: previous.notes,
            discomfortNotes: null,
            sets: previous.sets
              .filter((set) => set.isCompleted)
              .map((set, index) =>
                makeSet(sessionExerciseId, index + 1, {
                  ...set,
                  isCompleted: false,
                }),
              ),
          };
        });
      } else if (program) {
        const exerciseById = new Map(catalog.map((exercise) => [exercise.id, exercise]));
        const exerciseIds = program.exercises.map((item) => item.exerciseId);
        const previousPerformance = await this.loadPreviousPerformance(exerciseIds, sessionDate);

        exercises = program.exercises.map((item, position) => {
          const exercise = exerciseById.get(item.exerciseId);
          if (!exercise) {
            throw new Error(`L’exercice « ${item.exerciseId} » n’est plus disponible.`);
          }

          const sessionExerciseId = createId();
          const lastSets = previousPerformance.get(item.exerciseId) ?? [];
          const setCount = item.targetSets ?? (lastSets.length || 1);
          const sets = Array.from({ length: setCount }, (_, index) => {
            const lastSet = lastSets[index] ?? lastSets[lastSets.length - 1];
            return makeSet(sessionExerciseId, index + 1, {
              weightKg: lastSet?.weight_kg ?? item.targetWeightKg,
              repetitions: lastSet?.repetitions ?? item.targetReps,
              durationSeconds: lastSet?.duration_seconds ?? item.targetDurationSeconds,
              distanceMeters: lastSet?.distance_meters ?? null,
              assistanceKg: lastSet?.assistance_kg ?? null,
              rir: lastSet?.rir ?? null,
              rpe: lastSet?.rpe ?? null,
            });
          });

          return {
            id: sessionExerciseId,
            sessionId,
            exerciseId: exercise.id,
            exerciseNameSnapshot: exercise.name,
            measurementTypeSnapshot: exercise.measurementType,
            position,
            notes: item.notes,
            discomfortNotes: null,
            sets,
          };
        });
      }

      const session: SportSession = {
        id: sessionId,
        userId,
        programId: program?.id ?? previousSession?.programId ?? null,
        programNameSnapshot: program?.name ?? previousSession?.programNameSnapshot ?? null,
        activityType,
        status: 'in_progress',
        sessionDate,
        startedAt: now.toISOString(),
        endedAt: null,
        durationSeconds: previousSession?.durationSeconds ?? null,
        distanceMeters: previousSession?.distanceMeters ?? null,
        elevationGainMeters: previousSession?.elevationGainMeters ?? null,
        stepsCount: previousSession?.stepsCount ?? null,
        difficulty: previousSession?.difficulty ?? null,
        averageHeartRateBpm: previousSession?.averageHeartRateBpm ?? null,
        feeling: previousSession?.feeling ?? null,
        fatigueLevel: previousSession?.fatigueLevel ?? null,
        notes: previousSession?.notes ?? null,
        exercises,
        createdAt: now.toISOString(),
        updatedAt: now.toISOString(),
      };

      this.session.set(session);
      this.saveDraft(session);
      void this.retrySync();
      return session;
    } catch (error) {
      this.error.set(
        error instanceof Error
          ? `Impossible de démarrer la séance : ${error.message}`
          : 'Impossible de démarrer la séance. Réessayez.',
      );
      return null;
    }
  }

  createExerciseDraft(
    exercise: SportExercise,
    sessionId: string,
    position: number,
  ): SportSessionExercise {
    const id = createId();
    return {
      id,
      sessionId,
      exerciseId: exercise.id,
      exerciseNameSnapshot: exercise.name,
      measurementTypeSnapshot: exercise.measurementType,
      position,
      notes: null,
      discomfortNotes: null,
      sets: [],
    };
  }

  createSetDraft(
    sessionExerciseId: string,
    setNumber: number,
    values: Partial<SportSessionSet> = {},
  ): SportSessionSet {
    return makeSet(sessionExerciseId, setNumber, values);
  }

  saveDraft(session: SportSession): void {
    this.session.set(session);
    this.error.set(null);
    this.pendingSession = session;
    const localSaved = this.writeLocalDraft(session);

    if (!this.isOnline()) {
      this.syncState.set('offline');
      return;
    }

    this.syncState.set(localSaved ? 'pending' : 'local');
    if (this.syncTimer) {
      clearTimeout(this.syncTimer);
    }
    this.syncTimer = setTimeout(() => {
      this.syncTimer = null;
      void this.retrySync();
    }, 650);
  }

  async retrySync(): Promise<boolean> {
    if (this.syncTimer) {
      clearTimeout(this.syncTimer);
      this.syncTimer = null;
    }
    if (!this.isOnline()) {
      this.syncState.set('offline');
      return false;
    }

    const session = this.pendingSession ?? this.session();
    if (!session) {
      return false;
    }
    this.pendingSession = session;
    this.syncState.set('saving');

    let result = true;
    this.syncQueue = this.syncQueue.then(async () => {
      while (this.pendingSession) {
        const nextSession = this.pendingSession;
        this.pendingSession = null;
        try {
          const userId = this.requireUserId();
          if (nextSession.userId !== userId) {
            throw new Error('La session utilisateur a changé. Reconnectez-vous pour synchroniser.');
          }
          const client = await this.client;
          const { error } = await client.rpc('save_sport_session', {
            p_session_id: nextSession.id,
            p_session: this.toPayload(nextSession),
          });
          if (error) {
            throw new Error(error.message);
          }

          if (nextSession.status === 'completed' || nextSession.status === 'cancelled') {
            this.clearLocalDraft(userId, nextSession.id);
          } else {
            this.writeLocalDraft(nextSession);
          }
          this.syncState.set('synced');
        } catch (error) {
          result = false;
          this.pendingSession = nextSession;
          this.syncState.set('error');
          this.error.set(
            error instanceof Error
              ? `La séance est enregistrée localement, mais sa synchronisation a échoué : ${error.message}`
              : 'La séance est enregistrée localement, mais sa synchronisation a échoué.',
          );
          break;
        }
      }
    });
    await this.syncQueue;
    return result;
  }

  getCompletedSetCount(session: SportSession): number {
    return session.exercises.reduce(
      (count, exercise) =>
        count + exercise.sets.filter((set) => set.isCompleted && set.setType === 'work').length,
      0,
    );
  }

  private async loadPreviousPerformance(
    exerciseIds: string[],
    beforeDate: string,
  ): Promise<Map<string, PreviousPerformance[]>> {
    if (exerciseIds.length === 0 || !this.isOnline()) {
      return new Map();
    }
    const client = await this.client;
    const { data, error } = await client.rpc('get_sport_previous_performance', {
      p_exercise_ids: [...new Set(exerciseIds)],
      p_before_date: beforeDate,
    });
    if (error) {
      throw new Error(error.message);
    }

    const grouped = new Map<string, PreviousPerformance[]>();
    for (const performance of data) {
      const sets = grouped.get(performance.exercise_id) ?? [];
      sets.push(performance);
      grouped.set(performance.exercise_id, sets);
    }
    return grouped;
  }

  private async fetchSession(sessionId: string, userId: string): Promise<SportSession> {
    const client = await this.client;
    const { data: sessionRow, error: sessionError } = await client
      .from('sport_sessions')
      .select('*')
      .eq('id', sessionId)
      .eq('user_id', userId)
      .single();
    if (sessionError) {
      throw new Error(sessionError.message);
    }

    const { data: exerciseRows, error: exerciseError } = await client
      .from('sport_session_exercises')
      .select('*')
      .eq('session_id', sessionId)
      .eq('user_id', userId)
      .order('position', { ascending: true });
    if (exerciseError) {
      throw new Error(exerciseError.message);
    }

    const exerciseIds = exerciseRows.map((exercise) => exercise.id);
    let setRows: SessionSetRow[] = [];
    if (exerciseIds.length > 0) {
      const { data, error } = await client
        .from('sport_session_sets')
        .select('*')
        .eq('user_id', userId)
        .in('session_exercise_id', exerciseIds)
        .order('set_number', { ascending: true });
      if (error) {
        throw new Error(error.message);
      }
      setRows = data;
    }

    const setsByExercise = new Map<string, SportSessionSet[]>();
    for (const row of setRows) {
      const sets = setsByExercise.get(row.session_exercise_id) ?? [];
      sets.push(mapSet(row));
      setsByExercise.set(row.session_exercise_id, sets);
    }

    return mapSession(
      sessionRow,
      exerciseRows.map((row) => mapSessionExercise(row, setsByExercise.get(row.id) ?? [])),
    );
  }

  private toPayload(
    session: SportSession,
  ): Database['public']['Functions']['save_sport_session']['Args']['p_session'] {
    return {
      user_id: session.userId,
      program_id: session.programId,
      program_name_snapshot: session.programNameSnapshot,
      activity_type: session.activityType,
      status: session.status,
      session_date: session.sessionDate,
      started_at: session.startedAt,
      ended_at: session.endedAt,
      duration_seconds: session.durationSeconds,
      distance_meters: session.distanceMeters,
      elevation_gain_meters: session.elevationGainMeters,
      steps_count: session.stepsCount,
      difficulty: session.difficulty,
      average_heart_rate_bpm: session.averageHeartRateBpm,
      feeling: session.feeling,
      fatigue_level: session.fatigueLevel,
      notes: session.notes,
      exercises: session.exercises.map((exercise) => ({
        id: exercise.id,
        exercise_id: exercise.exerciseId,
        exercise_name_snapshot: exercise.exerciseNameSnapshot,
        measurement_type_snapshot: exercise.measurementTypeSnapshot,
        position: exercise.position,
        notes: exercise.notes,
        discomfort_notes: exercise.discomfortNotes,
        sets: exercise.sets.map((set) => ({
          id: set.id,
          set_number: set.setNumber,
          set_type: set.setType,
          weight_kg: set.weightKg,
          repetitions: set.repetitions,
          duration_seconds: set.durationSeconds,
          distance_meters: set.distanceMeters,
          assistance_kg: set.assistanceKg,
          rir: set.rir,
          rpe: set.rpe,
          is_completed: set.isCompleted,
          notes: set.notes,
        })),
      })),
    };
  }

  private requireUserId(): string {
    const userId = this.auth.user()?.id;
    if (!userId) {
      throw new Error('Connectez-vous pour enregistrer une séance.');
    }
    return userId;
  }

  private readLocalDraft(userId: string): SportSession | null {
    try {
      const raw = localStorage.getItem(localDraftKey(userId));
      if (!raw) {
        return null;
      }
      const draft: unknown = JSON.parse(raw);
      if (!isSessionDraft(draft) || draft.userId !== userId) {
        this.error.set(
          'Le brouillon local est incomplet ou illisible. Il a été conservé sur cet appareil.',
        );
        return null;
      }
      return draft;
    } catch (error) {
      this.error.set(
        error instanceof Error
          ? `Impossible de récupérer le brouillon local : ${error.message}`
          : 'Impossible de récupérer le brouillon local.',
      );
      return null;
    }
  }

  private writeLocalDraft(session: SportSession): boolean {
    try {
      localStorage.setItem(localDraftKey(session.userId), JSON.stringify(session));
      return true;
    } catch (error) {
      this.error.set(
        error instanceof Error
          ? `Impossible de sauvegarder le brouillon sur cet appareil : ${error.message}`
          : 'Impossible de sauvegarder le brouillon sur cet appareil.',
      );
      return false;
    }
  }

  private clearLocalDraft(userId: string, sessionId: string): void {
    try {
      const local = this.readLocalDraft(userId);
      if (local?.id === sessionId) {
        localStorage.removeItem(localDraftKey(userId));
      }
    } catch (error) {
      this.error.set(
        error instanceof Error
          ? `La séance est synchronisée, mais le brouillon local n’a pas pu être supprimé : ${error.message}`
          : 'La séance est synchronisée, mais le brouillon local n’a pas pu être supprimé.',
      );
    }
  }

  private isOnline(): boolean {
    return typeof navigator === 'undefined' || navigator.onLine;
  }
}
