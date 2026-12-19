import { DatePipe } from '@angular/common';
import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import type { SportActivityType } from '../../../core/models/sport-session.model';
import { SportDataService } from '../../../core/services/sport-data.service';
import { SportProgramDataService } from '../../../core/services/sport-program-data.service';
import {
  type SportHistoryItem,
  SportSessionDataService,
} from '../../../core/services/sport-session-data.service';
import { WorkbookDataService } from '../../../core/services/workbook-data.service';
import { XlsxExportService } from '../../../core/services/xlsx-export.service';

type HistoryPeriod = 'week' | 'month' | 'quarter' | 'year' | 'all';
interface CalendarDay {
  date: string;
  day: number;
  inMonth: boolean;
}

const PAGE_SIZE = 20;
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

const localDate = (date: Date): string =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;

const monthStart = (date: Date): Date => new Date(date.getFullYear(), date.getMonth(), 1);
const subtractMonths = (date: Date, months: number): Date => {
  const day = date.getDate();
  const result = new Date(date.getFullYear(), date.getMonth(), 1);
  result.setMonth(result.getMonth() - months);
  result.setDate(Math.min(day, new Date(result.getFullYear(), result.getMonth() + 1, 0).getDate()));
  return result;
};

@Component({
  imports: [DatePipe, FormsModule, RouterLink],
  selector: 'app-sport-history-page',
  styleUrl: './sport-history-page.component.scss',
  templateUrl: './sport-history-page.component.html',
})
export class SportHistoryPageComponent implements OnInit {
  protected readonly sessions = inject(SportSessionDataService);
  protected readonly programs = inject(SportProgramDataService);
  protected readonly sport = inject(SportDataService);
  protected readonly workbook = inject(WorkbookDataService);
  private readonly xlsxExport = inject(XlsxExportService);
  private readonly router = inject(Router);
  protected readonly items = signal<SportHistoryItem[]>([]);
  protected readonly total = signal(0);
  protected readonly offset = signal(0);
  protected readonly exporting = signal(false);
  protected readonly exportError = signal<string | null>(null);
  protected readonly exportNotice = signal<string | null>(null);
  protected readonly period = signal<HistoryPeriod>('quarter');
  protected readonly activityType = signal<SportActivityType | 'all'>('all');
  protected readonly programId = signal('all');
  protected readonly selectedDate = signal<string | null>(null);
  protected readonly visibleMonth = signal(monthStart(new Date()));
  protected readonly sessionDates = signal<string[]>([]);
  private calendarRequestId = 0;
  protected readonly monthLabel = computed(() =>
    this.visibleMonth().toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' }),
  );
  protected readonly calendarDays = computed(() => {
    const month = this.visibleMonth();
    const start = monthStart(month);
    const mondayOffset = (start.getDay() + 6) % 7;
    const first = new Date(start);
    first.setDate(start.getDate() - mondayOffset);
    return Array.from({ length: 42 }, (_, index): CalendarDay => {
      const date = new Date(first);
      date.setDate(first.getDate() + index);
      return {
        date: localDate(date),
        day: date.getDate(),
        inMonth: date.getMonth() === month.getMonth(),
      };
    });
  });
  protected readonly pageNumber = computed(() => Math.floor(this.offset() / PAGE_SIZE) + 1);
  protected readonly pageCount = computed(() => Math.max(1, Math.ceil(this.total() / PAGE_SIZE)));
  protected readonly weekSessionCount = computed(() => this.sport.weekSessions().length);
  protected readonly weekDuration = computed(() => {
    const totalMinutes = Math.round(this.sport.weekDurationSeconds() / 60);
    const hours = Math.floor(totalMinutes / 60);
    return hours ? `${hours} h ${totalMinutes % 60} min` : `${totalMinutes} min`;
  });

  ngOnInit(): void {
    void this.programs.loadPrograms(true);
    void this.sport.loadOverview();
    void this.loadMonthDates();
    void this.loadHistory();
  }

  protected async loadHistory(): Promise<void> {
    const date = this.selectedDate();
    const period = this.period();
    const fromDate = date ?? this.periodStart(period);
    this.items.set([]);
    this.total.set(0);
    const result = await this.sessions.loadHistory({
      activityType: this.activityType(),
      fromDate,
      offset: this.offset(),
      programId: this.programId(),
      toDate: date ?? this.periodEnd(period),
    });
    if (result) {
      this.items.set(result.items);
      this.total.set(result.total);
    }
  }

