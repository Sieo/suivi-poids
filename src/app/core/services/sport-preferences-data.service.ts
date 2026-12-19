import { inject, Injectable, signal } from '@angular/core';
import { AuthService } from './auth.service';
import {
  DEFAULT_SPORT_PREFERENCES,
  SPORT_DASHBOARD_ITEMS,
  type SportDashboardItemKey,
  type SportPreferences,
} from '../models/sport-preferences.model';
import { SUPABASE_CLIENT } from '../supabase/supabase-client';
import type { Database } from '../supabase/database.types';

type PreferenceRow = Database['public']['Tables']['sport_user_preferences']['Row'];

const isDashboardItem = (value: string): value is SportDashboardItemKey =>
  SPORT_DASHBOARD_ITEMS.some((item) => item.key === value);

const normalizePreferences = (
  goal: number,
  order: string[],
  hiddenItems: string[],
): SportPreferences => {
  const knownOrder = order.filter(
    (item, index): item is SportDashboardItemKey =>
      isDashboardItem(item) && order.indexOf(item) === index,
  );
  const missingItems = DEFAULT_SPORT_PREFERENCES.dashboardOrder.filter(
    (item) => !knownOrder.includes(item),
  );
  return {
    weeklySessionGoal: Number.isInteger(goal) && goal >= 0 && goal <= 14 ? goal : 0,
    dashboardOrder: [...knownOrder, ...missingItems],
    hiddenDashboardItems: hiddenItems.filter(
      (item, index): item is SportDashboardItemKey =>
        isDashboardItem(item) && hiddenItems.indexOf(item) === index,
    ),
  };
};

@Injectable({ providedIn: 'root' })
export class SportPreferencesDataService {
  private readonly auth = inject(AuthService);
  private readonly client = inject(SUPABASE_CLIENT);

  readonly preferences = signal<SportPreferences>(DEFAULT_SPORT_PREFERENCES);
  readonly loading = signal(false);
  readonly saving = signal(false);
  readonly error = signal<string | null>(null);

  async loadPreferences(): Promise<boolean> {
    this.loading.set(true);
    this.error.set(null);
    this.preferences.set(DEFAULT_SPORT_PREFERENCES);

    try {
      await this.auth.ready;
      const userId = this.auth.user()?.id;
      if (!userId) {
        throw new Error('Connectez-vous pour charger vos préférences sportives.');
      }

      const client = await this.client;
      const { data, error } = await client
        .from('sport_user_preferences')
        .select('*')
        .eq('user_id', userId)
        .maybeSingle();
      if (error) {
        throw new Error(error.message);
      }
      if (this.auth.user()?.id !== userId) {
        throw new Error('La session a changé pendant le chargement des préférences.');
      }

      this.preferences.set(
        data
          ? normalizePreferences(
              data.weekly_session_goal,
              data.dashboard_order,
              data.hidden_dashboard_items,
            )
          : DEFAULT_SPORT_PREFERENCES,
      );
      return true;
    } catch (error) {
      this.error.set(
        error instanceof Error
          ? `Impossible de charger les préférences sportives : ${error.message}`
          : 'Impossible de charger les préférences sportives. Réessayez.',
      );
      return false;
    } finally {
      this.loading.set(false);
    }
  }

  async savePreferences(preferences: SportPreferences): Promise<boolean> {
    this.saving.set(true);
    this.error.set(null);

    try {
      const userId = this.auth.user()?.id;
      if (!userId) {
        throw new Error('Connectez-vous avant d’enregistrer vos préférences sportives.');
      }
      if (
        !Number.isInteger(preferences.weeklySessionGoal) ||
        preferences.weeklySessionGoal < 0 ||
        preferences.weeklySessionGoal > 14
      ) {
        throw new Error('L’objectif hebdomadaire doit être compris entre 0 et 14 séances.');
      }

      const normalized = normalizePreferences(
        preferences.weeklySessionGoal,
        preferences.dashboardOrder,
        preferences.hiddenDashboardItems,
      );
      const client = await this.client;
      const { error } = await client.from('sport_user_preferences').upsert(
        {
          user_id: userId,
          weekly_session_goal: normalized.weeklySessionGoal,
          dashboard_order: normalized.dashboardOrder,
          hidden_dashboard_items: normalized.hiddenDashboardItems,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'user_id' },
      );
      if (error) {
        throw new Error(error.message);
      }
      if (this.auth.user()?.id !== userId) {
        throw new Error('La session a changé pendant l’enregistrement des préférences.');
      }

      this.preferences.set(normalized);
      return true;
    } catch (error) {
      this.error.set(
        error instanceof Error
          ? `Impossible d’enregistrer les préférences sportives : ${error.message}`
          : 'Impossible d’enregistrer les préférences sportives. Réessayez.',
      );
      return false;
    } finally {
      this.saving.set(false);
    }
  }
}
