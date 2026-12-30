import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { App } from './app';
import { AppUpdateService } from './core/services/app-update.service';
import { SUPABASE_CLIENT } from './core/supabase/supabase-client';
import { WORKBOOK_STORAGE } from './core/storage/workbook-storage';

describe('App', () => {
  const updateAvailable = signal(false);
  const applyUpdate = vi.fn();

  beforeEach(async () => {
    updateAvailable.set(false);
    applyUpdate.mockClear();
    await TestBed.configureTestingModule({
      imports: [App],
      providers: [
        provideRouter([]),
        {
          provide: AppUpdateService,
          useValue: {
            updateAvailable,
            updating: signal(false),
            error: signal(null),
            applyUpdate,
          },
        },
        {
          provide: SUPABASE_CLIENT,
          useValue: Promise.resolve({
            auth: {
              getSession: async () => ({ data: { session: null }, error: null }),
              onAuthStateChange: () => ({
                data: { subscription: { unsubscribe: () => undefined } },
              }),
            },
          }),
        },
        {
          provide: WORKBOOK_STORAGE,
          useValue: { load: async () => null, save: async () => undefined },
        },
      ],
    }).compileComponents();
  });

  it('does not render the private workspace before authentication', async () => {
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();
    fixture.detectChanges();

    expect(fixture.componentInstance).toBeTruthy();
    expect(fixture.nativeElement.querySelector('app-sidebar')).toBeFalsy();
  });

  it('shows the update modal and activates the update on request', async () => {
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();
    updateAvailable.set(true);
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('[role="dialog"]')?.textContent).toContain(
      'Une nouvelle version est prête',
    );
    const updateButton = fixture.nativeElement.querySelector('.update-button') as HTMLButtonElement;
    expect(updateButton.textContent).toContain('Mettre à jour');
    updateButton.click();

    expect(applyUpdate).toHaveBeenCalledOnce();
  });
});
