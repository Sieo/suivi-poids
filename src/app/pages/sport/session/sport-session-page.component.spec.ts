import { signal } from '@angular/core';
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, provideRouter } from '@angular/router';
import type { SportExercise } from '../../../core/models/sport-exercise.model';
import type { SportProgram } from '../../../core/models/sport-program.model';
import type { SportSession } from '../../../core/models/sport-session.model';
import { SportExerciseDataService } from '../../../core/services/sport-exercise-data.service';
import { SportProgramDataService } from '../../../core/services/sport-program-data.service';
import { SportSessionDataService } from '../../../core/services/sport-session-data.service';
import { SportSessionPageComponent } from './sport-session-page.component';

@Component({ template: '' })
class TestRoutePlaceholderComponent {}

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

const program: SportProgram = {
  id: 'program-1',
  userId: 'user-1',
  name: 'Bas du corps',
  description: null,
  isArchived: false,
  exercises: [],
  createdAt: '2026-12-01T12:00:00Z',
  updatedAt: '2026-12-01T12:00:00Z',
};

const session: SportSession = {
  id: 'session-1',
  userId: 'user-1',
  programId: null,
  programNameSnapshot: null,
  activityType: 'strength',
  status: 'in_progress',
  sessionDate: '2026-12-09',
  startedAt: '2026-12-09T12:00:00Z',
  endedAt: null,
  durationSeconds: null,
  distanceMeters: null,
  elevationGainMeters: null,
  stepsCount: null,
  difficulty: null,
  averageHeartRateBpm: null,
  feeling: null,
  fatigueLevel: null,
  notes: null,
  exercises: [
    {
      id: 'session-exercise-1',
      sessionId: 'session-1',
      exerciseId: exercise.id,
      exerciseNameSnapshot: exercise.name,
      measurementTypeSnapshot: 'weight_reps',
      position: 0,
      notes: null,
      discomfortNotes: null,
      sets: [
        {
          id: 'set-1',
          sessionExerciseId: 'session-exercise-1',
          setNumber: 1,
          setType: 'work',
          weightKg: 20,
          repetitions: 10,
          durationSeconds: null,
          distanceMeters: null,
          assistanceKg: null,
          rir: null,
          rpe: null,
          isCompleted: false,
          notes: null,
        },
      ],
    },
  ],
  createdAt: '2026-12-09T12:00:00Z',
  updatedAt: '2026-12-09T12:00:00Z',
};

