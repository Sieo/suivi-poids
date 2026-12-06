import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { MealCalendarComponent } from '../meal-planning/components/meal-calendar/meal-calendar.component';
import { DailyLogCardComponent } from '../../shared/components/daily-log-card/daily-log-card.component';
import { WorkbookDataService } from '../../core/services/workbook-data.service';

const toIsoDate = (date: Date): string =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;

@Component({
  imports: [DailyLogCardComponent, MealCalendarComponent],
  selector: 'app-daily-tracking-page',
  styleUrl: './daily-tracking-page.component.scss',
  templateUrl: './daily-tracking-page.component.html',
})
export class DailyTrackingPageComponent implements OnInit {
  protected readonly workbook = inject(WorkbookDataService);
  protected readonly selectedDate = signal(toIsoDate(new Date()));
  protected readonly logDates = computed(() =>
    this.workbook.data().dailyLogs.map((log) => log.loggedOn),
  );
  protected readonly selectedLog = computed(
    () =>
      this.workbook.data().dailyLogs.find((log) => log.loggedOn === this.selectedDate()) ?? null,
  );
  protected readonly selectedDayLabel = computed(() => {
    const label = new Intl.DateTimeFormat('fr-FR', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    }).format(new Date(`${this.selectedDate()}T00:00:00`));
    return `${label.charAt(0).toLocaleUpperCase('fr-FR')}${label.slice(1)}`;
  });

  ngOnInit(): void {
    this.workbook.ensureDailyLog(toIsoDate(new Date()));
  }

  protected selectDate(date: string): void {
    this.selectedDate.set(date);
  }

  protected startDailyLog(): void {
    this.workbook.ensureDailyLog(this.selectedDate());
  }
}
