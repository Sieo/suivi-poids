import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { OnboardingProfile } from '../../core/models';
import { XlsxExportService } from '../../core/services/xlsx-export.service';

type ProfileNumberField = 'ageYears' | 'heightCm' | 'weightKg';
type OnboardingStep = 'profile' | 'tutorial' | 'template';

const emptyProfile = (): OnboardingProfile => ({
  ageYears: null,
  heightCm: null,
  weightKg: null,
  goals: [],
  customGoal: '',
});

@Component({
  imports: [FormsModule],
  selector: 'app-onboarding-page',
  templateUrl: './onboarding-page.component.html',
})
export class OnboardingPageComponent {
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly xlsxExport = inject(XlsxExportService);

  protected readonly step = signal<OnboardingStep>('profile');
  protected readonly profile = signal<OnboardingProfile>(emptyProfile());
  protected readonly selectedObjectives = [
    'Perdre du poids',
    'Manger plus sainement',
    'Mieux organiser mes repas',
    'Découvrir de nouvelles recettes',
    'Autre',
  ];
  protected readonly tutorialStep = signal(0);
  protected readonly includeProfileInTemplate = signal(false);
  protected readonly downloading = signal(false);
  protected readonly downloadError = signal<string | null>(null);
  protected readonly profileError = signal<string | null>(null);
  protected readonly hasProfileDetails = computed(() => {
    const profile = this.profile();
    return (
      profile.ageYears !== null ||
      profile.heightCm !== null ||
      profile.weightKg !== null ||
      profile.goals.some((goal) => goal !== 'Autre') ||
      profile.customGoal.trim().length > 0
    );
  });
  protected readonly tutorialSections = [
    {
      title: 'Un modèle au bon format',
      description:
        'Le fichier de départ contient une semaine vierge et les onglets attendus par Tempo : planning, repères portions, courses, suivi quotidien et conseils, ainsi que les recettes.',
    },
    {
      title: 'Préparez votre semaine avec une IA',
      description:
        'Vous pouvez donner le modèle à l’IA de votre choix et lui demander de proposer des repas selon vos préférences. Vérifiez qu’elle conserve les noms des onglets et des colonnes.',
    },
    {
      title: 'Importez puis consultez le planning',
      description:
        'Importez le classeur généré depuis votre profil. Retrouvez les repas dans le calendrier et indiquez s’ils ont été suivis ou remplacés.',
    },
    {
      title: 'Complétez votre suivi à votre rythme',
      description:
        'Renseignez le sommeil, l’hydratation, l’activité ou vos commentaires, puis consultez vos tendances. Le poids est facultatif et ces repères ne remplacent pas un avis médical.',
    },
  ];

  protected setNumber(field: ProfileNumberField, value: number | null): void {
    const bounds = {
      ageYears: { min: 1, max: 120, label: 'L’âge doit être compris entre 1 et 120 ans.' },
      heightCm: { min: 1, max: 300, label: 'La taille doit être comprise entre 1 et 300 cm.' },
      weightKg: { min: 0, max: 500, label: 'Le poids doit être compris entre 0 et 500 kg.' },
    }[field];
    if (
      value !== null &&
      (!Number.isFinite(value) ||
        value < bounds.min ||
        value > bounds.max ||
        (field !== 'weightKg' && !Number.isInteger(value)))
    ) {
      this.profileError.set(bounds.label);
      this.includeProfileInTemplate.set(false);
      this.profile.update((profile) => ({ ...profile, [field]: null }));
      return;
    }

    this.profileError.set(null);
    this.includeProfileInTemplate.set(false);
    this.profile.update((profile) => ({ ...profile, [field]: value }));
  }

  protected setCustomGoal(customGoal: string): void {
    this.includeProfileInTemplate.set(false);
    this.profile.update((profile) => ({ ...profile, customGoal }));
  }

  protected toggleObjective(objective: string, event: Event): void {
    const checked = (event.target as HTMLInputElement).checked;
    this.includeProfileInTemplate.set(false);
    this.profile.update((profile) => ({
      ...profile,
      goals: checked
        ? [...profile.goals, objective]
        : profile.goals.filter((selected) => selected !== objective),
    }));
  }

  protected setIncludeProfile(event: Event): void {
    this.includeProfileInTemplate.set((event.target as HTMLInputElement).checked);
  }

  protected beginTutorial(): void {
    this.step.set('tutorial');
  }

  protected skipTutorial(): void {
    this.step.set('template');
  }

  protected previousTutorialStep(): void {
    if (this.tutorialStep() === 0) {
      this.step.set('profile');
      return;
    }

    this.tutorialStep.update((step) => step - 1);
  }

  protected nextTutorialStep(): void {
    if (this.tutorialStep() === this.tutorialSections.length - 1) {
      this.step.set('template');
      return;
    }

    this.tutorialStep.update((step) => step + 1);
  }

  protected async downloadTemplate(): Promise<void> {
    this.downloading.set(true);
    this.downloadError.set(null);
    try {
      await this.xlsxExport.downloadTemplate(
        this.includeProfileInTemplate() && this.hasProfileDetails() ? this.profile() : undefined,
      );
    } catch (error) {
      this.downloadError.set(
        error instanceof Error
          ? `Le modèle n’a pas pu être téléchargé : ${error.message}`
          : 'Le modèle n’a pas pu être téléchargé.',
      );
    } finally {
      this.downloading.set(false);
    }
  }

  protected async finish(): Promise<void> {
    const returnUrl = this.route.snapshot.queryParamMap.get('returnUrl');
    const destination =
      returnUrl?.startsWith('/') && !returnUrl.startsWith('//') ? returnUrl : '/planning-semaine';
    await this.router.navigateByUrl(destination);
  }
}
