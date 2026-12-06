import { DatePipe } from '@angular/common';
import { Component, inject, input } from '@angular/core';
import { DailyLog, MealPlan, MealStatus } from '../../../core/models';
import { WorkbookDataService } from '../../../core/services/workbook-data.service';

type NumericField = 'weightKg' | 'hungerLevel' | 'waterGlasses' | 'sleepHours';
type TextField = 'activity' | 'mealsFollowed' | 'snacksConsumed' | 'notes';

@Component({
  imports: [DatePipe],
  selector: 'app-daily-log-card',
  styleUrl: './daily-log-card.component.scss',
  templateUrl: './daily-log-card.component.html',
})
export class DailyLogCardComponent {
  protected readonly workbook = inject(WorkbookDataService);
  readonly log = input.required<DailyLog>();

  protected mealPlanFor(log: DailyLog): MealPlan | undefined {
    return this.workbook.data().mealPlans.find((plan) => plan.plannedOn === log.loggedOn);
  }

  protected mealStatusLabel(status: MealStatus): string {
    return {
      planned: 'À renseigner',
      respected: 'Respecté',
      'not-respected': 'Non respecté',
      replaced: 'Remplacé',
    }[status];
  }

  protected updateNumber(log: DailyLog, field: NumericField, event: Event): void {
    const raw = (event.target as HTMLInputElement).value;
    const value = raw === '' ? null : Number(raw);
    if (value !== null && !Number.isFinite(value)) {
      return;
    }

    this.workbook.updateDailyLog(log.id, { [field]: value });
  }

  protected updateText(log: DailyLog, field: TextField, event: Event): void {
    const target = event.target as HTMLInputElement | HTMLTextAreaElement;
    this.workbook.updateDailyLog(log.id, {
      [field]: target.value,
    });
  }

  protected updateEmotionalHunger(log: DailyLog, event: Event): void {
    const value = (event.target as HTMLSelectElement).value;
    this.workbook.updateDailyLog(log.id, {
      emotionalHunger: value === '' ? null : value === 'true',
    });
  }
}
