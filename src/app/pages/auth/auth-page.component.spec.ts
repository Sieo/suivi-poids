import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { AuthService } from '../../core/services/auth.service';
import { AuthPageComponent } from './auth-page.component';

describe('AuthPageComponent', () => {
  const auth = {
    error: signal<string | null>(null),
    signIn: vi.fn(),
    signUp: vi.fn(),
  };

  beforeEach(async () => {
    auth.error.set(null);
    auth.signIn.mockReset();
    auth.signUp.mockReset();
    auth.signUp.mockResolvedValue(true);
    await TestBed.configureTestingModule({
      imports: [AuthPageComponent],
      providers: [provideRouter([]), { provide: AuthService, useValue: auth }],
    }).compileComponents();
  });

  it('sends newly registered users to the onboarding flow', async () => {
    const fixture = TestBed.createComponent(AuthPageComponent);
    await fixture.whenStable();
    const element = fixture.nativeElement as HTMLElement;
    (element.querySelector('.mode-switch button') as HTMLButtonElement).click();

    const email = element.querySelector('[name="email"]') as HTMLInputElement;
    const password = element.querySelector('[name="password"]') as HTMLInputElement;
    email.value = 'new-user@example.com';
    email.dispatchEvent(new Event('input'));
    password.value = 'secure-password';
    password.dispatchEvent(new Event('input'));
    await fixture.whenStable();

    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    (element.querySelector('button[type="submit"]') as HTMLButtonElement).click();
    await fixture.whenStable();

    expect(auth.signUp).toHaveBeenCalledWith('new-user@example.com', 'secure-password');
    expect(navigate).toHaveBeenCalledWith(['/demarrage'], { queryParams: {} });
  });
});
