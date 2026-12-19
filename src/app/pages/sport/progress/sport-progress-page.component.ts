import { DatePipe } from '@angular/common';
import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import type { SportExercise } from '../../../core/models/sport-exercise.model';
import type { SportMeasurementType } from '../../../core/models/sport-exercise.model';
import {
  type SportExerciseProgressPoint,
  SportSessionDataService,
} from '../../../core/services/sport-session-data.service';
import { SportExerciseDataService } from '../../../core/services/sport-exercise-data.service';

type ProgressPeriod = 'month' | 'quarter' | 'half-year' | 'year' | 'all';
interface ChartPoint {
  x: number;
  y: number;
  label: string;
  value: number;
}

const localDate = (date: Date): string =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;

const subtractMonths = (date: Date, months: number): Date => {
  const day = date.getDate();
  const result = new Date(date.getFullYear(), date.getMonth(), 1);
  result.setMonth(result.getMonth() - months);
  result.setDate(Math.min(day, new Date(result.getFullYear(), result.getMonth() + 1, 0).getDate()));
  return result;
};

const startOfWeek = (date: Date): Date => {
  const monday = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7));
  return monday;
};

@Component({
  imports: [DatePipe, FormsModule, RouterLink],
  selector: 'app-sport-progress-page',
  styleUrl: './sport-progress-page.component.scss',
  templateUrl: './sport-progress-page.component.html',
})
export class SportProgressPageComponent implements OnInit {
  protected readonly sessions = inject(SportSessionDataService);
  protected readonly exercises = inject(SportExerciseDataService);
  protected readonly selectedExerciseId = signal('');
  protected readonly period = signal<ProgressPeriod>('quarter');
  protected readonly points = signal<SportExerciseProgressPoint[]>([]);
  protected readonly selectedExercise = computed(
    () =>
      this.exercises.exercises().find((exercise) => exercise.id === this.selectedExerciseId()) ??
      null,
  );
  protected readonly measurementType = computed(
    () => this.points()[0]?.measurementType ?? this.selectedExercise()?.measurementType ?? null,
  );
  protected readonly latestPoint = computed(() => this.points().at(-1) ?? null);
  protected readonly totalSets = computed(() =>
    this.points().reduce((total, point) => total + point.workSets.length, 0),
  );
  protected readonly latestBestComparable = computed(() => {
    const latest = this.latestPoint();
    if (
      !latest ||
      latest.measurementType !== 'weight_reps' ||
      latest.bestWeightRepetitions === null
    ) {
      return null;
    }
    return this.points()
      .slice(0, -1)
      .flatMap((point) => point.workSets)
      .filter((set) => set.repetitions === latest.bestWeightRepetitions && set.weightKg !== null)
      .reduce<number | null>(
        (best, set) => (best === null || (set.weightKg ?? 0) > best ? set.weightKg : best),
        null,
      );
  });
  protected readonly weekPoints = computed(() => {
    const monday = localDate(startOfWeek(new Date()));
    return this.points().filter((point) => point.sessionDate >= monday);
  });
  protected readonly weekTotal = computed(() =>
    this.weekPoints().reduce((total, point) => total + this.metricValue(point), 0),
  );
  protected readonly chartPoints = computed<ChartPoint[]>(() => {
    const points = this.points();
    if (points.length === 0) {
      return [];
    }
    const values = points.map((point) => this.metricValue(point));
    const min = Math.min(...values);
    const max = Math.max(...values);
    const width = 280;
    const height = 120;
    return points.map((point, index) => ({
      x: points.length === 1 ? 160 : 20 + (index / (points.length - 1)) * width,
      y: max === min ? 80 : 140 - ((values[index] - min) / (max - min)) * height,
      label: point.sessionDate,
      value: values[index],
    }));
  });
  protected readonly chartPath = computed(() =>
    this.chartPoints()
      .map((point) => `${point.x},${point.y}`)
      .join(' '),
  );

  ngOnInit(): void {
    void this.loadExercises();
  }

  protected async loadExercises(): Promise<void> {
    if (!(await this.exercises.loadExercises(true))) {
      return;
    }
    const first = this.exercises.exercises()[0];
    if (first) {
      this.selectedExerciseId.set(first.id);
      await this.loadProgress();
    }
  }

  protected async selectExercise(id: string): Promise<void> {
    this.selectedExerciseId.set(id);
    await this.loadProgress();
  }

