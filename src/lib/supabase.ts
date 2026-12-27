import { createClient, type SupabaseClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined

const linkType =
  typeof window === 'undefined' ? null : new URLSearchParams(window.location.hash.slice(1)).get('type')

/**
 * True when the page was opened from a password-reset or invitation email.
 * Read before the client is created, because the client consumes the address.
 */
export const arrivedToSetPassword = linkType === 'recovery' || linkType === 'invite'

/** Null when the app runs in local-only mode (no Supabase project configured). */
export const supabase: SupabaseClient | null = url && key ? createClient(url, key) : null
