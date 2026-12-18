// Home Screen install. Chrome and Edge (Android, desktop) let the app show its own
// Install button through beforeinstallprompt. iPhone and iPad don't: Safari only adds
// a site from its Share menu, so there we show the steps instead.

interface InstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

let deferred: InstallPromptEvent | null = null;
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((l) => l());

// Chrome fires this once, early. Catch it before React mounts.
if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferred = e as InstallPromptEvent;
    notify();
  });
  window.addEventListener('appinstalled', () => { deferred = null; notify(); });
}

export type InstallMode = 'installed' | 'button' | 'ios' | 'other';

export function isStandalone(): boolean {
  return window.matchMedia('(display-mode: standalone)').matches
    || (navigator as { standalone?: boolean }).standalone === true;
}

export function isIos(): boolean {
  // iPadOS reports itself as a Mac with a touch screen.
  return /iPad|iPhone|iPod/.test(navigator.userAgent)
    || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
}

export function installMode(): InstallMode {
  if (isStandalone()) return 'installed';
  if (deferred) return 'button';
  if (isIos()) return 'ios';
  return 'other';
}

export function onInstallChange(fn: () => void): () => void {
  listeners.add(fn);
  return () => { listeners.delete(fn); };
}

/** Show Chrome's install dialog. True if the man said yes. */
export async function promptInstall(): Promise<boolean> {
  if (!deferred) return false;
  const e = deferred;
  deferred = null;
  await e.prompt();
  const { outcome } = await e.userChoice;
  notify();
  return outcome === 'accepted';
}