  protected async selectPeriod(period: ProgressPeriod): Promise<void> {
    this.period.set(period);
    await this.loadProgress();
  }

  protected async loadProgress(): Promise<void> {
    const exerciseId = this.selectedExerciseId();
    if (!exerciseId) {
      this.points.set([]);
      return;
    }
    this.points.set([]);
    const result = await this.sessions.loadExerciseProgress(exerciseId, this.periodStart());
    if (result) {
      this.points.set(result);
    }
  }

  protected metricLabel(type: SportMeasurementType | null): string {
    switch (type) {
      case 'weight_reps':
        return 'Volume de travail (kg × répétitions)';
      case 'bodyweight_reps':
      case 'assistance_reps':
        return 'Répétitions validées';
      case 'duration':
        return 'Durée (minutes)';
      case 'distance_duration':
        return 'Distance (mètres)';
      case 'other':
        return 'Séries validées';
      default:
        return 'Progression';
    }
  }

  protected metricValue(point: SportExerciseProgressPoint): number {
    switch (point.measurementType) {
      case 'weight_reps':
        return point.totalVolumeKg;
      case 'bodyweight_reps':
      case 'assistance_reps':
        return point.totalRepetitions;
      case 'duration':
        return point.totalDurationSeconds / 60;
      case 'distance_duration':
        return point.totalDistanceMeters;
      case 'other':
        return point.workSets.length;
    }
  }

  protected metricValueLabel(point: SportExerciseProgressPoint): string {
    const value = this.metricValue(point);
    switch (point.measurementType) {
      case 'weight_reps':
        return `${value.toLocaleString('fr-FR')} kg·reps`;
      case 'bodyweight_reps':
      case 'assistance_reps':
        return `${value} répétitions`;
      case 'duration':
        return `${Math.round(value)} min`;
      case 'distance_duration':
        return `${value.toLocaleString('fr-FR')} m`;
      case 'other':
        return `${value} séries`;
    }
  }

  protected formatBestComparable(): string {
    const latest = this.latestPoint();
    const best = this.latestBestComparable();
    if (!latest || latest.bestWeightRepetitions === null || best === null) {
      return 'Pas encore de référence comparable';
    }
    return `${best} kg × ${latest.bestWeightRepetitions} reps`;
  }

  protected formatLatest(point: SportExerciseProgressPoint | null): string {
    if (!point) {
      return 'Non disponible';
    }
    switch (point.measurementType) {
      case 'weight_reps':
        return point.bestWeightKg === null
          ? 'Charge non renseignée'
          : `${point.bestWeightKg} kg × ${point.bestWeightRepetitions ?? '—'} reps`;
      case 'bodyweight_reps':
      case 'assistance_reps':
        return `${point.totalRepetitions} répétitions`;
      case 'duration':
        return `${Math.round(point.totalDurationSeconds / 60)} min`;
      case 'distance_duration':
        return `${point.totalDistanceMeters.toLocaleString('fr-FR')} m`;
      case 'other':
        return `${point.workSets.length} séries validées`;
    }
  }

  protected frequencyLabel(): string {
    const count = this.points().length;
    return `${count} ${count === 1 ? 'séance' : 'séances'}`;
  }

  protected weeklyLabel(): string {
    const points = this.weekPoints();
    if (points.length === 0) {
      return 'Aucune séance cette semaine';
    }
    return this.measurementType() === 'weight_reps'
      ? `${this.weekTotal().toLocaleString('fr-FR')} kg·reps`
      : `${this.weekTotal().toLocaleString('fr-FR')} ${this.measurementType() === 'distance_duration' ? 'm' : 'unités'}`;
  }

  protected pointTitle(point: ChartPoint): string {
    return `${point.label} : ${point.value.toLocaleString('fr-FR')}`;
  }

  protected sessionDate(value: string): Date {
    return new Date(`${value}T12:00:00`);
  }

  protected latestSessionDate(): Date | null {
    const date = this.latestPoint()?.sessionDate;
    return date ? this.sessionDate(date) : null;
  }

  private periodStart(): string | null {
    const months: Record<Exclude<ProgressPeriod, 'all'>, number> = {
      month: 1,
      quarter: 3,
      'half-year': 6,
      year: 12,
    };
    const period = this.period();
    if (period === 'all') {
      return null;
    }
    return localDate(subtractMonths(new Date(), months[period]));
  }
}
