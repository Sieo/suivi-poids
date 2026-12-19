import { DatePipe } from '@angular/common';
import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import type { SportActivityType } from '../../core/models';
import {
  DEFAULT_SPORT_PREFERENCES,
  SPORT_DASHBOARD_ITEMS,
  type SportDashboardItemKey,
  type SportPreferences,
} from '../../core/models/sport-preferences.model';
import { SportDataService } from '../../core/services/sport-data.service';
import { SportPreferencesDataService } from '../../core/services/sport-preferences-data.service';
import { SportSessionDataService } from '../../core/services/sport-session-data.service';

const activityLabels: Record<SportActivityType, string> = {
  strength: 'Musculation',
  walking: 'Marche',
  hiking: 'Randonnée',
  cycling: 'Vélo',
  running: 'Course à pied',
  yoga: 'Yoga',
  climbing: 'Escalade',
  swimming: 'Natation',
  other: 'Autre activité',
};

@Component({
  imports: [DatePipe, RouterLink],
  selector: 'app-sport-home-page',
  styleUrl: './sport-home-page.component.scss',
  templateUrl: './sport-home-page.component.html',
})
export class SportHomePageComponent implements OnInit {
  protected readonly sport = inject(SportDataService);
  protected readonly sessions = inject(SportSessionDataService);
  protected readonly preferences = inject(SportPreferencesDataService);
  protected readonly dashboardItems = SPORT_DASHBOARD_ITEMS;
  protected readonly customizationOpen = signal(false);
  protected readonly preferenceNotice = signal<string | null>(null);
  protected readonly preferenceFormError = signal<string | null>(null);
  protected readonly preferenceDraft = signal<SportPreferences>(DEFAULT_SPORT_PREFERENCES);
  protected readonly visibleDashboardItems = computed(() => {
    const preferences = this.preferenceDraft();
    return preferences.dashboardOrder.filter(
      (key) => !preferences.hiddenDashboardItems.includes(key),
    );
  });
  protected readonly weekSessionCountLabel = computed(() => {
    const count = this.sport.weekSessions().length;
    const goal = this.preferenceDraft().weeklySessionGoal;
    return `${count} ${count === 1 ? 'séance' : 'séances'}${goal ? ` / ${goal}` : ''}`;
  });
  protected readonly weekDurationLabel = computed(() => {
    const minutes = Math.round(this.sport.weekDurationSeconds() / 60);
    const hours = Math.floor(minutes / 60);
    const remainingMinutes = minutes % 60;
    return hours ? `${hours} h ${remainingMinutes} min` : `${minutes} min`;
  });
  protected readonly activitySummaries = computed(() => {
    const summaries = new Map<
      SportActivityType,
      { activityType: SportActivityType; count: number; durationSeconds: number }
    >();
    for (const session of this.sport.weekSessions()) {
      const summary = summaries.get(session.activity_type) ?? {
        activityType: session.activity_type,
        count: 0,
        durationSeconds: 0,
      };
      summary.count += 1;
      summary.durationSeconds += session.duration_seconds ?? 0;
      summaries.set(session.activity_type, summary);
    }
    return [...summaries.values()];
  });

  ngOnInit(): void {
    void this.sport.loadOverview();
    void this.sessions.loadActiveSession();
    void this.preferences.loadPreferences().then((loaded) => {
      if (loaded) {
        this.preferenceDraft.set(this.preferences.preferences());
      }
    });
  }

  protected dashboardItemLabel(key: SportDashboardItemKey): string {
    return SPORT_DASHBOARD_ITEMS.find((item) => item.key === key)?.label ?? key;
  }

  protected dashboardItemVisible(key: SportDashboardItemKey): boolean {
    return !this.preferenceDraft().hiddenDashboardItems.includes(key);
  }

  protected moveDashboardItem(key: SportDashboardItemKey, direction: -1 | 1): void {
    const preferences = this.preferenceDraft();
    const position = preferences.dashboardOrder.indexOf(key);
    const target = position + direction;
    if (position < 0 || target < 0 || target >= preferences.dashboardOrder.length) {
      return;
    }
    const dashboardOrder = [...preferences.dashboardOrder];
    [dashboardOrder[position], dashboardOrder[target]] = [
      dashboardOrder[target],
      dashboardOrder[position],
    ];
    this.preferenceDraft.set({ ...preferences, dashboardOrder });
    this.preferenceNotice.set(null);
  }

  protected setDashboardItemVisibility(key: SportDashboardItemKey, event: Event): void {
    if (!(event.target instanceof HTMLInputElement)) {
      return;
    }
    const preferences = this.preferenceDraft();
    const hiddenDashboardItems = event.target.checked
      ? preferences.hiddenDashboardItems.filter((item) => item !== key)
      : [...preferences.hiddenDashboardItems, key];
    this.preferenceDraft.set({ ...preferences, hiddenDashboardItems });
    this.preferenceNotice.set(null);
  }

  protected updateWeeklySessionGoal(event: Event): void {
    if (!(event.target instanceof HTMLInputElement)) {
      return;
    }
    const goal = event.target.valueAsNumber;
    if (!Number.isInteger(goal) || goal < 0 || goal > 14) {
      this.preferenceFormError.set('Choisissez un nombre entier entre 0 et 14.');
      return;
    }
    this.preferenceFormError.set(null);
    this.preferenceDraft.update((preferences) => ({ ...preferences, weeklySessionGoal: goal }));
    this.preferenceNotice.set(null);
  }

  protected async savePreferences(): Promise<void> {
    this.preferenceNotice.set(null);
    if (this.preferenceFormError()) {
      return;
    }
    if (await this.preferences.savePreferences(this.preferenceDraft())) {
      this.preferenceNotice.set('Préférences enregistrées sur votre compte.');
    }
  }

  protected activityLabel(type: string): string {
    return activityLabels[type as SportActivityType] ?? 'Autre activité';
  }

  protected activityDurationLabel(seconds: number): string {
    const minutes = Math.round(seconds / 60);
    const hours = Math.floor(minutes / 60);
    return hours ? `${hours} h ${minutes % 60} min` : `${minutes} min`;
  }

  protected sessionDate(date: string): Date {
    return new Date(`${date}T12:00:00`);
  }
}
