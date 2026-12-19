import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import type { SportExercise } from '../../../core/models/sport-exercise.model';
import type { SportExerciseProgressPoint } from '../../../core/services/sport-session-data.service';
import { SportExerciseDataService } from '../../../core/services/sport-exercise-data.service';
import { SportSessionDataService } from '../../../core/services/sport-session-data.service';
import { SportProgressPageComponent } from './sport-progress-page.component';

const exercise: SportExercise = {
  id: 'exercise-1',
  userId: 'user-1',
  templateKey: null,
  name: 'Hip thrust',
  description: null,
  primaryMuscleGroup: 'glutes',
  secondaryMuscleGroups: [],
  equipmentType: 'barbell',
  measurementType: 'weight_reps',
  imageUrl: null,
  notes: null,
  isArchived: false,
  createdAt: '2026-12-01T12:00:00Z',
  updatedAt: '2026-12-01T12:00:00Z',
};

const points: SportExerciseProgressPoint[] = [
  {
    sessionId: 'session-1',
    sessionDate: '2026-12-10',
    exerciseName: 'Hip thrust',
    measurementType: 'weight_reps',
    workSets: [
      {
        setType: 'work',
        weightKg: 40,
        repetitions: 5,
        durationSeconds: null,
        distanceMeters: null,
        assistanceKg: null,
      },
      {
        setType: 'work',
        weightKg: 30,
        repetitions: 8,
        durationSeconds: null,
        distanceMeters: null,
        assistanceKg: null,
      },
    ],
    totalRepetitions: 13,
    totalDurationSeconds: 0,
    totalDistanceMeters: 0,
    totalVolumeKg: 440,
    bestWeightKg: 40,
    bestWeightRepetitions: 5,
  },
  {
    sessionId: 'session-2',
    sessionDate: '2026-12-18',
    exerciseName: 'Hip thrust',
    measurementType: 'weight_reps',
    workSets: [
      {
        setType: 'work',
        weightKg: 40,
        repetitions: 8,
        durationSeconds: null,
        distanceMeters: null,
        assistanceKg: null,
      },
      {
        setType: 'work',
        weightKg: 45,
        repetitions: 5,
        durationSeconds: null,
        distanceMeters: null,
        assistanceKg: null,
      },
    ],
    totalRepetitions: 13,
    totalDurationSeconds: 0,
    totalDistanceMeters: 0,
    totalVolumeKg: 545,
    bestWeightKg: 45,
    bestWeightRepetitions: 5,
  },
];

describe('SportProgressPageComponent', () => {
  const loadExerciseProgress = vi.fn(async () => points);
  const availableExercises = signal([exercise]);

  beforeEach(async () => {
    loadExerciseProgress.mockClear();
    availableExercises.set([exercise]);
    await TestBed.configureTestingModule({
      imports: [SportProgressPageComponent],
      providers: [
        provideRouter([]),
        {
          provide: SportExerciseDataService,
          useValue: {
            exercises: availableExercises,
            loading: signal(false),
            error: signal(null),
            loadExercises: vi.fn(async () => true),
          },
        },
        {
          provide: SportSessionDataService,
          useValue: {
            historyLoading: signal(false),
            historyError: signal(null),
            loadExerciseProgress,
          },
        },
      ],
    }).compileComponents();
  });

  it('compares loads only at the same repetitions and plots validated work volume', async () => {
    const fixture = TestBed.createComponent(SportProgressPageComponent);
    await fixture.whenStable();
    fixture.detectChanges();

    expect(loadExerciseProgress).toHaveBeenCalledWith('exercise-1', expect.any(String));
    expect(fixture.nativeElement.textContent).toContain('Repère antérieur comparable');
    expect(fixture.nativeElement.textContent).toContain('40 kg × 5 reps');
    expect(fixture.nativeElement.textContent).toContain('545 kg·reps');
    expect(fixture.nativeElement.querySelectorAll('.chart-point')).toHaveLength(2);
  });
});
