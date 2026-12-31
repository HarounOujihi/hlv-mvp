// Platform adapters (plans/11 §2). Web implementations today; Capacitor implementations
// replace these bodies later. Features must import from here, never from @capacitor/*.

export async function saveAndShare(fileName: string, blob: Blob): Promise<void> {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// Executor form on purpose: Promise.withResolvers is missing before iOS 17.4 / Chrome 119 WebViews.
export function pickFile(accept: string): Promise<File | null> {
  return new Promise((resolve) => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = accept;
    input.onchange = () => resolve(input.files?.[0] ?? null);
    input.addEventListener("cancel", () => resolve(null));
    input.click();
  });
}

interface BarcodeDetectorLike {
  detect(source: CanvasImageSource): Promise<{ rawValue: string }[]>;
}

/** True when the browser can scan QR codes with the camera (Chrome/Android). */
export function canScanQr(): boolean {
  return typeof window !== "undefined" && "BarcodeDetector" in window && !!navigator.mediaDevices?.getUserMedia;
}

/** Create a QR detector when supported (web BarcodeDetector API). */
export function createQrDetector(): BarcodeDetectorLike | null {
  if (!canScanQr()) return null;
  // BarcodeDetector is not in the TS DOM lib yet; presence was checked by canScanQr().
  const win = window as unknown as { BarcodeDetector: new (o: { formats: string[] }) => BarcodeDetectorLike };
  return new win.BarcodeDetector({ formats: ["qr_code"] });
}

// ───────────── System notifications (Web Notifications API; Capacitor Local Notifications later) ─────────────
const SYSTEM_PREF_KEY = "hlv-system-notifications";

export type SystemNotificationState = "unsupported" | "denied" | "off" | "on";

/** Android Chrome/WebView expose `Notification` but forbid its constructor (service workers only). */
let constructorUnusable = typeof navigator !== "undefined" && /Android/i.test(navigator.userAgent);

export function systemNotificationState(): SystemNotificationState {
  if (typeof window === "undefined" || !("Notification" in window) || constructorUnusable) return "unsupported";
  if (Notification.permission === "denied") return "denied";
  return Notification.permission === "granted" && localStorage.getItem(SYSTEM_PREF_KEY) === "on" ? "on" : "off";
}

export async function enableSystemNotifications(): Promise<SystemNotificationState> {
  if (!("Notification" in window)) return "unsupported";
  const permission = Notification.permission === "default" ? await Notification.requestPermission() : Notification.permission;
  if (permission !== "granted") return "denied";
  localStorage.setItem(SYSTEM_PREF_KEY, "on");
  return "on";
}

export function disableSystemNotifications(): void {
  localStorage.setItem(SYSTEM_PREF_KEY, "off");
}

export function showSystemNotification(title: string, body: string, tag: string, onClick: () => void): void {
  if (systemNotificationState() !== "on") return;
  try {
    const n = new Notification(title, { body, tag, icon: "/icon.svg", badge: "/icon.svg" });
    n.onclick = () => {
      window.focus();
      onClick();
      n.close();
    };
  } catch {
    // "Illegal constructor" on some mobile engines: keep the in-app toast only from now on.
    constructorUnusable = true;
  }
}

export function haptic(): void {
  if (typeof navigator !== "undefined" && "vibrate" in navigator) navigator.vibrate?.(10);
}
