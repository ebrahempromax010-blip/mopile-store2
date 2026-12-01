export type AppPermissionKey = 'camera' | 'microphone' | 'audio' | 'notifications';

export type PermissionStatusState = 'granted' | 'prompt' | 'denied' | 'unsupported';

export type AppPermissionsMap = Record<AppPermissionKey, PermissionStatusState>;

const AUDIO_PERMISSION_STORAGE_KEY = 'wageeh_audio_enabled_v1';

export function mapBrowserNotificationPermission(
  perm: NotificationPermission | string | undefined
): PermissionStatusState {
  if (perm === 'granted') return 'granted';
  if (perm === 'denied') return 'denied';
  if (perm === 'default') return 'prompt';
  return 'unsupported';
}

export function mapNavigatorPermissionState(
  state: PermissionState | string | undefined
): PermissionStatusState {
  if (state === 'granted') return 'granted';
  if (state === 'denied') return 'denied';
  if (state === 'prompt') return 'prompt';
  return 'unsupported';
}

async function queryMediaPermission(name: 'camera' | 'microphone'): Promise<PermissionStatusState> {
  if (typeof navigator === 'undefined') return 'unsupported';
  const hasMediaDevices = Boolean(navigator.mediaDevices?.getUserMedia);
  if (!hasMediaDevices) return 'unsupported';

  if (navigator.permissions?.query) {
    try {
      const status = await navigator.permissions.query({
        name: name as PermissionName,
      });
      return mapNavigatorPermissionState(status.state);
    } catch {
      return 'prompt';
    }
  }
  return 'prompt';
}

export function checkAudioOutputStatus(): PermissionStatusState {
  if (typeof window === 'undefined') return 'unsupported';
  const hasAudioApis =
    'speechSynthesis' in window ||
    'AudioContext' in window ||
    Boolean((window as unknown as Record<string, unknown>).webkitAudioContext);
  if (!hasAudioApis) return 'unsupported';

  try {
    if (localStorage.getItem(AUDIO_PERMISSION_STORAGE_KEY) === '1') {
      return 'granted';
    }
  } catch {
    // ignore storage errors
  }
  return 'prompt';
}

export async function getAppPermissionStatuses(): Promise<AppPermissionsMap> {
  const [camera, microphone] = await Promise.all([
    queryMediaPermission('camera'),
    queryMediaPermission('microphone'),
  ]);

  const notifications: PermissionStatusState =
    typeof window !== 'undefined' && 'Notification' in window
      ? mapBrowserNotificationPermission(window.Notification.permission)
      : 'unsupported';

  const audio = checkAudioOutputStatus();

  return {
    camera,
    microphone,
    audio,
    notifications,
  };
}

export async function requestAppPermission(
  key: AppPermissionKey
): Promise<PermissionStatusState> {
  if (typeof window === 'undefined') return 'unsupported';

  if (key === 'camera') {
    if (!navigator.mediaDevices?.getUserMedia) return 'unsupported';
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' } },
      });
      stream.getTracks().forEach((t) => t.stop());
      return 'granted';
    } catch (err) {
      const name = err instanceof Error ? err.name : '';
      if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
        return 'denied';
      }
      if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
        return 'unsupported';
      }
      return 'prompt';
    }
  }

  if (key === 'microphone') {
    if (!navigator.mediaDevices?.getUserMedia) return 'unsupported';
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      stream.getTracks().forEach((t) => t.stop());
      return 'granted';
    } catch (err) {
      const name = err instanceof Error ? err.name : '';
      if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
        return 'denied';
      }
      if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
        return 'unsupported';
      }
      return 'prompt';
    }
  }

  if (key === 'audio') {
    const hasAudioApis =
      'speechSynthesis' in window ||
      'AudioContext' in window ||
      Boolean((window as unknown as Record<string, unknown>).webkitAudioContext);
    if (!hasAudioApis) return 'unsupported';

    try {
      const AudioCtx =
        window.AudioContext ||
        ((window as unknown as Record<string, unknown>).webkitAudioContext as typeof AudioContext);
      if (AudioCtx) {
        const ctx = new AudioCtx();
        if (ctx.state === 'suspended') {
          await ctx.resume().catch(() => {});
        }
        await ctx.close().catch(() => {});
      }
      if ('speechSynthesis' in window) {
        window.speechSynthesis.getVoices();
      }
      localStorage.setItem(AUDIO_PERMISSION_STORAGE_KEY, '1');
      return 'granted';
    } catch {
      return 'granted';
    }
  }

  if (key === 'notifications') {
    if (!('Notification' in window)) return 'unsupported';
    try {
      const result = await window.Notification.requestPermission();
      return mapBrowserNotificationPermission(result);
    } catch {
      return mapBrowserNotificationPermission(window.Notification.permission);
    }
  }

  return 'unsupported';
}

export async function requestAllAppPermissions(): Promise<AppPermissionsMap> {
  const keys: AppPermissionKey[] = ['notifications', 'audio', 'microphone', 'camera'];
  const current = await getAppPermissionStatuses();
  const updated: AppPermissionsMap = { ...current };

  for (const key of keys) {
    if (updated[key] === 'prompt') {
      updated[key] = await requestAppPermission(key);
    }
  }

  return updated;
}

export function sendBrowserNotificationIfPermitted(title: string, body: string): boolean {
  if (typeof window === 'undefined' || !('Notification' in window)) return false;
  if (window.Notification.permission !== 'granted') return false;
  try {
    new window.Notification(title, { body });
    return true;
  } catch {
    return false;
  }
}
