import { useStore } from './store'
import { supabase } from './supabase'

const VAPID = import.meta.env.VITE_VAPID_PUBLIC_KEY as string | undefined

/** Server push needs an account, a VAPID key and a registered service worker (production build). */
export const pushAvailable = (): boolean =>
  Boolean(supabase && VAPID && 'serviceWorker' in navigator && 'PushManager' in window)

const toBytes = (base64url: string): Uint8Array<ArrayBuffer> => {
  const b64 = base64url.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(base64url.length / 4) * 4, '=')
  const raw = atob(b64)
  const out = new Uint8Array(new ArrayBuffer(raw.length))
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i)
  return out
}

const row = (sub: PushSubscription) => {
  const json = sub.toJSON()
  const { leadMin, morningMin, eveningMin } = useStore.getState().settings
  return {
    endpoint: sub.endpoint,
    p256dh: json.keys?.p256dh,
    auth: json.keys?.auth,
    tz: Intl.DateTimeFormat().resolvedOptions().timeZone,
    lead_min: leadMin,
    morning_min: morningMin,
    evening_min: eveningMin,
  }
}

/**
 * Subscribes this device and stores the subscription, with its reminder times,
 * for the `send-reminders` function. Returns false when push is unavailable.
 */
export async function enablePush(): Promise<boolean> {
  if (!pushAvailable()) return false
  const reg = await navigator.serviceWorker.getRegistration()
  if (!reg) return false
  const sub =
    (await reg.pushManager.getSubscription()) ??
    (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: toBytes(VAPID!) }))
  const { error } = await supabase!.from('push_subscriptions').upsert(row(sub), { onConflict: 'endpoint' })
  if (error) throw error
  useStore.getState().setSettings({ pushActive: true })
  return true
}

export async function disablePush(): Promise<void> {
  useStore.getState().setSettings({ pushActive: false })
  const reg = await navigator.serviceWorker?.getRegistration()
  const sub = await reg?.pushManager.getSubscription()
  if (!sub) return
  await supabase?.from('push_subscriptions').delete().eq('endpoint', sub.endpoint)
  await sub.unsubscribe()
}
