import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import type { SportExercise } from '../../../core/models/sport-exercise.model';
import type { SportProgram } from '../../../core/models/sport-program.model';
import { SportExerciseDataService } from '../../../core/services/sport-exercise-data.service';
import { SportProgramDataService } from '../../../core/services/sport-program-data.service';
import { SportProgramsPageComponent } from './sport-programs-page.component';

const exercise = (id: string, name: string, isArchived = false): SportExercise => ({
  id,
  userId: 'user-1',
  templateKey: null,
  name,
  description: null,
  primaryMuscleGroup: 'other',
  secondaryMuscleGroups: [],
  equipmentType: 'other',
  measurementType: 'weight_reps',
  imageUrl: null,
  notes: null,
  isArchived,
  createdAt: '2026-12-07T12:00:00Z',
  updatedAt: '2026-12-07T12:00:00Z',
});

const program: SportProgram = {
  id: 'program-1',
  userId: 'user-1',
  name: 'Force',
  description: 'Programme de base',
  isArchived: false,
  exercises: [
    {
      id: 'program-exercise-1',
      programId: 'program-1',
      exerciseId: 'exercise-1',
      position: 0,
      targetSets: 3,
      targetReps: 10,
      targetWeightKg: 25,
      targetDurationSeconds: null,
      restSeconds: 90,
      notes: null,
    },
  ],
  createdAt: '2026-12-07T12:00:00Z',
  updatedAt: '2026-12-07T12:00:00Z',
};

describe('SportProgramsPageComponent', () => {
  const programList = signal<SportProgram[]>([
    program,
    { ...program, id: 'program-archived', name: 'Ancien programme', isArchived: true },
  ]);
  const exerciseList = signal([
    exercise('exercise-1', 'Hip thrust'),
    exercise('exercise-2', 'Leg press'),
  ]);
  const loadPrograms = vi.fn(async () => true);
  const loadExercises = vi.fn(async () => true);

  beforeEach(async () => {
    programList.set([
      program,
      { ...program, id: 'program-archived', name: 'Ancien programme', isArchived: true },
    ]);
    exerciseList.set([exercise('exercise-1', 'Hip thrust'), exercise('exercise-2', 'Leg press')]);
    loadPrograms.mockClear();
    loadExercises.mockClear();

    await TestBed.configureTestingModule({
      imports: [SportProgramsPageComponent],
      providers: [
        provideRouter([]),
        {
          provide: SportProgramDataService,
          useValue: {
            programs: programList,
            loading: signal(false),
            saving: signal(false),
            error: signal(null),
            loadPrograms,
            saveProgram: vi.fn(async () => true),
            setProgramArchived: vi.fn(async () => true),
          },
        },
        {
          provide: SportExerciseDataService,
          useValue: {
            exercises: exerciseList,
            loading: signal(false),
            saving: signal(false),
            error: signal(null),
            loadExercises,
          },
        },
      ],
    }).compileComponents();
  });

  it('loads programs and displays archived programs only when requested', async () => {
    const fixture = TestBed.createComponent(SportProgramsPageComponent);
    await fixture.whenStable();
    fixture.detectChanges();

    expect(loadPrograms).toHaveBeenCalledWith(true);
    expect(loadExercises).toHaveBeenCalledWith(true);
    expect(fixture.nativeElement.querySelectorAll('.program-card')).toHaveLength(1);

    const archivedFilter = fixture.nativeElement.querySelector(
      'input[name="showArchived"]',
    ) as HTMLInputElement;
    archivedFilter.checked = true;
    archivedFilter.dispatchEvent(new Event('change', { bubbles: true }));
    await fixture.whenStable();
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelectorAll('.program-card')).toHaveLength(1);
    expect(fixture.nativeElement.querySelector('.program-card h2')?.textContent).toContain(
      'Ancien programme',
    );
  });

  it('creates a program draft and allows adding exercises', async () => {
    const fixture = TestBed.createComponent(SportProgramsPageComponent);
    await fixture.whenStable();
    fixture.detectChanges();

    const createButton = [...fixture.nativeElement.querySelectorAll('button')].find((button) =>
      button.textContent.includes('Créer un programme'),
    ) as HTMLButtonElement;
    createButton.click();
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('input[name="programName"]')?.required).toBe(true);
    expect(fixture.nativeElement.querySelectorAll('.program-exercise')).toHaveLength(0);

    const addButton = fixture.nativeElement.querySelector(
      '.add-exercise button',
    ) as HTMLButtonElement;
    addButton.click();
    fixture.detectChanges();
    addButton.click();
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelectorAll('.program-exercise')).toHaveLength(2);
    expect(
      fixture.nativeElement.querySelectorAll('.target-grid input[type="number"]'),
    ).toHaveLength(10);
    expect(
      fixture.nativeElement.querySelectorAll('.target-grid input[maxlength="500"]'),
    ).toHaveLength(2);

    const moveUpButtons = fixture.nativeElement.querySelectorAll(
      'button[aria-label$="vers le haut"]',
    ) as NodeListOf<HTMLButtonElement>;
    expect(moveUpButtons).toHaveLength(2);
    expect(moveUpButtons[0].disabled).toBe(true);
    expect(moveUpButtons[1].disabled).toBe(false);
    moveUpButtons[1].click();
    fixture.detectChanges();

    const removeButton = fixture.nativeElement.querySelector(
      'button[aria-label="Retirer Hip thrust"]',
    ) as HTMLButtonElement;
    removeButton.click();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelectorAll('.program-exercise')).toHaveLength(1);
  });

  it('opens a copy of the selected program for duplication', async () => {
    const fixture = TestBed.createComponent(SportProgramsPageComponent);
    await fixture.whenStable();
    fixture.detectChanges();

    const duplicateButton = fixture.nativeElement.querySelector(
      'button[aria-label="Dupliquer Force"]',
    ) as HTMLButtonElement;
    duplicateButton.click();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('.program-form h2')?.textContent).toContain(
      'Dupliquer un programme',
    );
    expect(
      (fixture.nativeElement.querySelector('input[name="programName"]') as HTMLInputElement).value,
    ).toBe('Copie de Force');
    expect(fixture.nativeElement.querySelectorAll('.program-exercise')).toHaveLength(1);
  });
});
