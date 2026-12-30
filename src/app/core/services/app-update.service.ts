import { DOCUMENT } from '@angular/common';
import { DestroyRef, inject, Injectable, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { SwUpdate } from '@angular/service-worker';

const UPDATE_CHECK_INTERVAL_MS = 30 * 60 * 1000;

@Injectable({ providedIn: 'root' })
export class AppUpdateService {
  private readonly swUpdate = inject(SwUpdate);
  private readonly document = inject(DOCUMENT);
  private readonly destroyRef = inject(DestroyRef);
  private checking = false;

  readonly updateAvailable = signal(false);
  readonly updating = signal(false);
  readonly error = signal<string | null>(null);

  constructor() {
    if (!this.swUpdate.isEnabled) {
      return;
    }

    this.swUpdate.versionUpdates.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((event) => {
      if (event.type === 'VERSION_READY') {
        this.updateAvailable.set(true);
        this.error.set(null);
      } else if (event.type === 'VERSION_INSTALLATION_FAILED') {
        console.error('The application update could not be downloaded.', event.error);
      }
    });

    void this.checkForUpdate();

    const window = this.document.defaultView;
    if (!window) {
      return;
    }

    const checkWhenVisible = () => {
      if (this.document.visibilityState === 'visible') {
        void this.checkForUpdate();
      }
    };
    const checkForUpdate = () => void this.checkForUpdate();
    const intervalId = window.setInterval(checkForUpdate, UPDATE_CHECK_INTERVAL_MS);

    window.addEventListener('focus', checkForUpdate);
    window.addEventListener('online', checkForUpdate);
    this.document.addEventListener('visibilitychange', checkWhenVisible);

    this.destroyRef.onDestroy(() => {
      window.clearInterval(intervalId);
      window.removeEventListener('focus', checkForUpdate);
      window.removeEventListener('online', checkForUpdate);
      this.document.removeEventListener('visibilitychange', checkWhenVisible);
    });
  }

  async checkForUpdate(): Promise<void> {
    if (!this.swUpdate.isEnabled || this.checking || this.updateAvailable()) {
      return;
    }

    this.checking = true;
    try {
      if (await this.swUpdate.checkForUpdate()) {
        this.updateAvailable.set(true);
      }
    } catch (error) {
      console.warn('Could not check for an application update.', error);
    } finally {
      this.checking = false;
    }
  }

  async applyUpdate(): Promise<void> {
    if (!this.updateAvailable() || this.updating()) {
      return;
    }

    this.updating.set(true);
    this.error.set(null);
    try {
      await this.swUpdate.activateUpdate();
      const window = this.document.defaultView;
      if (!window) {
        throw new Error('La fenêtre de l’application est indisponible.');
      }
      window.location.reload();
    } catch (error) {
      this.error.set(
        error instanceof Error
          ? `La mise à jour n’a pas pu être appliquée : ${error.message}`
          : 'La mise à jour n’a pas pu être appliquée. Réessayez.',
      );
      this.updating.set(false);
    }
  }
}
