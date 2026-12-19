import { TestBed } from '@angular/core/testing';
import { SUPABASE_CLIENT } from '../supabase/supabase-client';
import { SportDataService } from './sport-data.service';

const session = {
  id: 'session-1',
  activity_type: 'strength',
  session_date: '2026-12-07',
  duration_seconds: 3600,
  program_name_snapshot: 'Bas du corps',
  feeling: null,
};

const queryFor = (response: { data: unknown; error: unknown }) => {
  const query = {
    select: vi.fn(() => query),
    eq: vi.fn(() => query),
    gte: vi.fn(() => query),
    lte: vi.fn(() => query),
    order: vi.fn(() => query),
    limit: vi.fn(() => query),
    maybeSingle: vi.fn(async () => response),
    then: (resolve: (value: typeof response) => unknown, reject?: (reason: unknown) => unknown) =>
      Promise.resolve(response).then(resolve, reject),
  };
  return query;
};

describe('SportDataService', () => {
  it('loads the completed week and latest session summary', async () => {
    const weekQuery = queryFor({ data: [session], error: null });
    const latestQuery = queryFor({ data: session, error: null });
    const from = vi.fn().mockReturnValueOnce(weekQuery).mockReturnValueOnce(latestQuery);

    await TestBed.configureTestingModule({
      providers: [
        {
          provide: SUPABASE_CLIENT,
          useValue: Promise.resolve({ from }),
        },
      ],
    }).compileComponents();

    const service = TestBed.inject(SportDataService);
    expect(await service.loadOverview()).toBe(true);

    expect(service.weekSessions()).toEqual([session]);
    expect(service.latestSession()).toEqual(session);
    expect(service.weekDurationSeconds()).toBe(3600);
    expect(weekQuery.eq).toHaveBeenCalledWith('status', 'completed');
    expect(latestQuery.lte).toHaveBeenCalledWith('session_date', expect.any(String));
    expect(latestQuery.limit).toHaveBeenCalledWith(1);
    expect(service.error()).toBeNull();
  });

  it('surfaces database errors instead of showing an empty success state', async () => {
    const response = { data: null, error: { message: 'Migration not applied' } };
    const from = vi.fn().mockReturnValue(queryFor(response));

    await TestBed.configureTestingModule({
      providers: [
        {
          provide: SUPABASE_CLIENT,
          useValue: Promise.resolve({ from }),
        },
      ],
    }).compileComponents();

    const service = TestBed.inject(SportDataService);
    expect(await service.loadOverview()).toBe(false);

    expect(service.error()).toContain('Migration not applied');
    expect(service.latestSession()).toBeNull();
    expect(service.loading()).toBe(false);
  });
});
