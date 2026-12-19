import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { AuthService } from '../../../core/services/auth.service';
import { SidebarComponent } from './sidebar.component';

describe('SidebarComponent', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [SidebarComponent],
      providers: [
        provideRouter([]),
        {
          provide: AuthService,
          useValue: { user: signal({ email: 'person@example.com' }) },
        },
      ],
    }).compileComponents();
  });

  it('keeps Sport visible and groups secondary pages under Plus', async () => {
    const fixture = TestBed.createComponent(SidebarComponent);
    await fixture.whenStable();
    const nav = fixture.nativeElement.querySelector('.mobile-navigation') as HTMLElement;

    expect(nav.querySelectorAll(':scope > a')).toHaveLength(5);
    expect(nav.querySelector('a[routerLink="/sport"] small')?.textContent).toBe('Sport');
    expect(nav.querySelectorAll('.mobile-more .more-menu a')).toHaveLength(4);
    const moreMenu = nav.querySelector('.mobile-more') as HTMLDetailsElement;
    expect(moreMenu.querySelector('summary')?.textContent).toContain('Plus');
    expect(moreMenu.open).toBe(false);
    (moreMenu.querySelector('summary') as HTMLElement).click();
    expect(moreMenu.open).toBe(true);
  });
});
