import { createDemoWorkbookData } from '../data/demo-workbook-data';
import type { SportSession } from '../models/sport-session.model';
import { parseWorkbookSheets } from './xlsx-import.service';
import { buildTemplateWorkbookSheets, buildWorkbookSheets } from './xlsx-export.service';

const sportSession: SportSession = {
  id: 'sport-session-1',
  userId: 'user-1',
  programId: 'program-1',
  programNameSnapshot: 'Bas du corps',
  activityType: 'strength',
  status: 'completed',
  sessionDate: '2026-12-18',
  startedAt: '2026-12-18T10:00:00.000Z',
  endedAt: '2026-12-18T11:00:00.000Z',
  durationSeconds: 3600,
  distanceMeters: null,
  elevationGainMeters: null,
  stepsCount: null,
  difficulty: 4,
  averageHeartRateBpm: 120,
  feeling: 'Bonne énergie',
  fatigueLevel: 2,
  notes: 'Bonne séance',
  exercises: [
    {
      id: 'session-exercise-1',
      sessionId: 'sport-session-1',
      exerciseId: 'exercise-1',
      exerciseNameSnapshot: 'Hip thrust',
      measurementTypeSnapshot: 'weight_reps',
      position: 0,
      notes: 'Amplitude contrôlée',
      discomfortNotes: null,
      sets: [
        {
          id: 'set-1',
          sessionExerciseId: 'session-exercise-1',
          setNumber: 1,
          setType: 'work',
          weightKg: 40,
          repetitions: 10,
          durationSeconds: null,
          distanceMeters: null,
          assistanceKg: null,
          rir: 2,
          rpe: 8,
          isCompleted: true,
          notes: null,
        },
        {
          id: 'set-2',
          sessionExerciseId: 'session-exercise-1',
          setNumber: 2,
          setType: 'work',
          weightKg: 42,
          repetitions: 8,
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
  createdAt: '2026-12-18T10:00:00.000Z',
  updatedAt: '2026-12-18T11:00:00.000Z',
};

describe('buildWorkbookSheets', () => {
  it('exports the six importable sheets and preserves the tracked fields', () => {
    const data = createDemoWorkbookData();
    const plan = data.mealPlans[0];
    plan.breakfast.status = 'respected';
    plan.lunch.status = 'not-respected';
    plan.dinner.status = 'replaced';
    plan.notes = 'Dîner remplacé par une salade.';
    data.dailyLogs[0].weightKg = 72.4;
    data.dailyLogs[0].waterGlasses = 7;
    data.dailyLogs[0].snacksConsumed = 'Cappuccino';
    data.shoppingItems.push({
      id: 'item-1',
      weekId: data.week.id,
      category: 'Fruits',
      name: 'Pommes',
      quantity: '3 pièces',
      isPurchased: true,
      note: null,
    });

    data.portionGuides.push({
      id: 'portion-1',
      food: 'Riz',
      portion: '60 g',
      note: 'Poids cru',
    });
    data.readingItems.push({
      id: 'reading-1',
      title: 'Repère',
      category: 'Conseils',
      content: 'Boire régulièrement.',
    });
    data.recipes.push({
      id: 'recipe-1',
      profileId: 'local-profile',
      name: 'Porridge maison',
      description: '',
      ingredients: 'Flocons d’avoine, lait végétal.',
      instructions: 'Mélanger.',
      baseServings: 1,
      preparationMinutes: 10,
      plannedOn: plan.plannedOn,
      mealPeriod: 'breakfast',
      imageUrl: null,
    });
    plan.breakfast.recipeId = 'recipe-1';
    data.dailyLogs.push({
      ...data.dailyLogs[0],
      id: 'historical-log',
      loggedOn: '2024-01-01',
      weightKg: 80.2,
    });
    data.mealPlans.push({
      ...plan,
      id: 'historical-plan',
      weekId: 'previous-week',
      plannedOn: '2024-01-01',
      dayLabel: 'Lundi 1',
    });

    const sheets = buildWorkbookSheets(data);
    expect(sheets.map((sheet) => sheet.sheet)).toEqual([
      'Planning semaine',
      'Repères portions',
      'Liste de courses',
      'Suivi quotidien',
      'À lire',
      'recettes',
    ]);

    const imported = parseWorkbookSheets(
      sheets as Parameters<typeof parseWorkbookSheets>[0],
      'tempo-export.xlsx',
    );
    expect(imported.mealPlans[0]).toMatchObject({
      breakfast: { status: 'respected' },
      lunch: { status: 'not-respected' },
      dinner: { status: 'replaced' },
      notes: 'Dîner remplacé par une salade.',
    });
    expect(
      imported.mealPlans.find((mealPlan) => mealPlan.plannedOn === '2024-01-01'),
    ).toMatchObject({
      breakfast: { description: plan.breakfast.description },
    });
    expect(imported.dailyLogs.find((log) => log.loggedOn === '2024-01-01')).toMatchObject({
      weightKg: 80.2,
    });
    expect(
      imported.dailyLogs.find((log) => log.loggedOn === data.dailyLogs[0].loggedOn),
    ).toMatchObject({ weightKg: 72.4, waterGlasses: 7, snacksConsumed: 'Cappuccino' });
    expect(imported.shoppingItems[0]).toMatchObject({ name: 'Pommes', isPurchased: true });
    expect(imported.portionGuides[0]).toMatchObject({ food: 'Riz', portion: '60 g' });
    expect(imported.readingItems[0].content).toBe('Boire régulièrement.');
    expect(imported.recipes[0]).toMatchObject({
      id: `recipe-${plan.plannedOn}-breakfast`,
      name: 'Porridge maison',
      ingredients: 'Flocons d’avoine, lait végétal.',
      plannedOn: plan.plannedOn,
      mealPeriod: 'breakfast',
      imageUrl: null,
    });
    expect(
      imported.mealPlans.find((mealPlan) => mealPlan.plannedOn === plan.plannedOn)?.breakfast
        .recipeId,
    ).toBe(imported.recipes[0].id);
  });

  it('exports periods that cross a month boundary in an importable format', () => {
    const data = createDemoWorkbookData();
    data.week.startsOn = '2026-12-28';
    data.week.endsOn = '2027-01-03';
    data.week.title = 'Planning personnalisé';
    data.mealPlans = [];
    data.dailyLogs = [];

    const sheets = buildWorkbookSheets(data);
    expect(sheets[4].data[0][0]).toContain('semaine du 28 décembre 2026 au 3 janvier 2027');
    expect(() =>
      parseWorkbookSheets(sheets as Parameters<typeof parseWorkbookSheets>[0], 'tempo-export.xlsx'),
    ).not.toThrow();
  });

  it('appends optional sport sheets without changing the existing food sheets', () => {
    const foodSheets = buildWorkbookSheets(createDemoWorkbookData());
    const sheets = buildWorkbookSheets(createDemoWorkbookData(), [sportSession]);

    expect(sheets.slice(0, 6)).toEqual(foodSheets);
    expect(sheets.slice(6).map((sheet) => sheet.sheet)).toEqual([
      'Séances sportives',
      'Performances sportives',
    ]);
    expect(sheets[6].data[1]).toEqual([
      'sport-session-1',
      '2026-12-18',
      'Musculation',
      'Bas du corps',
      60,
      null,
      'Bonne énergie',
      'Bonne séance',
    ]);
    expect(sheets[7].data[1]).toEqual([
      'sport-session-1',
      'session-exercise-1',
      '2026-12-18',
      'Hip thrust',
      'Charge et répétitions',
      1,
      'Travail',
      40,
      10,
      null,
      null,
      2,
      8,
      'Exercice : Amplitude contrôlée',
    ]);
    expect(sheets[7].data).toHaveLength(2);

    const foodImport = parseWorkbookSheets(
      foodSheets as Parameters<typeof parseWorkbookSheets>[0],
      'tempo-export.xlsx',
      '2026-12-19T00:00:00.000Z',
    );
    const imported = parseWorkbookSheets(
      sheets as Parameters<typeof parseWorkbookSheets>[0],
      'tempo-export.xlsx',
      '2026-12-19T00:00:00.000Z',
    );
    expect(imported).toEqual(foodImport);
  });

  it('keeps distinct ids for same-day sessions and repeated exercise occurrences', () => {
    const repeatedExercise = {
      ...sportSession.exercises[0],
      id: 'session-exercise-2',
      sessionId: 'sport-session-2',
      sets: sportSession.exercises[0].sets.map((set) => ({
        ...set,
        id: `repeat-${set.id}`,
        sessionExerciseId: 'session-exercise-2',
      })),
    };
    const secondSession: SportSession = {
      ...sportSession,
      id: 'sport-session-2',
      durationSeconds: 90,
      distanceMeters: 1500,
      exercises: [...sportSession.exercises, repeatedExercise],
    };
    const sheets = buildWorkbookSheets(createDemoWorkbookData(), [sportSession, secondSession]);

    expect(sheets[6].data.slice(1).map((row) => row.slice(0, 2))).toEqual([
      ['sport-session-1', '2026-12-18'],
      ['sport-session-2', '2026-12-18'],
    ]);
    expect(sheets[6].data[2].slice(4, 6)).toEqual([1.5, 1.5]);
    expect(sheets[7].data.slice(1).map((row) => row.slice(0, 3))).toEqual([
      ['sport-session-1', 'session-exercise-1', '2026-12-18'],
      ['sport-session-2', 'session-exercise-1', '2026-12-18'],
      ['sport-session-2', 'session-exercise-2', '2026-12-18'],
    ]);
  });
});

describe('buildTemplateWorkbookSheets', () => {
  it('creates a blank, importable week starting on the current or next Monday', () => {
    const sheets = buildTemplateWorkbookSheets(new Date(2026, 11, 6));
    const planning = sheets.find((sheet) => sheet.sheet === 'Planning semaine');
    const dailyTracking = sheets.find((sheet) => sheet.sheet === 'Suivi quotidien');

    expect(sheets.map((sheet) => sheet.sheet)).toEqual([
      'Planning semaine',
      'Repères portions',
      'Liste de courses',
      'Suivi quotidien',
      'À lire',
      'recettes',
    ]);
    expect(planning?.data).toHaveLength(8);
    expect(dailyTracking?.data).toHaveLength(8);
    expect(sheets.some((sheet) => sheet.sheet === 'Contexte IA')).toBe(false);

    const imported = parseWorkbookSheets(
      sheets as Parameters<typeof parseWorkbookSheets>[0],
      'tempo-modele.xlsx',
    );
    expect(imported.week.startsOn).toBe('2026-12-07');
    expect(imported.week.endsOn).toBe('2026-12-13');
    expect(imported.mealPlans).toHaveLength(7);
    expect(imported.dailyLogs).toHaveLength(7);
    expect(imported.mealPlans.every((plan) => !plan.breakfast.description)).toBe(true);
  });

  it('adds personal details to a separate sheet only when a profile is supplied', () => {
    const sheets = buildTemplateWorkbookSheets(new Date(2026, 11, 6), {
      ageYears: 32,
      heightCm: null,
      weightKg: 68.5,
      goals: ['Manger plus sainement'],
      customGoal: '',
    });
    const context = sheets.find((sheet) => sheet.sheet === 'Contexte IA');

    expect(context?.data).toEqual([
      ['Information personnelle partagée avec l’IA', 'Valeur'],
      ['Âge (ans)', 32],
      ['Poids actuel (kg)', 68.5],
      ['Objectif(s)', 'Manger plus sainement'],
    ]);
    expect(() =>
      parseWorkbookSheets(sheets as Parameters<typeof parseWorkbookSheets>[0], 'tempo-modele.xlsx'),
    ).not.toThrow();
  });
});
