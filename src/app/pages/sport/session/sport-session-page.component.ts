import { DatePipe, DecimalPipe } from '@angular/common';
import { Component, computed, inject, OnDestroy, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import type { SportExercise } from '../../../core/models/sport-exercise.model';
import type { SportProgram } from '../../../core/models/sport-program.model';
import type {
  SportActivityType,
  SportSession,
  SportSessionExercise,
  SportSessionSet,
  SportSetType,
} from '../../../core/models/sport-session.model';
import { SportExerciseDataService } from '../../../core/services/sport-exercise-data.service';
import { SportProgramDataService } from '../../../core/services/sport-program-data.service';
import { SportSessionDataService } from '../../../core/services/sport-session-data.service';

type SessionNumericField =
  | 'durationSeconds'
  | 'distanceMeters'
  | 'elevationGainMeters'
  | 'stepsCount'
  | 'difficulty'
  | 'averageHeartRateBpm'
  | 'fatigueLevel';
type ActivitySessionField = Exclude<SessionNumericField, 'fatigueLevel'>;
type SetNumericField =
  | 'weightKg'
  | 'repetitions'
  | 'durationSeconds'
  | 'distanceMeters'
  | 'assistanceKg'
  | 'rir'
  | 'rpe';
type QuickField = 'count' | 'weightKg' | 'repetitions' | 'durationSeconds' | 'distanceMeters';

interface QuickInput {
  count: number;
  weightKg: number | null;
  repetitions: number | null;
  durationSeconds: number | null;
  distanceMeters: number | null;
}

const activityOptions: Array<{ value: SportActivityType; label: string }> = [
  { value: 'strength', label: 'Musculation' },
  { value: 'walking', label: 'Marche' },
  { value: 'hiking', label: 'Randonnée' },
  { value: 'cycling', label: 'Vélo' },
  { value: 'running', label: 'Course à pied' },
  { value: 'yoga', label: 'Yoga' },
  { value: 'climbing', label: 'Escalade' },
  { value: 'swimming', label: 'Natation' },
  { value: 'other', label: 'Autre activité' },
];

const activityFields: Record<Exclude<SportActivityType, 'strength'>, ActivitySessionField[]> = {
  walking: ['durationSeconds', 'distanceMeters', 'stepsCount'],
  hiking: [
    'durationSeconds',
    'distanceMeters',
    'elevationGainMeters',
    'stepsCount',
    'difficulty',
    'averageHeartRateBpm',
  ],
  cycling: [
    'durationSeconds',
    'distanceMeters',
    'elevationGainMeters',
    'difficulty',
    'averageHeartRateBpm',
  ],
  running: ['durationSeconds', 'distanceMeters', 'difficulty', 'averageHeartRateBpm'],
  yoga: ['durationSeconds', 'difficulty'],
  climbing: ['durationSeconds', 'difficulty'],
  swimming: ['durationSeconds', 'distanceMeters'],
  other: [
    'durationSeconds',
    'distanceMeters',
    'elevationGainMeters',
    'stepsCount',
    'difficulty',
    'averageHeartRateBpm',
  ],
};

const isActivityType = (value: string): value is SportActivityType =>
  activityOptions.some((activity) => activity.value === value);

const localDateString = (date: Date): string =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;

const syncLabels = {
  idle: 'Prêt',
  local: 'Brouillon enregistré sur cet appareil',
  pending: 'Synchronisation en attente',
  saving: 'Synchronisation…',
  synced: 'Synchronisé',
  offline: 'Hors ligne · brouillon conservé sur cet appareil',
  error: 'Synchronisation à réessayer',
} as const;

@Component({
  imports: [DatePipe, DecimalPipe, FormsModule, RouterLink],
  selector: 'app-sport-session-page',
  styleUrl: './sport-session-page.component.scss',
  templateUrl: './sport-session-page.component.html',
})
export class SportSessionPageComponent implements OnInit, OnDestroy {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);

  protected readonly sessions = inject(SportSessionDataService);
  protected readonly exercises = inject(SportExerciseDataService);
  protected readonly programs = inject(SportProgramDataService);
  protected readonly activityOptions = activityOptions;
  protected readonly setupMode = this.route.snapshot.routeConfig?.path === 'sport/session/new';
  protected readonly editMode = this.route.snapshot.url.some((segment) => segment.path === 'edit');
  protected readonly maxSessionDate = localDateString(new Date());
  protected readonly selectedActivity = signal<SportActivityType>('strength');
  protected readonly selectedProgramId = signal('');
  protected readonly selectedSessionDate = signal(localDateString(new Date()));
  protected readonly existingActiveSession = signal<SportSession | null>(null);
  protected readonly lastSession = signal<SportSession | null>(null);
  protected readonly setupCheckFailed = signal(false);
  protected readonly selectedExerciseId = signal('');
  protected readonly quickInputs = signal<Record<string, QuickInput>>({});
  protected readonly finishPanelOpen = signal(false);
  protected readonly finishDurationMinutes = signal<number | null>(null);
  protected readonly formError = signal<string | null>(null);
  protected readonly restTimerEndsAt = signal<number | null>(null);
  protected readonly restTimerDurationSeconds = signal(90);
  protected readonly timerNow = signal(Date.now());
  protected readonly restTimerRemainingSeconds = computed(() => {
    const endsAt = this.restTimerEndsAt();
    return endsAt === null ? 0 : Math.max(0, Math.ceil((endsAt - this.timerNow()) / 1000));
  });
  private timerInterval: ReturnType<typeof setInterval> | null = null;
  protected readonly visibleExercises = computed(() =>
    this.exercises.exercises().filter((exercise) => !exercise.isArchived),
  );
  protected readonly activeSession = computed(() => {
    const session = this.sessions.session();
    return session &&
      session.status !== 'cancelled' &&
      (session.status !== 'completed' || this.editMode)
      ? session
      : null;
  });
  protected readonly isStrengthSession = computed(
    () => this.sessions.session()?.activityType === 'strength',
  );

  ngOnInit(): void {
    void this.programs.loadPrograms();
    void this.exercises.loadExercises(true);
    const sessionId = this.route.snapshot.paramMap.get('id');
    if (sessionId && sessionId !== 'new') {
      void this.loadSession(sessionId);
    } else {
      void this.loadSetup();
    }
  }

  ngOnDestroy(): void {
    this.clearTimerInterval();
  }

  protected programOptions(): SportProgram[] {
    return this.programs.programs().filter((program) => !program.isArchived);
  }

  protected sessionDate(date: string): Date {
    return new Date(`${date}T12:00:00`);
  }

  protected exerciseCount(session: SportSession): number {
    return session.exercises.filter((exercise) =>
      exercise.sets.some((set) => set.isCompleted && set.setType === 'work'),
    ).length;
  }

  protected completedSetCount(session: SportSession): number {
    return this.sessions.getCompletedSetCount(session);
  }

  protected syncLabel(): string {
    return syncLabels[this.sessions.syncState()];
  }

  protected startFromProgram(): void {
    if (this.setupCheckFailed() || this.existingActiveSession()) {
      return;
    }
    const program = this.programs.programs().find((item) => item.id === this.selectedProgramId());
    if (!program) {
      this.formError.set('Choisissez un programme disponible.');
      return;
    }
    void this.begin(program, null);
  }

  protected startFreeSession(): void {
    if (this.setupCheckFailed() || this.existingActiveSession()) {
      return;
    }
    void this.begin(null, null);
  }

  protected repeatLastSession(): void {
    const previous = this.lastSession();
    if (previous && !this.setupCheckFailed() && !this.existingActiveSession()) {
      void this.begin(null, previous);
    }
  }

  protected retrySetup(): void {
    this.setupCheckFailed.set(false);
    void this.loadSetup();
  }

  protected async retrySync(): Promise<void> {
    await this.sessions.retrySync();
  }

  protected async saveHistoricalEdits(session: SportSession): Promise<void> {
    await this.sessions.retrySync();
    await this.router.navigate(['/sport/session', session.id]);
  }

  protected async duplicateSession(session: SportSession): Promise<void> {
    const duplicated = await this.sessions.duplicateSession(session.id);
    if (duplicated) {
      await this.router.navigate(['/sport/session', duplicated.id]);
    }
  }

  protected updateSessionText(field: 'feeling' | 'notes', value: string): void {
    this.updateSession({ [field]: value || null });
  }

  protected updateSessionDate(value: string): void {
    const date = new Date(`${value}T12:00:00`);
    if (
      /^\d{4}-\d{2}-\d{2}$/.test(value) &&
      !Number.isNaN(date.getTime()) &&
      localDateString(date) === value &&
      value <= this.maxSessionDate
    ) {
      this.updateSession({ sessionDate: value });
    }
  }

  protected updateSessionNumber(field: SessionNumericField, value: string | number | null): void {
    const number = value === '' || value === null ? null : Number(value);
    if (number !== null && (!Number.isFinite(number) || number < 0)) {
      return;
    }
    if (
      number !== null &&
      [
        'durationSeconds',
        'elevationGainMeters',
        'stepsCount',
        'difficulty',
        'averageHeartRateBpm',
        'fatigueLevel',
      ].includes(field) &&
      !Number.isInteger(number)
    ) {
      return;
    }
    if (
      (field === 'difficulty' && number !== null && (number < 1 || number > 10)) ||
      (field === 'averageHeartRateBpm' && number !== null && (number < 1 || number > 250)) ||
      (field === 'fatigueLevel' && number !== null && (number < 1 || number > 5))
    ) {
      return;
    }
    this.updateSession({ [field]: number });
  }

  protected selectActivity(value: string): void {
    if (isActivityType(value)) {
      this.selectedActivity.set(value);
    }
  }

  protected updateSelectedSessionDate(value: string): void {
    const date = new Date(`${value}T12:00:00`);
    if (
      /^\d{4}-\d{2}-\d{2}$/.test(value) &&
      !Number.isNaN(date.getTime()) &&
      localDateString(date) === value &&
      value <= this.maxSessionDate
    ) {
      this.selectedSessionDate.set(value);
    }
  }

  protected activityFieldVisible(field: ActivitySessionField): boolean {
    const activityType = this.activeSession()?.activityType;
    return (
      activityType !== undefined &&
      activityType !== 'strength' &&
      activityFields[activityType].includes(field)
    );
  }

  protected formatTimer(seconds: number): string {
    const minutes = Math.floor(seconds / 60);
    return `${String(minutes).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;
  }

  protected updateRestTimerDuration(value: string | number | null): void {
    const seconds = value === '' || value === null ? null : Number(value);
    if (seconds !== null && Number.isInteger(seconds) && seconds >= 15 && seconds <= 900) {
      this.restTimerDurationSeconds.set(seconds);
    }
  }

  protected startRestTimer(seconds = this.restTimerDurationSeconds()): void {
    const duration = Math.max(15, Math.min(900, Math.trunc(seconds)));
    this.restTimerDurationSeconds.set(duration);
    this.restTimerEndsAt.set(Date.now() + duration * 1000);
    this.startTimerInterval();
  }

  protected adjustRestTimer(seconds: number): void {
    const endsAt = this.restTimerEndsAt();
    if (endsAt === null) {
      this.updateRestTimerDuration(this.restTimerDurationSeconds() + seconds);
      return;
    }
    const adjustedEnd = Math.min(endsAt + seconds * 1000, Date.now() + 900_000);
    if (adjustedEnd <= Date.now()) {
      if (seconds > 0) {
        this.startRestTimer(seconds);
      } else {
        this.stopRestTimer();
      }
      return;
    }
    this.restTimerEndsAt.set(adjustedEnd);
    this.restTimerDurationSeconds.set(Math.min(900, Math.ceil((adjustedEnd - Date.now()) / 1000)));
    this.timerNow.set(Date.now());
  }

  protected stopRestTimer(): void {
    this.restTimerEndsAt.set(null);
    this.timerNow.set(Date.now());
    this.clearTimerInterval();
  }

  protected activityLabelLowercase(type: SportActivityType): string {
    return this.activityLabel(type).toLocaleLowerCase();
  }

  protected updateDurationMinutes(value: string | number | null): void {
    const minutes = value === '' || value === null ? null : Number(value);
    if (minutes !== null && (!Number.isFinite(minutes) || minutes < 0)) {
      return;
    }
    this.updateSessionNumber('durationSeconds', minutes === null ? null : Math.round(minutes * 60));
  }

  protected updateDistanceKm(value: string | number | null): void {
    const distance = value === '' || value === null ? null : Number(value);
    if (distance !== null && (!Number.isFinite(distance) || distance < 0)) {
      return;
    }
    this.updateSession({ distanceMeters: distance === null ? null : distance * 1000 });
  }

  protected updateFinishDuration(value: string | number | null): void {
    const minutes = value === '' || value === null ? null : Number(value);
    if (minutes === null || (Number.isFinite(minutes) && minutes >= 0)) {
      this.finishDurationMinutes.set(minutes);
    }
  }

  protected setSelectedExercise(exerciseId: string): void {
    this.selectedExerciseId.set(exerciseId);
  }

  protected addExercise(): void {
    const session = this.activeSession();
    const exercise = this.visibleExercises().find((item) => item.id === this.selectedExerciseId());
    if (!session || !exercise) {
      return;
    }
    const added = this.sessions.createExerciseDraft(exercise, session.id, session.exercises.length);
    this.updateSession({ exercises: [...session.exercises, added] });
  }

  protected removeExercise(exercise: SportSessionExercise): void {
    const session = this.activeSession();
    if (
      !session ||
      !window.confirm(`Retirer « ${exercise.exerciseNameSnapshot} » de la séance ?`)
    ) {
      return;
    }
    this.updateSession({
      exercises: this.reorderExercises(session.exercises.filter((item) => item.id !== exercise.id)),
    });
  }

  protected moveExercise(exerciseId: string, offset: -1 | 1): void {
    const session = this.activeSession();
    if (!session) {
      return;
    }
    const currentIndex = session.exercises.findIndex((item) => item.id === exerciseId);
    const destination = currentIndex + offset;
    if (currentIndex < 0 || destination < 0 || destination >= session.exercises.length) {
      return;
    }
    const reordered = [...session.exercises];
    [reordered[currentIndex], reordered[destination]] = [
      reordered[destination],
      reordered[currentIndex],
    ];
    this.updateSession({ exercises: this.reorderExercises(reordered) });
  }

  protected updateExerciseText(
    exerciseId: string,
    field: 'notes' | 'discomfortNotes',
    value: string,
  ): void {
    this.updateExercise(exerciseId, (exercise) => ({
      ...exercise,
      [field]: value || null,
    }));
  }

  protected quickInput(exercise: SportSessionExercise): QuickInput {
    return (
      this.quickInputs()[exercise.id] ?? {
        count: exercise.sets.length === 0 ? 4 : 1,
        weightKg: exercise.sets[0]?.weightKg ?? null,
        repetitions: exercise.sets[0]?.repetitions ?? null,
        durationSeconds: exercise.sets[0]?.durationSeconds ?? null,
        distanceMeters: exercise.sets[0]?.distanceMeters ?? null,
      }
    );
  }

  protected updateQuickInput(
    exercise: SportSessionExercise,
    field: QuickField,
    value: string | number | null,
  ): void {
    const current = this.quickInput(exercise);
    const parsed = value === '' || value === null ? null : Number(value);
    if (parsed !== null && (!Number.isFinite(parsed) || parsed < 0)) {
      return;
    }
    const next = {
      ...current,
      [field]: field === 'count' ? Math.max(1, Math.min(20, parsed ?? 1)) : parsed,
    };
    this.quickInputs.update((inputs) => ({ ...inputs, [exercise.id]: next }));
  }

  protected addQuickSets(exercise: SportSessionExercise): void {
    const input = this.quickInput(exercise);
    const count = Math.max(1, Math.min(20, Math.trunc(input.count)));
    const currentNumber = Math.max(0, ...exercise.sets.map((set) => set.setNumber));
    const sets = Array.from({ length: count }, (_, index) =>
      this.sessions.createSetDraft(exercise.id, currentNumber + index + 1, {
        weightKg: input.weightKg,
        repetitions: input.repetitions,
        durationSeconds: input.durationSeconds,
        distanceMeters: input.distanceMeters,
      }),
    );
    this.updateExercise(exercise.id, (item) => ({
      ...item,
      sets: [...item.sets, ...sets],
    }));
  }

  protected addSet(exercise: SportSessionExercise): void {
    const nextNumber = Math.max(0, ...exercise.sets.map((set) => set.setNumber)) + 1;
    const set = this.sessions.createSetDraft(exercise.id, nextNumber);
    this.updateExercise(exercise.id, (item) => ({ ...item, sets: [...item.sets, set] }));
  }

  protected duplicateSet(exercise: SportSessionExercise, source: SportSessionSet): void {
    const nextNumber = Math.max(0, ...exercise.sets.map((set) => set.setNumber)) + 1;
    const copy = this.sessions.createSetDraft(exercise.id, nextNumber, source);
    this.updateExercise(exercise.id, (item) => ({ ...item, sets: [...item.sets, copy] }));
  }

  protected removeSet(exercise: SportSessionExercise, set: SportSessionSet): void {
    if (!window.confirm(`Supprimer la série ${set.setNumber} ?`)) {
      return;
    }
    this.updateExercise(exercise.id, (item) =>
      this.reorderSets({
        ...item,
        sets: item.sets.filter((entry) => entry.id !== set.id),
      }),
    );
  }

  protected updateSetNumber(
    exerciseId: string,
    setId: string,
    field: SetNumericField,
    value: string | number | null,
  ): void {
    const number = value === '' || value === null ? null : Number(value);
    if (number !== null && (!Number.isFinite(number) || number < 0)) {
      return;
    }
    if (
      number !== null &&
      ['repetitions', 'durationSeconds', 'rir'].includes(field) &&
      !Number.isInteger(number)
    ) {
      return;
    }
    if (
      (field === 'rir' && number !== null && number > 10) ||
      (field === 'rpe' && number !== null && number > 10)
    ) {
      return;
    }
    this.updateExercise(exerciseId, (exercise) => ({
      ...exercise,
      sets: exercise.sets.map((set) => (set.id === setId ? { ...set, [field]: number } : set)),
    }));
  }

  protected updateSetType(exerciseId: string, setId: string, setType: SportSetType): void {
    if (!['warmup', 'work', 'other'].includes(setType)) {
      return;
    }
    this.updateExercise(exerciseId, (exercise) => ({
      ...exercise,
      sets: exercise.sets.map((set) => (set.id === setId ? { ...set, setType } : set)),
    }));
  }

  protected updateSetNotes(exerciseId: string, setId: string, notes: string): void {
    this.updateExercise(exerciseId, (exercise) => ({
      ...exercise,
      sets: exercise.sets.map((set) => (set.id === setId ? { ...set, notes: notes || null } : set)),
    }));
  }

  protected toggleSetCompleted(
    exercise: SportSessionExercise,
    set: SportSessionSet,
    completed: boolean,
  ): void {
    if (completed && !this.hasMeasurement(exercise, set)) {
      this.formError.set('Ajoutez au moins une valeur mesurée avant de valider la série.');
      return;
    }
    this.formError.set(null);
    this.updateExercise(exercise.id, (item) => ({
      ...item,
      sets: item.sets.map((entry) =>
        entry.id === set.id ? { ...entry, isCompleted: completed } : entry,
      ),
    }));
    if (completed && set.setType === 'work' && this.activeSession()?.status === 'in_progress') {
      this.startRestTimer(this.exerciseRestSeconds(exercise));
    }
  }

  protected openFinishPanel(): void {
    const session = this.activeSession();
    if (!session) {
      return;
    }
    const isHistoricalSession = session.sessionDate < localDateString(new Date());
    const elapsed = session.startedAt
      ? Math.max(0, Math.floor((Date.now() - new Date(session.startedAt).getTime()) / 60_000))
      : 0;
    this.finishDurationMinutes.set(
      session.durationSeconds === null
        ? isHistoricalSession
          ? null
          : elapsed
        : Math.round(session.durationSeconds / 60),
    );
    this.finishPanelOpen.set(true);
  }

  protected async finishSession(): Promise<void> {
    const session = this.activeSession();
    if (!session) {
      return;
    }
    const now = new Date();
    const enteredMinutes = this.finishDurationMinutes();
    const elapsedSeconds = session.startedAt
      ? Math.max(0, Math.floor((now.getTime() - new Date(session.startedAt).getTime()) / 1000))
      : 0;
    const completed: SportSession = {
      ...session,
      status: 'completed',
      endedAt: now.toISOString(),
      durationSeconds:
        enteredMinutes === null
          ? session.sessionDate < localDateString(now)
            ? null
            : elapsedSeconds
          : Math.max(0, Math.round(enteredMinutes * 60)),
    };
    this.sessions.saveDraft(completed);
    await this.sessions.retrySync();
    this.finishPanelOpen.set(false);
  }

  protected async cancelSession(): Promise<void> {
    const session = this.activeSession();
    if (
      !session ||
      !window.confirm('Annuler cette séance ? Elle ne sera pas comptée comme réalisée.')
    ) {
      return;
    }
    const cancelled: SportSession = {
      ...session,
      status: 'cancelled',
      endedAt: new Date().toISOString(),
    };
    this.sessions.saveDraft(cancelled);
    await this.sessions.retrySync();
    await this.router.navigate(['/sport']);
  }

  protected activityLabel(type: SportActivityType): string {
    return activityOptions.find((option) => option.value === type)?.label ?? 'Autre activité';
  }

  private async loadSetup(): Promise<void> {
    this.setupCheckFailed.set(false);
    const active = await this.sessions.loadActiveSession();
    this.existingActiveSession.set(active);
    if (!active && this.sessions.error()) {
      this.setupCheckFailed.set(true);
      return;
    }
    if (active) {
      return;
    }

    const latest = await this.sessions.loadLatestCompletedSession();
    this.lastSession.set(latest);
    if (!active && this.programOptions().length > 0) {
      this.selectedProgramId.set(this.programOptions()[0].id);
    }
  }

  private async loadSession(sessionId: string): Promise<void> {
    await this.sessions.loadSession(sessionId);
  }

  private async begin(
    program: SportProgram | null,
    previousSession: SportSession | null,
  ): Promise<void> {
    if (this.existingActiveSession() || this.setupCheckFailed()) {
      return;
    }
    this.formError.set(null);
    const session = await this.sessions.startSession(
      previousSession?.activityType ?? (program ? 'strength' : this.selectedActivity()),
      program,
      this.exercises.exercises(),
      previousSession,
      this.selectedSessionDate(),
    );
    if (session) {
      await this.router.navigate(['/sport/session', session.id]);
    } else {
      this.formError.set(this.sessions.error());
    }
  }

  private updateSession(patch: Partial<SportSession>): void {
    const session = this.activeSession();
    if (session) {
      this.sessions.saveDraft({ ...session, ...patch });
    }
  }

  private updateExercise(
    exerciseId: string,
    update: (exercise: SportSessionExercise) => SportSessionExercise,
  ): void {
    const session = this.activeSession();
    if (!session) {
      return;
    }
    this.updateSession({
      exercises: session.exercises.map((exercise) =>
        exercise.id === exerciseId ? update(exercise) : exercise,
      ),
    });
  }

  private reorderExercises(exercises: SportSessionExercise[]): SportSessionExercise[] {
    return exercises.map((exercise, position) => ({ ...exercise, position }));
  }

  private reorderSets(exercise: SportSessionExercise): SportSessionExercise {
    return {
      ...exercise,
      sets: exercise.sets.map((set, index) => ({ ...set, setNumber: index + 1 })),
    };
  }

  private exerciseRestSeconds(exercise: SportSessionExercise): number {
    const session = this.activeSession();
    const program = session?.programId
      ? this.programs.programs().find((item) => item.id === session.programId)
      : undefined;
    return (
      program?.exercises.find((item) => item.exerciseId === exercise.exerciseId)?.restSeconds ?? 90
    );
  }

  private startTimerInterval(): void {
    this.clearTimerInterval();
    this.timerNow.set(Date.now());
    this.timerInterval = setInterval(() => {
      const now = Date.now();
      this.timerNow.set(now);
      const endsAt = this.restTimerEndsAt();
      if (endsAt !== null && now >= endsAt) {
        this.clearTimerInterval();
      }
    }, 1000);
  }

  private clearTimerInterval(): void {
    if (this.timerInterval !== null) {
      clearInterval(this.timerInterval);
      this.timerInterval = null;
    }
  }

  private hasMeasurement(exercise: SportSessionExercise, set: SportSessionSet): boolean {
    switch (exercise.measurementTypeSnapshot) {
      case 'weight_reps':
        return set.weightKg !== null && set.repetitions !== null;
      case 'bodyweight_reps':
        return set.repetitions !== null;
      case 'duration':
        return set.durationSeconds !== null;
      case 'distance_duration':
        return set.distanceMeters !== null && set.durationSeconds !== null;
      case 'assistance_reps':
        return set.repetitions !== null;
      case 'other':
        return Boolean(set.notes?.trim());
    }
  }
}
