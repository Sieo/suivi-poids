import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { XlsxExportService } from '../../core/services/xlsx-export.service';
import { OnboardingPageComponent } from './onboarding-page.component';

describe('OnboardingPageComponent', () => {
  const downloadTemplate = vi.fn();

  beforeEach(async () => {
    downloadTemplate.mockReset();
    downloadTemplate.mockResolvedValue(undefined);
    await TestBed.configureTestingModule({
      imports: [OnboardingPageComponent],
      providers: [
        provideRouter([]),
        {
          provide: XlsxExportService,
          useValue: { downloadTemplate },
        },
      ],
    }).compileComponents();
  });

  it('allows skipping the tutorial and downloads without profile data by default', async () => {
    const fixture = TestBed.createComponent(OnboardingPageComponent);
    await fixture.whenStable();
    const element = fixture.nativeElement as HTMLElement;

    (element.querySelector('.step-actions .primary-button') as HTMLButtonElement).click();
    fixture.detectChanges();
    (element.querySelector('.text-button') as HTMLButtonElement).click();
    fixture.detectChanges();
    (element.querySelector('.download-button') as HTMLButtonElement).click();
    await fixture.whenStable();

    expect(downloadTemplate).toHaveBeenCalledWith(undefined);
  });

  it('includes optional personal context only after explicit consent', async () => {
    const fixture = TestBed.createComponent(OnboardingPageComponent);
    await fixture.whenStable();
    const element = fixture.nativeElement as HTMLElement;
    const ageInput = element.querySelector('[name="ageYears"]') as HTMLInputElement;

    ageInput.value = '32';
    ageInput.dispatchEvent(new Event('input'));
    await fixture.whenStable();
    fixture.detectChanges();

    (element.querySelector('.step-actions .primary-button') as HTMLButtonElement).click();
    fixture.detectChanges();
    (element.querySelector('.text-button') as HTMLButtonElement).click();
    fixture.detectChanges();

    const consent = element.querySelector('.consent-option input') as HTMLInputElement;
    expect(consent.disabled).toBe(false);
    consent.click();
    fixture.detectChanges();
    (element.querySelector('.download-button') as HTMLButtonElement).click();
    await fixture.whenStable();

    expect(downloadTemplate).toHaveBeenCalledWith(expect.objectContaining({ ageYears: 32 }));
  });
});
