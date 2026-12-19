import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { AuthService } from './auth.service';
import { SUPABASE_CLIENT } from '../supabase/supabase-client';
import {
  DEFAULT_SPORT_PREFERENCES,
  type SportPreferences,
} from '../models/sport-preferences.model';
import { SportPreferencesDataService } from './sport-preferences-data.service';

type QueryResult = { data: unknown; error: unknown };

const queryFor = (response: QueryResult) => {
  const query = {
    select: vi.fn(() => query),
    eq: vi.fn(() => query),
    upsert: vi.fn(() => query),
    maybeSingle: vi.fn(async () => response),
    then: (resolve: (value: QueryResult) => unknown, reject?: (reason: unknown) => unknown) =>
      Promise.resolve(response).then(resolve, reject),
  };
  return query;
};

describe('SportPreferencesDataService', () => {
  const configureService = (from: ReturnType<typeof vi.fn>) => {
    TestBed.configureTestingModule({
      providers: [
        {
          provide: AuthService,
          useValue: { user: signal({ id: 'user-1' }), ready: Promise.resolve() },
        },
        {
          provide: SUPABASE_CLIENT,
          useValue: Promise.resolve({ from }),
        },
      ],
    });
    return TestBed.inject(SportPreferencesDataService);
  };

  it('loads user preferences and restores the default layout when new items are added', async () => {
    const query = queryFor({
      data: {
        user_id: 'user-1',
        weekly_session_goal: 3,
        dashboard_order: ['history', 'new-session'],
        hidden_dashboard_items: ['weekly-duration'],
        updated_at: '2026-12-10T12:00:00Z',
      },
      error: null,
    });
    const service = configureService(vi.fn().mockReturnValue(query));

    expect(await service.loadPreferences()).toBe(true);

    expect(service.preferences().weeklySessionGoal).toBe(3);
    expect(service.preferences().dashboardOrder.slice(0, 2)).toEqual(['history', 'new-session']);
    expect(service.preferences().dashboardOrder).toHaveLength(
      DEFAULT_SPORT_PREFERENCES.dashboardOrder.length,
    );
    expect(service.preferences().hiddenDashboardItems).toEqual(['weekly-duration']);
    expect(service.error()).toBeNull();
  });

  it('saves account-scoped preferences', async () => {
    const query = queryFor({ data: null, error: null });
    const service = configureService(vi.fn().mockReturnValue(query));
    const preferences: SportPreferences = {
      ...DEFAULT_SPORT_PREFERENCES,
      weeklySessionGoal: 2,
      hiddenDashboardItems: ['activity-breakdown'],
    };

    expect(await service.savePreferences(preferences)).toBe(true);
    expect(query.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        user_id: 'user-1',
        weekly_session_goal: 2,
        hidden_dashboard_items: ['activity-breakdown'],
      }),
      { onConflict: 'user_id' },
    );
    expect(service.preferences()).toEqual(preferences);
  });

  it('exposes database errors instead of hiding missing migration failures', async () => {
    const failed = configureService(
      vi
        .fn()
        .mockReturnValue(queryFor({ data: null, error: { message: 'Migration not applied' } })),
    );
    expect(await failed.loadPreferences()).toBe(false);
    expect(failed.error()).toContain('Migration not applied');
  });
});
