import { TestBed } from '@angular/core/testing';
import { SwUpdate, type VersionEvent } from '@angular/service-worker';
import { Subject } from 'rxjs';
import { AppUpdateService } from './app-update.service';

describe('AppUpdateService', () => {
  let versionUpdates = new Subject<VersionEvent>();
  const checkForUpdate = vi.fn(async () => false);
  const activateUpdate = vi.fn(async () => undefined);

  beforeEach(() => {
    versionUpdates = new Subject<VersionEvent>();
    checkForUpdate.mockReset().mockResolvedValue(false);
    activateUpdate.mockReset().mockResolvedValue(undefined);
  });

  const configureService = (isEnabled = true) => {
    TestBed.configureTestingModule({
      providers: [
        {
          provide: SwUpdate,
          useValue: {
            isEnabled,
            versionUpdates,
            checkForUpdate,
            activateUpdate,
          },
        },
      ],
    });
    return TestBed.inject(AppUpdateService);
  };

  it('checks for updates and shows the modal state when a version is ready', () => {
    const service = configureService();

    expect(checkForUpdate).toHaveBeenCalledOnce();
    versionUpdates.next({
      type: 'VERSION_READY',
      currentVersion: { hash: 'old-version' },
      latestVersion: { hash: 'new-version' },
    });

    expect(service.updateAvailable()).toBe(true);
  });

  it('shows an actionable error when activating an update fails', async () => {
    activateUpdate.mockRejectedValueOnce(new Error('Activation failed'));
    const service = configureService();
    service.updateAvailable.set(true);

    await service.applyUpdate();

    expect(activateUpdate).toHaveBeenCalledOnce();
    expect(service.error()).toContain('Activation failed');
    expect(service.updating()).toBe(false);
  });
});
