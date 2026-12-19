export const SPORT_DASHBOARD_ITEMS = [
  { key: 'new-session', label: 'Nouvelle séance' },
  { key: 'weekly-count', label: 'Séances cette semaine' },
  { key: 'weekly-duration', label: 'Temps d’activité' },
  { key: 'activity-breakdown', label: 'Répartition par activité' },
  { key: 'history', label: 'Historique' },
  { key: 'progress', label: 'Progression' },
  { key: 'programs', label: 'Programmes' },
  { key: 'exercises', label: 'Catalogue d’exercices' },
  { key: 'latest-session', label: 'Dernière séance' },
] as const;

export type SportDashboardItemKey = (typeof SPORT_DASHBOARD_ITEMS)[number]['key'];

export interface SportPreferences {
  weeklySessionGoal: number;
  dashboardOrder: SportDashboardItemKey[];
  hiddenDashboardItems: SportDashboardItemKey[];
}

export const DEFAULT_SPORT_PREFERENCES: SportPreferences = {
  weeklySessionGoal: 0,
  dashboardOrder: SPORT_DASHBOARD_ITEMS.map(({ key }) => key),
  hiddenDashboardItems: [],
};
