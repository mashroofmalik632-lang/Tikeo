let swRegistration: ServiceWorkerRegistration | null = null;

export async function registerTikeoServiceWorker(): Promise<ServiceWorkerRegistration | null> {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) {
    return null;
  }
  try {
    swRegistration = await navigator.serviceWorker.register('/sw.js');
    return swRegistration;
  } catch {
    return null;
  }
}

export async function requestPushNotificationPermission(): Promise<
  'granted' | 'denied' | 'unsupported'
> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  await registerTikeoServiceWorker();
  if (Notification.permission === 'granted') return 'granted';
  const res = await Notification.requestPermission();
  return res === 'granted' ? 'granted' : 'denied';
}

export async function showLocalPushNotification(
  title: string,
  body: string,
): Promise<void> {
  if (
    typeof window === 'undefined' ||
    !('Notification' in window) ||
    Notification.permission !== 'granted'
  ) {
    return;
  }
  try {
    const reg = swRegistration || (await registerTikeoServiceWorker());
    if (reg && typeof reg.showNotification === 'function') {
      await reg.showNotification(title, {
        body,
        tag: 'tikeo-alert',
      });
      return;
    }
    new Notification(title, { body });
  } catch {
    // Ignore browser notification errors in restricted iframes
  }
}