  protected async changeFilters(): Promise<void> {
    this.offset.set(0);
    this.selectedDate.set(null);
    await this.loadHistory();
  }

  protected async changePeriod(period: HistoryPeriod): Promise<void> {
    this.period.set(period);
    await this.changeFilters();
  }

  protected async selectDate(date: string): Promise<void> {
    this.selectedDate.set(this.selectedDate() === date ? null : date);
    this.offset.set(0);
    await this.loadHistory();
  }

  protected async clearDateFilter(): Promise<void> {
    this.selectedDate.set(null);
    this.offset.set(0);
    await this.loadHistory();
  }

  protected async previousPage(): Promise<void> {
    this.offset.update((value) => Math.max(0, value - PAGE_SIZE));
    await this.loadHistory();
  }

  protected async nextPage(): Promise<void> {
    if (this.offset() + PAGE_SIZE < this.total()) {
      this.offset.update((value) => value + PAGE_SIZE);
      await this.loadHistory();
    }
  }

  protected async moveMonth(direction: -1 | 1): Promise<void> {
    const month = this.visibleMonth();
    this.visibleMonth.set(new Date(month.getFullYear(), month.getMonth() + direction, 1));
    await this.loadMonthDates();
  }

  protected hasSession(date: string): boolean {
    return this.sessionDates().includes(date);
  }

  protected isSelected(date: string): boolean {
    return this.selectedDate() === date;
  }

  protected activityLabel(type: SportActivityType): string {
    return activityLabels[type];
  }

  protected sessionDate(value: string): Date {
    return new Date(`${value}T12:00:00`);
  }

  protected formatDuration(seconds: number | null): string {
    if (seconds === null) {
      return 'Durée non renseignée';
    }
    const minutes = Math.round(seconds / 60);
    const hours = Math.floor(minutes / 60);
    return hours ? `${hours} h ${minutes % 60} min` : `${minutes} min`;
  }

  protected async duplicate(item: SportHistoryItem): Promise<void> {
    const duplicated = await this.sessions.duplicateSession(item.id);
    if (duplicated) {
      await this.router.navigate(['/sport/session', duplicated.id]);
    }
  }

  protected async delete(item: SportHistoryItem): Promise<void> {
    if (
      !window.confirm(`Supprimer la séance du ${item.sessionDate} ? Cette action est définitive.`)
    ) {
      return;
    }
    if (await this.sessions.deleteSession(item.id)) {
      await this.loadHistory();
      await this.loadMonthDates();
    }
  }

  protected async exportSelection(): Promise<void> {
    this.exporting.set(true);
    this.exportError.set(null);
    this.exportNotice.set(null);
    try {
      const selectedDate = this.selectedDate();
      const sessions = await this.sessions.loadSessionsForExport({
        activityType: this.activityType(),
        fromDate: selectedDate ?? this.periodStart(this.period()),
        programId: this.programId(),
        toDate: selectedDate ?? this.periodEnd(this.period()),
      });
      if (!sessions) {
        return;
      }
      if (sessions.length === 0) {
        this.exportError.set('Aucune séance ne correspond aux filtres sélectionnés.');
        return;
      }
      await this.xlsxExport.download(this.workbook.data(), sessions);
      this.exportNotice.set('Classeur Excel avec les séances sportives téléchargé.');
    } catch (error) {
      this.exportError.set(
        error instanceof Error
          ? `Le classeur Excel n’a pas pu être généré : ${error.message}`
          : 'Le classeur Excel n’a pas pu être généré.',
      );
    } finally {
      this.exporting.set(false);
    }
  }

  private periodStart(period: HistoryPeriod): string | null {
    if (period === 'all') {
      return null;
    }
    if (period === 'week') {
      return this.workbook.data().week.startsOn;
    }
    const months = period === 'month' ? 1 : period === 'quarter' ? 3 : 12;
    return localDate(subtractMonths(new Date(), months));
  }

  private periodEnd(period: HistoryPeriod): string {
    return period === 'week' ? this.workbook.data().week.endsOn : localDate(new Date());
  }

  private async loadMonthDates(): Promise<void> {
    const requestId = ++this.calendarRequestId;
    const month = this.visibleMonth();
    const from = localDate(monthStart(month));
    const last = new Date(month.getFullYear(), month.getMonth() + 1, 0);
    const dates = await this.sessions.loadSessionDates(from, localDate(last));
    if (dates && requestId === this.calendarRequestId) {
      this.sessionDates.set(dates);
    }
  }
}
