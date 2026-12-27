export const notificationsSupported = (): boolean => typeof Notification !== 'undefined'

export async function requestNotifications(): Promise<boolean> {
  if (!notificationsSupported()) return false
  if (Notification.permission === 'granted') return true
  return (await Notification.requestPermission()) === 'granted'
}

/** Shows a notification through the service worker when there is one (required on iOS). */
export async function notify(title: string, body: string, tag: string): Promise<void> {
  if (!notificationsSupported() || Notification.permission !== 'granted') return
  const reg = await navigator.serviceWorker?.getRegistration()
  if (reg) await reg.showNotification(title, { body, tag, icon: '/icon-192.png' })
  else new Notification(title, { body, tag, icon: '/icon-192.png' })
}
