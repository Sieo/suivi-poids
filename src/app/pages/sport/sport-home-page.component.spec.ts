import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { SportHomePageComponent } from './sport-home-page.component';
import { SportDataService } from '../../core/services/sport-data.service';
import { SportSessionDataService } from '../../core/services/sport-session-data.service';
import type { SportActivityType } from '../../core/models/sport-session.model';
import {
  DEFAULT_SPORT_PREFERENCES,
  type SportPreferences,
} from '../../core/models/sport-preferences.model';
import { SportPreferencesDataService } from '../../core/services/sport-preferences-data.service';

describe('SportHomePageComponent', () => {
  const loadOverview = vi.fn(async () => true);
  const preferencesState = signal<SportPreferences>(DEFAULT_SPORT_PREFERENCES);
  const loadPreferences = vi.fn(async () => true);
  const savePreferences = vi.fn(async (preferences: SportPreferences) => {
    preferencesState.set(preferences);
    return true;
  });
  const weekSessions = signal<
    Array<{
      id: string;
      activity_type: SportActivityType;
      session_date: string;
      duration_seconds: number | null;
      program_name_snapshot: string | null;
      feeling: string | null;
    }>
  >([]);
  const activeSession = signal<{
    id: string;
    status: 'in_progress';
    activityType: 'strength';
    programNameSnapshot: string;
  } | null>(null);

  beforeEach(async () => {
    loadOverview.mockClear();
    preferencesState.set(DEFAULT_SPORT_PREFERENCES);
    loadPreferences.mockClear();
    savePreferences.mockClear();
    weekSessions.set([]);
    activeSession.set(null);
    await TestBed.configureTestingModule({
      imports: [SportHomePageComponent],
      providers: [
        provideRouter([]),
        {
          provide: SportDataService,
          useValue: {
            loading: signal(false),
            error: signal(null),
            weekSessions,
            latestSession: signal(null),
            weekDurationSeconds: signal(0),
            loadOverview,
          },
        },
        {
          provide: SportSessionDataService,
          useValue: {
            session: activeSession,
            error: signal(null),
            syncState: signal('idle'),
            loadActiveSession: vi.fn(async () => null),
          },
        },
        {
          provide: SportPreferencesDataService,
          useValue: {
            preferences: preferencesState,
            loading: signal(false),
            saving: signal(false),
            error: signal(null),
            loadPreferences,
            savePreferences,
          },
        },
      ],
    }).compileComponents();
  });

  it('loads the overview and shows a calm empty state without creating sample sessions', async () => {
    const fixture = TestBed.createComponent(SportHomePageComponent);
    await fixture.whenStable();
    fixture.detectChanges();

    const element = fixture.nativeElement as HTMLElement;
    expect(loadOverview).toHaveBeenCalledOnce();
    expect(element.querySelector('h1')?.textContent).toContain('Votre espace sport');
    expect(element.querySelector('.sport-empty')?.textContent).toContain(
      'Aucun exemple n’a été ajouté à votre historique.',
    );
    expect(element.querySelectorAll('.sport-summary-card')).toHaveLength(2);
    expect(element.querySelector('a[routerLink="/sport/session/new"]')).toBeTruthy();
    expect(element.querySelector('a[routerLink="/sport/historique"]')).toBeTruthy();
    expect(element.querySelector('a[routerLink="/sport/progression"]')).toBeTruthy();
  });

  it('puts a resume action first when there is an active session', async () => {
    activeSession.set({
      id: 'active-session',
      status: 'in_progress',
      activityType: 'strength',
      programNameSnapshot: 'Bas du corps',
    });
    const fixture = TestBed.createComponent(SportHomePageComponent);
    await fixture.whenStable();
    fixture.detectChanges();

    const link = fixture.nativeElement.querySelector(
      '.sport-session-actions a',
    ) as HTMLAnchorElement;
    expect(link.textContent).toContain('À reprendre');
    expect(link.textContent).toContain('Bas du corps');
    expect(link.getAttribute('href')).toContain('/sport/session/active-session');
  });

  it('breaks down weekly activity counts and duration by activity type', async () => {
    weekSessions.set([
      {
        id: 'walk-1',
        activity_type: 'walking',
        session_date: '2026-12-19',
        duration_seconds: 1800,
        program_name_snapshot: null,
        feeling: null,
      },
      {
        id: 'walk-2',
        activity_type: 'walking',
        session_date: '2026-12-18',
        duration_seconds: 900,
        program_name_snapshot: null,
        feeling: null,
      },
      {
        id: 'yoga-1',
        activity_type: 'yoga',
        session_date: '2026-12-17',
        duration_seconds: 3600,
        program_name_snapshot: null,
        feeling: null,
      },
    ]);
    const fixture = TestBed.createComponent(SportHomePageComponent);
    await fixture.whenStable();
    fixture.detectChanges();

    const stats = fixture.nativeElement.querySelector('.sport-activity-stats') as HTMLElement;
    expect(stats.textContent).toContain('Marche');
    expect(stats.textContent).toContain('2 séance(s) · 45 min');
    expect(stats.textContent).toContain('Yoga');
    expect(stats.textContent).toContain('1 séance(s) · 1 h 0 min');
  });

  it('lets the user hide and reorder dashboard items before saving preferences', async () => {
    const fixture = TestBed.createComponent(SportHomePageComponent);
    await fixture.whenStable();
    fixture.detectChanges();

    const customizeButton = [...fixture.nativeElement.querySelectorAll('button')].find((button) =>
      button.textContent.includes('Personnaliser mon espace'),
    ) as HTMLButtonElement;
    customizeButton.click();
    fixture.detectChanges();

    const durationRow = [
      ...fixture.nativeElement.querySelectorAll('.dashboard-customization-list li'),
    ].find((row) => row.textContent.includes('Temps d’activité')) as HTMLElement;
    const durationToggle = durationRow.querySelector('input') as HTMLInputElement;
    durationToggle.checked = false;
    durationToggle.dispatchEvent(new Event('change', { bubbles: true }));
    fixture.detectChanges();

    const goalInput = fixture.nativeElement.querySelector(
      'input[name="weeklySessionGoal"]',
    ) as HTMLInputElement;
    goalInput.value = '2';
    goalInput.dispatchEvent(new Event('input', { bubbles: true }));
    fixture.detectChanges();

    const moveSessionDown = [...fixture.nativeElement.querySelectorAll('button')].find(
      (button) => button.getAttribute('aria-label') === 'Déplacer Nouvelle séance vers le bas',
    ) as HTMLButtonElement;
    moveSessionDown.click();
    const saveButton = [...fixture.nativeElement.querySelectorAll('button')].find((button) =>
      button.textContent.includes('Enregistrer mes préférences'),
    ) as HTMLButtonElement;
    saveButton.click();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(savePreferences).toHaveBeenCalledOnce();
    expect(savePreferences.mock.calls[0][0].hiddenDashboardItems).toContain('weekly-duration');
    expect(savePreferences.mock.calls[0][0].dashboardOrder.indexOf('new-session')).toBeGreaterThan(
      savePreferences.mock.calls[0][0].dashboardOrder.indexOf('weekly-count'),
    );
    expect(fixture.nativeElement.querySelectorAll('.sport-summary-card')).toHaveLength(1);
    expect(
      fixture.nativeElement.querySelector('.sport-summary-card strong')?.textContent,
    ).toContain('/ 2');
  });
});
