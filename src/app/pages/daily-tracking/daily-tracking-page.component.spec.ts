import { TestBed } from '@angular/core/testing';
import { createDemoWorkbookData } from '../../core/data/demo-workbook-data';
import { WorkbookDataService } from '../../core/services/workbook-data.service';
import { WORKBOOK_STORAGE } from '../../core/storage/workbook-storage';
import { DailyTrackingPageComponent } from './daily-tracking-page.component';

const toIsoDate = (date: Date): string =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;

describe('DailyTrackingPageComponent', () => {
  let savedData: unknown;

  beforeEach(async () => {
    savedData = null;
    await TestBed.configureTestingModule({
      imports: [DailyTrackingPageComponent],
      providers: [
        {
          provide: WORKBOOK_STORAGE,
          useValue: {
            load: async () => {
              const data = createDemoWorkbookData();
              data.dailyLogs[1].weightKg = 82.4;
              return data;
            },
            save: async (_userId: string, data: unknown) => {
              savedData = data;
            },
          },
        },
      ],
    }).compileComponents();
    await TestBed.inject(WorkbookDataService).loadForUser('test-user');
  });

  it('shows the calendar and only the selected daily log', async () => {
    const fixture = TestBed.createComponent(DailyTrackingPageComponent);
    await fixture.whenStable();
    const compiled = fixture.nativeElement as HTMLElement;
    const selectedLog = createDemoWorkbookData().dailyLogs[1];

    expect(compiled.querySelector('.calendar-card')?.getAttribute('aria-label')).toBe(
      'Calendrier du suivi quotidien',
    );
    expect(compiled.querySelectorAll('.calendar-day')).toHaveLength(42);
    expect(compiled.querySelectorAll('app-daily-log-card')).toHaveLength(1);

    (compiled.querySelector(`[data-date="${selectedLog.loggedOn}"]`) as HTMLButtonElement).click();
    fixture.detectChanges();

    expect(
      compiled
        .querySelector<HTMLButtonElement>('.calendar-day.selected')
        ?.getAttribute('data-date'),
    ).toBe(selectedLog.loggedOn);
    expect(compiled.querySelectorAll('app-daily-log-card')).toHaveLength(1);
    expect((compiled.querySelector('.metric-field input') as HTMLInputElement).value).toBe('82.4');
  });

  it('creates a log for an untracked date only after the user starts tracking', async () => {
    const fixture = TestBed.createComponent(DailyTrackingPageComponent);
    await fixture.whenStable();
    const compiled = fixture.nativeElement as HTMLElement;
    const untrackedNextMonthDate = new Date();
    untrackedNextMonthDate.setMonth(untrackedNextMonthDate.getMonth() + 1, 15);
    const untrackedDate = toIsoDate(untrackedNextMonthDate);

    (compiled.querySelector('[aria-label="Mois suivant"]') as HTMLButtonElement).click();
    fixture.detectChanges();
    (compiled.querySelector(`[data-date="${untrackedDate}"]`) as HTMLButtonElement).click();
    fixture.detectChanges();

    expect(compiled.querySelector('.daily-empty')).not.toBeNull();
    expect(savedData).toBeNull();

    (compiled.querySelector('.daily-empty button') as HTMLButtonElement).click();
    fixture.detectChanges();
    await fixture.whenStable();

    expect(
      (savedData as { dailyLogs: Array<{ loggedOn: string }> }).dailyLogs.some(
        (log) => log.loggedOn === untrackedDate,
      ),
    ).toBe(true);
    expect(compiled.querySelectorAll('app-daily-log-card')).toHaveLength(1);
  });
});
