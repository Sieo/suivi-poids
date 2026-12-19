import { Injectable } from '@angular/core';
import { MealPeriod, MealStatus, OnboardingProfile, WorkbookData } from '../models';
import type {
  SportActivityType,
  SportMeasurementType,
  SportSession,
  SportSetType,
} from '../models';

type ExportCell = string | number | boolean | null;
type ExportSheet = { sheet: string; data: ExportCell[][] };
type TemplateProfile = Pick<
  OnboardingProfile,
  'ageYears' | 'heightCm' | 'weightKg' | 'goals' | 'customGoal'
>;

const isoDate = (date: Date): string =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;

const fullDateLabel = (isoDate: string): string => {
  const date = new Date(`${isoDate}T00:00:00`);
  const label = new Intl.DateTimeFormat('fr-FR', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(date);
  return `${label.charAt(0).toLocaleUpperCase('fr-FR')}${label.slice(1)}`;
};

const mealStatusCell = (status: MealStatus): string =>
  status === 'respected'
    ? '☑'
    : status === 'not-respected'
      ? '☐'
      : status === 'replaced'
        ? 'Remplacé'
        : '';

const mealPeriodLabel = (period: MealPeriod): string => {
  switch (period) {
    case 'breakfast':
      return 'Petit-déjeuner';
    case 'lunch':
      return 'Déjeuner';
    case 'dinner':
      return 'Dîner';
    default:
      return '';
  }
};

const activityLabel = (activity: SportActivityType): string => {
  const labels: Record<SportActivityType, string> = {
    strength: 'Musculation',
    walking: 'Marche',
    hiking: 'Randonnée',
    cycling: 'Vélo',
    running: 'Course à pied',
    yoga: 'Yoga',
    climbing: 'Escalade',
    swimming: 'Natation',
    other: 'Autre activité',
  };
  return labels[activity];
};

const measurementLabel = (measurement: SportMeasurementType): string => {
  const labels: Record<SportMeasurementType, string> = {
    weight_reps: 'Charge et répétitions',
    bodyweight_reps: 'Poids du corps et répétitions',
    duration: 'Durée',
    distance_duration: 'Distance et durée',
    assistance_reps: 'Assistance et répétitions',
    other: 'Autre',
  };
  return labels[measurement];
};

const setTypeLabel = (setType: SportSetType): string => {
  const labels: Record<SportSetType, string> = {
    warmup: 'Échauffement',
    work: 'Travail',
    other: 'Autre',
  };
  return labels[setType];
};

const sportWorkbookSheets = (sessions: SportSession[]): ExportSheet[] => [
  {
    sheet: 'Séances sportives',
    data: [
      [
        'ID séance',
        'Date',
        'Activité',
        'Programme',
        'Durée (min)',
        'Distance (km)',
        'Ressenti',
        'Commentaire',
      ],
      ...sessions.map((session) => [
        session.id,
        session.sessionDate,
        activityLabel(session.activityType),
        session.programNameSnapshot ?? '',
        session.durationSeconds === null ? null : session.durationSeconds / 60,
        session.distanceMeters === null ? null : session.distanceMeters / 1000,
        session.feeling ?? '',
        session.notes ?? '',
      ]),
    ],
  },
  {
    sheet: 'Performances sportives',
    data: [
      [
        'ID séance',
        'ID exercice réalisé',
        'Date',
        'Exercice',
        'Type de mesure',
        'Série',
        'Type de série',
        'Charge (kg)',
        'Répétitions',
        'Durée (s)',
        'Assistance (kg)',
        'RIR',
        'RPE',
        'Commentaire',
      ],
      ...sessions.flatMap((session) =>
        session.exercises.flatMap((exercise) =>
          exercise.sets
            .filter((set) => set.isCompleted)
            .map((set) => [
              session.id,
              exercise.id,
              session.sessionDate,
              exercise.exerciseNameSnapshot,
              measurementLabel(exercise.measurementTypeSnapshot),
              set.setNumber,
              setTypeLabel(set.setType),
              set.weightKg,
              set.repetitions,
              set.durationSeconds,
              set.assistanceKg,
              set.rir,
              set.rpe,
              [
                exercise.notes ? `Exercice : ${exercise.notes}` : '',
                exercise.discomfortNotes ? `Inconfort : ${exercise.discomfortNotes}` : '',
                set.notes ? `Série : ${set.notes}` : '',
              ]
                .filter(Boolean)
                .join('\n'),
            ]),
        ),
      ),
    ],
  },
];

const readingTitle = (data: WorkbookData): string => {
  if (/semaine\s+du\s+/iu.test(data.week.title)) {
    return data.week.title;
  }

  const start = new Date(`${data.week.startsOn}T00:00:00`);
  const end = new Date(`${data.week.endsOn}T00:00:00`);
  const startDay = start.getDate();
  const endDay = end.getDate();
  const endMonth = new Intl.DateTimeFormat('fr-FR', { month: 'long' }).format(end);
  if (start.getMonth() === end.getMonth() && start.getFullYear() === end.getFullYear()) {
    return `Suivi alimentaire – semaine du ${startDay} au ${endDay} ${endMonth} ${end.getFullYear()}`;
  }

  const startDate = new Intl.DateTimeFormat('fr-FR', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(start);
  const endDate = new Intl.DateTimeFormat('fr-FR', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(end);
  return `Suivi alimentaire – semaine du ${startDate} au ${endDate}`;
};

export const buildWorkbookSheets = (
  data: WorkbookData,
  sportSessions: SportSession[] = [],
): ExportSheet[] => {
  const mealPlans = [...data.mealPlans].sort((a, b) => a.plannedOn.localeCompare(b.plannedOn));
  const recipes = [...(data.recipes ?? [])].sort((a, b) =>
    `${a.plannedOn ?? ''}-${a.mealPeriod ?? ''}`.localeCompare(
      `${b.plannedOn ?? ''}-${b.mealPeriod ?? ''}`,
    ),
  );
  const dailyLogs = [...data.dailyLogs].sort((a, b) => a.loggedOn.localeCompare(b.loggedOn));
  const plansByDate = new Map(mealPlans.map((plan) => [plan.plannedOn, plan]));
  const logsByDate = new Map(dailyLogs.map((log) => [log.loggedOn, log]));
  const dates = [...new Set([...plansByDate.keys(), ...logsByDate.keys()])].sort();

  const sheets: ExportSheet[] = [
    {
      sheet: 'Planning semaine',
      data: [
        [
          'Jour',
          'Petit-déjeuner',
          'Déjeuner',
          'Dîner',
          'Collations (selon faim)',
          'Estimation kcal/jour',
          'Petit-déj. respecté',
          'Déjeuner respecté',
          'Dîner respecté',
          'Notes / écarts',
        ],
        ...mealPlans.map((plan) => [
          fullDateLabel(plan.plannedOn),
          plan.breakfast.description,
          plan.lunch.description,
          plan.dinner.description,
          plan.snacks,
          plan.estimatedKcal,
          mealStatusCell(plan.breakfast.status),
          mealStatusCell(plan.lunch.status),
          mealStatusCell(plan.dinner.status),
          plan.notes,
        ]),
      ],
    },
    {
      sheet: 'Repères portions',
      data: [
        ['Aliment', 'Portion indiquée', 'Comment peser / remarque'],
        ...data.portionGuides.map((portion) => [portion.food, portion.portion, portion.note]),
      ],
    },
    {
      sheet: 'Liste de courses',
      data: [
        ['Rayon', 'Produit', 'Quantité indicative pour 1 personne / 7 jours', 'Acheté'],
        ...data.shoppingItems.map((item) => [
          item.category,
          item.name,
          item.quantity,
          item.isPurchased ? '☑' : '☐',
        ]),
      ],
    },
    {
      sheet: 'Suivi quotidien',
      data: [
        [
          'Jour',
          'Poids (kg) facultatif',
          'Faim / satiété (1-5)',
          'Eau (verres)',
          'Activité réalisée',
          'Repas / portions suivis',
          'Collations consommées',
          'Faim émotionnelle / grignotage ?',
          'Sommeil (h)',
          'Commentaire',
        ],
        ...dates.map((date) => {
          const log = logsByDate.get(date);
          return [
            fullDateLabel(date),
            log?.weightKg ?? null,
            log?.hungerLevel ?? null,
            log?.waterGlasses ?? null,
            log?.activity ?? '',
            log?.mealsFollowed ?? '',
            log?.snacksConsumed ?? '',
            log?.emotionalHunger === null || log?.emotionalHunger === undefined
              ? ''
              : log.emotionalHunger
                ? '☑'
                : '☐',
            log?.sleepHours ?? null,
            log?.notes ?? '',
          ];
        }),
      ],
    },
    {
      sheet: 'À lire',
      data: [
        [readingTitle(data)],
        [null],
        ...data.readingItems.map((item) => [`• ${item.content}`]),
      ],
    },
    {
      sheet: 'recettes',
      data: [
        [
          'Jour',
          'Repas',
          'Nom',
          'Portions',
          'Ingrédients',
          'Préparation',
          'Temps de préparation (min)',
          'Image (URL)',
        ],
        ...recipes.map((recipe) => [
          fullDateLabel(recipe.plannedOn),
          mealPeriodLabel(recipe.mealPeriod),
          recipe.name,
          recipe.baseServings,
          recipe.ingredients,
          recipe.instructions ?? '',
          recipe.preparationMinutes,
          recipe.imageUrl ?? '',
        ]),
      ],
    },
  ];

  if (sportSessions.length > 0) {
    sheets.push(...sportWorkbookSheets(sportSessions));
  }
  return sheets;
};

export const buildTemplateWorkbookSheets = (
  fromDate = new Date(),
  profile?: TemplateProfile,
): ExportSheet[] => {
  const startsOn = new Date(fromDate.getFullYear(), fromDate.getMonth(), fromDate.getDate());
  startsOn.setDate(startsOn.getDate() + ((8 - startsOn.getDay()) % 7));
  const endsOn = new Date(startsOn);
  endsOn.setDate(endsOn.getDate() + 6);
  const startsOnIso = isoDate(startsOn);
  const endsOnIso = isoDate(endsOn);
  const days = Array.from({ length: 7 }, (_, index) => {
    const date = new Date(startsOn);
    date.setDate(startsOn.getDate() + index);
    return isoDate(date);
  });
  const workbook: WorkbookData = {
    version: 1,
    sourceFileName: null,
    importedAt: null,
    week: {
      id: `template-${startsOnIso}`,
      profileId: 'template',
      startsOn: startsOnIso,
      endsOn: endsOnIso,
      title: 'Planning de démarrage',
      notes: null,
    },
    mealPlans: days.map((date) => ({
      id: `template-${date}`,
      weekId: `template-${startsOnIso}`,
      plannedOn: date,
      dayLabel: fullDateLabel(date),
      breakfast: { description: '', status: 'planned' },
      lunch: { description: '', status: 'planned' },
      dinner: { description: '', status: 'planned' },
      snacks: '',
      estimatedKcal: '',
      notes: '',
    })),
    recipes: [],
    portionGuides: [],
    shoppingItems: [],
    dailyLogs: days.map((date) => ({
      id: `template-${date}`,
      profileId: 'template',
      loggedOn: date,
      weightKg: null,
      hungerLevel: null,
      waterGlasses: null,
      activity: '',
      mealsFollowed: '',
      snacksConsumed: '',
      emotionalHunger: null,
      sleepHours: null,
      notes: null,
    })),
    readingItems: [],
  };
  const sheets = buildWorkbookSheets(workbook);

  if (profile) {
    const objective = [
      ...profile.goals.filter((goal) => goal !== 'Autre'),
      profile.customGoal.trim(),
    ]
      .filter(Boolean)
      .join(', ');
    const details: ExportCell[][] = [
      ['Information personnelle partagée avec l’IA', 'Valeur'],
      ...(profile.ageYears === null ? [] : [['Âge (ans)', profile.ageYears] as ExportCell[]]),
      ...(profile.heightCm === null ? [] : [['Taille (cm)', profile.heightCm] as ExportCell[]]),
      ...(profile.weightKg === null
        ? []
        : [['Poids actuel (kg)', profile.weightKg] as ExportCell[]]),
      ...(objective ? [['Objectif(s)', objective] as ExportCell[]] : []),
    ];

    if (details.length > 1) {
      sheets.push({ sheet: 'Contexte IA', data: details });
    }
  }

  return sheets;
};

@Injectable({ providedIn: 'root' })
export class XlsxExportService {
  async download(data: WorkbookData, sportSessions: SportSession[] = []): Promise<void> {
    await this.downloadSheets(
      buildWorkbookSheets(data, sportSessions),
      `tempo-${data.week.startsOn}.xlsx`,
    );
  }

  async downloadTemplate(profile?: TemplateProfile): Promise<void> {
    const sheets = buildTemplateWorkbookSheets(new Date(), profile);
    await this.downloadSheets(sheets, 'tempo-modele.xlsx');
  }

  private async downloadSheets(sheets: ExportSheet[], fileName: string): Promise<void> {
    const { default: writeExcelFile } = await import('write-excel-file/browser');
    const sheetData = sheets.map(({ sheet, data: rows }) => ({
      sheet,
      data: rows,
    }));
    const blob = await writeExcelFile(sheetData).toBlob();
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = fileName;
    document.body.appendChild(anchor);
    anchor.click();
    window.setTimeout(() => {
      anchor.remove();
      URL.revokeObjectURL(url);
    }, 60_000);
  }
}
