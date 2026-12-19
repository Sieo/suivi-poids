import { computed, inject, Injectable, signal } from '@angular/core';
import { SUPABASE_CLIENT } from '../supabase/supabase-client';
import type { Database } from '../supabase/database.types';

type SessionSummary = Pick<
  Database['public']['Tables']['sport_sessions']['Row'],
  'id' | 'activity_type' | 'session_date' | 'duration_seconds' | 'program_name_snapshot' | 'feeling'
>;

const toIsoDate = (date: Date): string =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;

const startOfWeek = (date: Date): string => {
  const monday = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7));
  return toIsoDate(monday);
};

@Injectable({ providedIn: 'root' })
export class SportDataService {
  private readonly client = inject(SUPABASE_CLIENT);

  readonly loading = signal(false);
  readonly error = signal<string | null>(null);
  readonly weekSessions = signal<SessionSummary[]>([]);
  readonly latestSession = signal<SessionSummary | null>(null);
  readonly weekDurationSeconds = computed(() =>
    this.weekSessions().reduce((total, session) => total + (session.duration_seconds ?? 0), 0),
  );

  async loadOverview(): Promise<boolean> {
    this.loading.set(true);
    this.error.set(null);
    this.weekSessions.set([]);
    this.latestSession.set(null);

    try {
      const client = await this.client;
      const today = new Date();
      const columns =
        'id, activity_type, session_date, duration_seconds, program_name_snapshot, feeling';
      const [weekResult, latestResult] = await Promise.all([
        client
          .from('sport_sessions')
          .select(columns)
          .eq('status', 'completed')
          .gte('session_date', startOfWeek(today))
          .lte('session_date', toIsoDate(today))
          .order('session_date', { ascending: false }),
        client
          .from('sport_sessions')
          .select(columns)
          .eq('status', 'completed')
          .lte('session_date', toIsoDate(today))
          .order('session_date', { ascending: false })
          .limit(1)
          .maybeSingle(),
      ]);

      if (weekResult.error) {
        throw new Error(weekResult.error.message);
      }
      if (latestResult.error) {
        throw new Error(latestResult.error.message);
      }

      this.weekSessions.set(weekResult.data);
      this.latestSession.set(latestResult.data);
      return true;
    } catch (error) {
      this.error.set(
        error instanceof Error
          ? `Impossible de charger le suivi sportif : ${error.message}`
          : 'Impossible de charger le suivi sportif. Réessayez lorsque la connexion sera rétablie.',
      );
      return false;
    } finally {
      this.loading.set(false);
    }
  }
}
