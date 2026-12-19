import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import type { SportExercise } from '../../../core/models/sport-exercise.model';
import { SportExerciseDataService } from '../../../core/services/sport-exercise-data.service';
import { SportExercisesPageComponent } from './sport-exercises-page.component';

const exercise = (
  id: string,
  name: string,
  primaryMuscleGroup: SportExercise['primaryMuscleGroup'],
  isArchived = false,
): SportExercise => ({
  id,
  userId: 'user-1',
  templateKey: null,
  name,
  description: null,
  primaryMuscleGroup,
  secondaryMuscleGroups: [],
  equipmentType: 'other',
  measurementType: 'weight_reps',
  imageUrl: null,
  notes: null,
  isArchived,
  createdAt: '2026-12-07T12:00:00Z',
  updatedAt: '2026-12-07T12:00:00Z',
});

describe('SportExercisesPageComponent', () => {
  const exerciseList = signal([
    exercise('hip-thrust', 'Hip thrust', 'glutes'),
    exercise('leg-press', 'Leg press', 'quadriceps'),
    exercise('archived-row', 'Ancien exercice', 'other', true),
  ]);
  const loadExercises = vi.fn(async () => true);
  const saveExercise = vi.fn(async () => true);
  const setExerciseArchived = vi.fn(async () => true);

  beforeEach(async () => {
    exerciseList.set([
      exercise('hip-thrust', 'Hip thrust', 'glutes'),
      exercise('leg-press', 'Leg press', 'quadriceps'),
      exercise('archived-row', 'Ancien exercice', 'other', true),
    ]);
    loadExercises.mockClear();
    saveExercise.mockClear();
    setExerciseArchived.mockClear();

    await TestBed.configureTestingModule({
      imports: [SportExercisesPageComponent],
      providers: [
        provideRouter([]),
        {
          provide: SportExerciseDataService,
          useValue: {
            exercises: exerciseList,
            loading: signal(false),
            saving: signal(false),
            error: signal(null),
            loadExercises,
            saveExercise,
            setExerciseArchived,
          },
        },
      ],
    }).compileComponents();
  });

  it('loads the catalog, filters exercises, and shows archived entries separately', async () => {
    const fixture = TestBed.createComponent(SportExercisesPageComponent);
    await fixture.whenStable();
    fixture.detectChanges();

    expect(loadExercises).toHaveBeenCalledWith(true);
    expect(fixture.nativeElement.querySelectorAll('.exercise-card')).toHaveLength(2);

    const search = fixture.nativeElement.querySelector('input[name="search"]') as HTMLInputElement;
    search.value = 'hip';
    search.dispatchEvent(new Event('input', { bubbles: true }));
    await fixture.whenStable();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelectorAll('.exercise-card')).toHaveLength(1);

    search.value = '';
    search.dispatchEvent(new Event('input', { bubbles: true }));

    const archivedFilter = fixture.nativeElement.querySelector(
      'input[name="showArchived"]',
    ) as HTMLInputElement;
    archivedFilter.checked = true;
    archivedFilter.dispatchEvent(new Event('change', { bubbles: true }));
    await fixture.whenStable();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelectorAll('.exercise-card')).toHaveLength(1);
    expect(fixture.nativeElement.querySelector('.exercise-card h2')?.textContent).toContain(
      'Ancien exercice',
    );
  });

  it('opens a form with a required name for a user-created exercise', async () => {
    const fixture = TestBed.createComponent(SportExercisesPageComponent);
    await fixture.whenStable();
    fixture.detectChanges();

    const addButton = [...fixture.nativeElement.querySelectorAll('button')].find((button) =>
      button.textContent.includes('Ajouter un exercice'),
    ) as HTMLButtonElement;
    addButton.click();
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('.exercise-form h2')?.textContent).toContain(
      'Ajouter un exercice',
    );
    expect(
      (fixture.nativeElement.querySelector('input[name="name"]') as HTMLInputElement).required,
    ).toBe(true);
    expect(saveExercise).not.toHaveBeenCalled();
  });

  it('uses custom exercise images and falls back to bundled illustrations when they fail', async () => {
    exerciseList.set([
      {
        ...exercise('custom-image', 'Soulevé de terre', 'back'),
        imageUrl: 'https://example.com/exercise.jpg',
      },
    ]);
    const fixture = TestBed.createComponent(SportExercisesPageComponent);
    await fixture.whenStable();
    fixture.detectChanges();

    let image = fixture.nativeElement.querySelector('.exercise-card-image') as HTMLImageElement;
    expect(image.src).toBe('https://example.com/exercise.jpg');
    image.dispatchEvent(new Event('error'));
    fixture.detectChanges();

    image = fixture.nativeElement.querySelector('.exercise-card-image') as HTMLImageElement;
    expect(image.src).toContain('/assets/sport/strength.svg');
  });
});
