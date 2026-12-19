import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import type { SportHistoryItem } from '../../../core/services/sport-session-data.service';
import { SportDataService } from '../../../core/services/sport-data.service';
import { SportProgramDataService } from '../../../core/services/sport-program-data.service';
import { SportSessionDataService } from '../../../core/services/sport-session-data.service';
import { SportHistoryPageComponent } from './sport-history-page.component';
import { createDemoWorkbookData } from '../../../core/data/demo-workbook-data';
import { WorkbookDataService } from '../../../core/services/workbook-data.service';
import { XlsxExportService } from '../../../core/services/xlsx-export.service';

const today = new Date();
const todayIso = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;

const historyItem: SportHistoryItem = {
  id: 'session-1',
  activityType: 'strength',
  sessionDate: todayIso,
  durationSeconds: 3600,
  programId: 'program-1',
  programNameSnapshot: 'Bas du corps',
  feeling: 'Bonne énergie',
  exerciseCount: 3,
};

describe('SportHistoryPageComponent', () => {
  const loadHistory = vi.fn(async () => ({ items: [historyItem], total: 1 }));
  const loadSessionDates = vi.fn(async () => [todayIso]);
  const loadSessionsForExport = vi.fn(async () => [historyItem]);
  const downloadWorkbook = vi.fn(async () => undefined);
  const historyLoading = signal(false);
  const historyError = signal<string | null>(null);
  const calendarError = signal<string | null>(null);

  beforeEach(async () => {
    loadHistory.mockClear();
    loadSessionDates.mockClear();
    loadSessionsForExport.mockClear();
    downloadWorkbook.mockClear();
    historyLoading.set(false);
    historyError.set(null);
    calendarError.set(null);
    await TestBed.configureTestingModule({
      imports: [SportHistoryPageComponent],
      providers: [
        provideRouter([]),
        {
          provide: SportSessionDataService,
          useValue: {
            historyLoading,
            historyError,
            calendarError,
            error: signal(null),
            loadHistory,
            loadSessionDates,
            loadSessionsForExport,
            duplicateSession: vi.fn(),
            deleteSession: vi.fn(),
          },
        },
        {
          provide: SportProgramDataService,
          useValue: {
            programs: signal([{ id: 'program-1', name: 'Bas du corps' }]),
            error: signal(null),
            loadPrograms: vi.fn(async () => true),
          },
        },
        {
          provide: SportDataService,
          useValue: {
            weekSessions: signal([historyItem]),
            weekDurationSeconds: signal(3600),
            loading: signal(false),
            error: signal(null),
            loadOverview: vi.fn(async () => true),
          },
        },
        {
          provide: WorkbookDataService,
          useValue: { data: signal(createDemoWorkbookData()) },
        },
        {
          provide: XlsxExportService,
          useValue: { download: downloadWorkbook },
        },
      ],
    }).compileComponents();
  });

  it('shows completed-session dates on the calendar and keeps list details paged', async () => {
    const fixture = TestBed.createComponent(SportHistoryPageComponent);
    await fixture.whenStable();
    fixture.detectChanges();

    expect(loadHistory).toHaveBeenCalledWith(
      expect.objectContaining({ offset: 0, programId: 'all', activityType: 'all' }),
    );
    expect(loadSessionDates).toHaveBeenCalledOnce();
    expect(fixture.nativeElement.textContent).toContain('Bas du corps');
    expect(fixture.nativeElement.textContent).toContain('Bonne énergie');
    expect(fixture.nativeElement.querySelector('.calendar-day.has-session')).toBeTruthy();
    expect(fixture.nativeElement.querySelectorAll('.history-card')).toHaveLength(1);
  });

  it('filters the history to the selected calendar day', async () => {
    const fixture = TestBed.createComponent(SportHistoryPageComponent);
    await fixture.whenStable();
    fixture.detectChanges();

    const markedDay = fixture.nativeElement.querySelector(
      '.calendar-day.has-session',
    ) as HTMLButtonElement;
    markedDay.click();
    await fixture.whenStable();

    expect(loadHistory).toHaveBeenLastCalledWith(
      expect.objectContaining({
        fromDate: todayIso,
        toDate: todayIso,
        offset: 0,
      }),
    );
  });

  it('exports the food workbook with sport sessions matching the selected calendar day', async () => {
    const fixture = TestBed.createComponent(SportHistoryPageComponent);
    await fixture.whenStable();
    fixture.detectChanges();

    const markedDay = fixture.nativeElement.querySelector(
      '.calendar-day.has-session',
    ) as HTMLButtonElement;
    markedDay.click();
    await fixture.whenStable();
    fixture.detectChanges();

    const exportButton = [...fixture.nativeElement.querySelectorAll('button')].find((button) =>
      button.textContent.includes('Télécharger Excel'),
    ) as HTMLButtonElement;
    exportButton.click();
    await fixture.whenStable();

    expect(loadSessionsForExport).toHaveBeenCalledWith(
      expect.objectContaining({
        activityType: 'all',
        fromDate: todayIso,
        programId: 'all',
        toDate: todayIso,
      }),
    );
    expect(downloadWorkbook).toHaveBeenCalledWith(
      expect.any(Object),
      expect.arrayContaining([historyItem]),
    );
    expect(fixture.nativeElement.textContent).toContain(
      'Classeur Excel avec les séances sportives téléchargé.',
    );
  });

  it('exports the week selected in the food planning workbook', async () => {
    const fixture = TestBed.createComponent(SportHistoryPageComponent);
    await fixture.whenStable();
    fixture.detectChanges();

    const week = TestBed.inject(WorkbookDataService).data().week;
    const periodSelect = fixture.nativeElement.querySelector(
      '.history-filters select',
    ) as HTMLSelectElement;
    periodSelect.value = 'week';
    periodSelect.dispatchEvent(new Event('change'));
    await fixture.whenStable();
    fixture.detectChanges();

    const exportButton = [...fixture.nativeElement.querySelectorAll('button')].find((button) =>
      button.textContent.includes('Télécharger Excel'),
    ) as HTMLButtonElement;
    exportButton.click();
    await fixture.whenStable();

    expect(loadSessionsForExport).toHaveBeenCalledWith(
      expect.objectContaining({
        fromDate: week.startsOn,
        toDate: week.endsOn,
      }),
    );
  });
});
