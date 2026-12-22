/**
 * Safely triggers haptic feedback (vibration) on supported devices (e.g. Android).
 * Fails silently on unsupported platforms (iOS, desktop) or when restricted by browser permissions.
 * Chromium, kullanıcı sayfaya hiç dokunmadıysa çağrıyı engeller ve konsola uyarı yazar; etkileşim yoksa hiç denemeyiz.
 */
export function triggerHapticFeedback(pattern: number | number[] = 50): void {
  try {
    if (typeof window === "undefined" || !("navigator" in window) || typeof window.navigator?.vibrate !== "function") return;
    const activation = (window.navigator as Navigator & { userActivation?: { hasBeenActive: boolean } }).userActivation;
    if (activation && !activation.hasBeenActive) return;
    window.navigator.vibrate(pattern);
  } catch {
    // Fail silently on non-supported platforms or security restrictions
  }
}