describe('SportSessionPageComponent', () => {
  const sessionState = signal<SportSession | null>(null);
  const startSession = vi.fn(async () => session);
  const saveDraft = vi.fn((draft: SportSession) => sessionState.set(draft));
  const loadActiveSession = vi.fn(async () => null);
  const loadLatestCompletedSession = vi.fn(async () => null);
  const exerciseState = signal([exercise]);
  const programState = signal([program]);

  const configurePage = async (routeId: string, editMode = false) => {
    sessionState.set(
      routeId === 'new'
        ? null
        : editMode
          ? { ...session, status: 'completed', endedAt: '2026-12-09T13:00:00Z' }
          : session,
    );
    startSession.mockClear();
    saveDraft.mockClear();
    loadActiveSession.mockClear();
    loadLatestCompletedSession.mockClear();

    await TestBed.configureTestingModule({
      imports: [SportSessionPageComponent],
      providers: [
        provideRouter([{ path: '**', component: TestRoutePlaceholderComponent }]),
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: {
              paramMap: { get: () => (routeId === 'new' ? null : routeId) },
              routeConfig: {
                path:
                  routeId === 'new'
                    ? 'sport/session/new'
                    : editMode
                      ? 'sport/session/:id/edit'
                      : 'sport/session/:id',
              },
              url: editMode ? [{ path: 'edit' }] : [],
            },
          },
        },
        {
          provide: SportSessionDataService,
          useValue: {
            session: sessionState,
            latestCompletedSession: signal(null),
            loading: signal(false),
            syncState: signal('synced'),
            error: signal(null),
            loadSession: vi.fn(async () => true),
            loadActiveSession,
            loadLatestCompletedSession,
            startSession,
            createExerciseDraft: vi.fn(
              (item: SportExercise, sessionId: string, position: number) => ({
                id: 'new-session-exercise',
                sessionId,
                exerciseId: item.id,
                exerciseNameSnapshot: item.name,
                measurementTypeSnapshot: item.measurementType,
                position,
                notes: null,
                discomfortNotes: null,
                sets: [],
              }),
            ),
            createSetDraft: vi.fn((sessionExerciseId: string, setNumber: number, values = {}) => ({
              id: `set-${setNumber}`,
              sessionExerciseId,
              setNumber,
              setType: 'work',
              weightKg: null,
              repetitions: null,
              durationSeconds: null,
              distanceMeters: null,
              assistanceKg: null,
              rir: null,
              rpe: null,
              isCompleted: false,
              notes: null,
              ...values,
            })),
            saveDraft,
            retrySync: vi.fn(async () => true),
            getCompletedSetCount: (value: SportSession) =>
              value.exercises.reduce(
                (total, item) =>
                  total +
                  item.sets.filter((set) => set.isCompleted && set.setType === 'work').length,
                0,
              ),
          },
        },
        {
          provide: SportExerciseDataService,
          useValue: {
            exercises: exerciseState,
            loading: signal(false),
            saving: signal(false),
            error: signal(null),
            loadExercises: vi.fn(async () => true),
          },
        },
        {
          provide: SportProgramDataService,
          useValue: {
            programs: programState,
            loading: signal(false),
            saving: signal(false),
            error: signal(null),
            loadPrograms: vi.fn(async () => true),
          },
        },
      ],
    }).compileComponents();
  };

  beforeEach(() => {
    exerciseState.set([exercise]);
    programState.set([program]);
  });

  it('starts a new session from the chosen program', async () => {
    await configurePage('new');
    const fixture = TestBed.createComponent(SportSessionPageComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('h1')?.textContent).toContain('Nouvelle séance');
    expect(fixture.nativeElement.querySelector('.start-panel')).not.toBeNull();

    const programSelect = fixture.nativeElement.querySelector(
      'select[name="program"]',
    ) as HTMLSelectElement;
    programSelect.value = program.id;
    programSelect.dispatchEvent(new Event('change', { bubbles: true }));
    const dateInput = fixture.nativeElement.querySelector(
      'input[name="newSessionDate"]',
    ) as HTMLInputElement;
    dateInput.value = '2026-12-10';
    dateInput.dispatchEvent(new Event('input', { bubbles: true }));
    fixture.detectChanges();

    const startButton = [...fixture.nativeElement.querySelectorAll('button')].find((button) =>
      button.textContent.includes('Commencer ma séance avec ce programme'),
    ) as HTMLButtonElement;
    startButton.click();
    await fixture.whenStable();

    expect(startSession).toHaveBeenCalledWith('strength', program, [exercise], null, '2026-12-10');
  });

  it('shows only metadata fields relevant to the selected activity', async () => {
    await configurePage('session-1');
    sessionState.set({ ...session, activityType: 'walking' });
    const fixture = TestBed.createComponent(SportSessionPageComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    const fieldNames = [...fixture.nativeElement.querySelectorAll('.activity-grid input')].map(
      (input) => (input as HTMLInputElement).name,
    );
    expect(fieldNames).toEqual(['durationMinutes', 'distanceKm', 'stepsCount']);
  });

  it('starts the recovery timer with the program rest time after validating a work set', async () => {
    programState.set([
      {
        ...program,
        exercises: [
          {
            id: 'program-exercise-1',
            programId: program.id,
            exerciseId: exercise.id,
            position: 0,
            targetSets: 1,
            targetReps: 10,
            targetWeightKg: 20,
            targetDurationSeconds: null,
            restSeconds: 120,
            notes: null,
          },
        ],
      },
    ]);
    await configurePage('session-1');
    sessionState.set({ ...session, programId: program.id });
    const fixture = TestBed.createComponent(SportSessionPageComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    const checkbox = fixture.nativeElement.querySelector(
      '.complete-toggle input',
    ) as HTMLInputElement;
    checkbox.checked = true;
    checkbox.dispatchEvent(new Event('change', { bubbles: true }));
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('.rest-timer')?.textContent).toContain('02:00');
    expect(saveDraft).toHaveBeenCalled();
    fixture.destroy();
  });

  it('adds four identical but unvalidated sets in one action', async () => {
    await configurePage('session-1');
    const fixture = TestBed.createComponent(SportSessionPageComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('Hip thrust');
    const quickFields = fixture.nativeElement.querySelectorAll(
      '.quick-entry-fields input[type="number"]',
    ) as NodeListOf<HTMLInputElement>;
    const count = quickFields[0];
    count.value = '4';
    count.dispatchEvent(new Event('input', { bubbles: true }));
    const weight = quickFields[1];
    weight.value = '40';
    weight.dispatchEvent(new Event('input', { bubbles: true }));
    const reps = quickFields[2];
    reps.value = '12';
    reps.dispatchEvent(new Event('input', { bubbles: true }));
    await fixture.whenStable();
    fixture.detectChanges();

    const addSets = [...fixture.nativeElement.querySelectorAll('button')].find((button) =>
      button.textContent.includes('Ajouter les séries'),
    ) as HTMLButtonElement;
    addSets.click();
    fixture.detectChanges();

    const saved = saveDraft.mock.calls.at(-1)?.[0];
    expect(saved?.exercises[0].sets).toHaveLength(5);
    expect(saved?.exercises[0].sets.slice(1).map((set) => [set.weightKg, set.repetitions])).toEqual(
      [
        [40, 12],
        [40, 12],
        [40, 12],
        [40, 12],
      ],
    );
    expect(saved?.exercises[0].sets.slice(1).every((set) => !set.isCompleted)).toBe(true);
  });

  it('does not validate a set until it has the required measurements', async () => {
    const emptySetSession: SportSession = {
      ...session,
      exercises: [
        {
          ...session.exercises[0],
          sets: [
            {
              ...session.exercises[0].sets[0],
              weightKg: null,
              repetitions: null,
            },
          ],
        },
      ],
    };
    sessionState.set(emptySetSession);
    await configurePage('session-1');
    sessionState.set(emptySetSession);
    const fixture = TestBed.createComponent(SportSessionPageComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('Hip thrust');
    const checkbox = fixture.nativeElement.querySelector(
      '.complete-toggle input',
    ) as HTMLInputElement;
    checkbox.checked = true;
    checkbox.dispatchEvent(new Event('change', { bubbles: true }));
    fixture.detectChanges();

    expect(saveDraft).not.toHaveBeenCalled();
    expect(fixture.nativeElement.querySelector('.session-error')?.textContent).toContain(
      'Ajoutez au moins une valeur mesurée',
    );
  });

  it('finishes the session and excludes unvalidated sets from its summary', async () => {
    await configurePage('session-1');
    const fixture = TestBed.createComponent(SportSessionPageComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    const finishButton = [...fixture.nativeElement.querySelectorAll('button')].find((button) =>
      button.textContent.includes('Terminer la séance'),
    ) as HTMLButtonElement;
    finishButton.click();
    fixture.detectChanges();

    const confirmButton = [...fixture.nativeElement.querySelectorAll('button')].find((button) =>
      button.textContent.includes('Confirmer et terminer'),
    ) as HTMLButtonElement;
    confirmButton.click();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(sessionState()?.status).toBe('completed');
    expect(sessionState()?.durationSeconds).toBeNull();
    expect(fixture.nativeElement.querySelector('.summary-metrics')?.textContent).toContain('0');
    expect(fixture.nativeElement.querySelector('.summary-metrics')?.textContent).toContain('—');
    expect(fixture.nativeElement.querySelector('.export-hint')?.textContent).toContain(
      'téléchargez l’Excel',
    );
    expect(fixture.nativeElement.querySelector('.export-hint a')?.getAttribute('href')).toContain(
      '/sport/historique',
    );
  });

  it('allows correcting a completed session without reopening its completion flow', async () => {
    await configurePage('session-1', true);
    const fixture = TestBed.createComponent(SportSessionPageComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('h1')?.textContent).toContain('Corriger la séance');
    expect(fixture.nativeElement.querySelector('input[name="sessionDate"]')).toBeTruthy();
    expect(
      [...fixture.nativeElement.querySelectorAll('button')].some((button) =>
        button.textContent.includes('Terminer la séance'),
      ),
    ).toBe(false);
    expect(
      [...fixture.nativeElement.querySelectorAll('button')].some((button) =>
        button.textContent.includes('Enregistrer les corrections'),
      ),
    ).toBe(true);
  });
});
