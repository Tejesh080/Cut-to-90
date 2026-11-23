// Everything that differs between the website and the Android app lives here.
import { Capacitor } from '@capacitor/core';
import { App } from '@capacitor/app';
import { Haptics, ImpactStyle, NotificationType } from '@capacitor/haptics';
import { SplashScreen } from '@capacitor/splash-screen';

export const isNative = () => Capacitor.isNativePlatform();

// ---------- haptics ----------
export type HapticKind = 'tap' | 'press' | 'success' | 'warning';
let hapticsOn = true;
export const setHaptics = (on: boolean) => {
  hapticsOn = on;
};

/** A short vibration for feedback. Silently does nothing where vibration isn't available or it's turned off. */
export function haptic(kind: HapticKind) {
  if (!hapticsOn) return;
  try {
    if (isNative()) {
      const p =
        kind === 'success'
          ? Haptics.notification({ type: NotificationType.Success })
          : kind === 'warning'
            ? Haptics.notification({ type: NotificationType.Warning })
            : Haptics.impact({ style: kind === 'press' ? ImpactStyle.Medium : ImpactStyle.Light });
      p.catch(() => {});
      return;
    }
    const nav = typeof navigator !== 'undefined' ? navigator : undefined;
    nav?.vibrate?.(kind === 'success' ? [12, 60, 18] : kind === 'warning' ? [30, 40, 30] : kind === 'press' ? 16 : 8);
  } catch {
    /* never let feedback break an action */
  }
}

// ---------- Android back button ----------
export type BackResult = 'closed-sheet' | 'today' | 'exit';
/** What the back button should do: close the sheet, else go to Today, else leave the app. */
export function backAction(s: { sheetOpen: boolean; tab: string }): BackResult {
  if (s.sheetOpen) return 'closed-sheet';
  if (s.tab !== 'today' && s.tab !== 'welcome') return 'today';
  return 'exit';
}

interface NativeHooks {
  state: () => { sheetOpen: boolean; tab: string };
  closeSheet: () => void;
  goToday: () => void;
  onPause: () => void;
}

/** Wires up the Android app: back button, saving when the app goes to the background, and the splash screen. */
export async function initNative(h: NativeHooks) {
  if (!isNative()) return;
  await App.addListener('backButton', () => {
    const r = backAction(h.state());
    if (r === 'closed-sheet') h.closeSheet();
    else if (r === 'today') h.goToday();
    else void App.exitApp();
  });
  await App.addListener('pause', () => h.onPause());
  await SplashScreen.hide({ fadeOutDuration: 200 }).catch(() => {});
}
