import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { MealPlan, MealPeriod, MealStatus, Recipe } from '../../core/models';
import { WorkbookDataService } from '../../core/services/workbook-data.service';
import { DailyLogCardComponent } from '../../shared/components/daily-log-card/daily-log-card.component';
import { MealCalendarComponent } from './components/meal-calendar/meal-calendar.component';
import { MealPlanningHeroComponent } from './components/meal-planning-hero/meal-planning-hero.component';

const toIsoDate = (date: Date): string =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;

@Component({
  imports: [DailyLogCardComponent, MealCalendarComponent, MealPlanningHeroComponent, RouterLink],
  selector: 'app-meal-planning-page',
  styleUrl: './meal-planning-page.component.scss',
  templateUrl: './meal-planning-page.component.html',
})
export class MealPlanningPageComponent {
  protected readonly workbook = inject(WorkbookDataService);
  protected readonly selectedDate = signal(toIsoDate(new Date()));
  protected readonly allPlans = computed(() =>
    [...this.workbook.data().mealPlans].sort((a, b) => a.plannedOn.localeCompare(b.plannedOn)),
  );
  protected readonly planDates = computed(() => this.allPlans().map((plan) => plan.plannedOn));
  protected readonly plans = computed(() => {
    const week = this.workbook.data().week;
    return this.allPlans().filter(
      (plan) => plan.plannedOn >= week.startsOn && plan.plannedOn <= week.endsOn,
    );
  });
  protected readonly selectedPlan = computed(
    () => this.allPlans().find((plan) => plan.plannedOn === this.selectedDate()) ?? null,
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
  protected readonly periodLabels = [
    { key: 'breakfast', label: 'Petit-déjeuner', icon: '☀', time: 'Matin' },
    { key: 'lunch', label: 'Déjeuner', icon: '◉', time: 'Midi' },
    { key: 'dinner', label: 'Dîner', icon: '☾', time: 'Soir' },
  ] as const;
  protected readonly weekRange = computed(() => {
    const week = this.workbook.data().week;
    const dateFormat = new Intl.DateTimeFormat('fr-FR', {
      day: 'numeric',
      month: 'long',
    });

    return `${dateFormat.format(new Date(`${week.startsOn}T00:00:00`))} – ${dateFormat.format(new Date(`${week.endsOn}T00:00:00`))}`;
  });
  protected readonly followedCount = computed(() =>
    this.plans().reduce(
      (count, plan) =>
        count +
        this.periodLabels.filter((period) => plan[period.key].status === 'respected').length,
      0,
    ),
  );
  protected readonly pendingCount = computed(() =>
    this.plans().reduce(
      (count, plan) =>
        count + this.periodLabels.filter((period) => plan[period.key].status === 'planned').length,
      0,
    ),
  );

  protected setStatus(
    plan: MealPlan,
    period: (typeof this.periodLabels)[number]['key'],
    event: Event,
  ): void {
    const status = (event.target as HTMLSelectElement).value as MealStatus;
    this.workbook.updateMealStatus(plan.id, period, status);
  }

  protected updateNote(plan: MealPlan, event: Event): void {
    this.workbook.updateMealNote(plan.id, (event.target as HTMLTextAreaElement).value);
  }

  protected mealStatus(plan: MealPlan, period: string): MealStatus {
    return plan[period as 'breakfast' | 'lunch' | 'dinner'].status;
  }

  protected recipeForMeal(plan: MealPlan, period: MealPeriod): Recipe | null {
    const recipeId = plan[period].recipeId;
    return this.workbook.data().recipes.find((recipe) => recipe.id === recipeId) ?? null;
  }

  protected startDailyLog(): void {
    this.workbook.ensureDailyLog(this.selectedDate());
  }
}
