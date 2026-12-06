import { Component, inject, OnInit } from '@angular/core';
import { DailyLogCardComponent } from '../../shared/components/daily-log-card/daily-log-card.component';
import { WorkbookDataService } from '../../core/services/workbook-data.service';

const toIsoDate = (date: Date): string =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;

@Component({
  imports: [DailyLogCardComponent],
  selector: 'app-daily-tracking-page',
  styleUrl: './daily-tracking-page.component.scss',
  templateUrl: './daily-tracking-page.component.html',
})
export class DailyTrackingPageComponent implements OnInit {
  protected readonly workbook = inject(WorkbookDataService);

  ngOnInit(): void {
    this.workbook.ensureDailyLog(toIsoDate(new Date()));
  }
}
