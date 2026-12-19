import { createClient } from '@/lib/supabase/server'

export type NavState = {
  signedIn: boolean
  isAdmin: boolean
  userEmail?: string
}

export async function getNavState(): Promise<NavState> {
  try {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return { signedIn: false, isAdmin: false }

    const { data: profile } = await supabase
      .from('profiles')
      .select('is_admin, is_banned')
      .eq('id', user.id)
      .maybeSingle()

    if (profile?.is_banned) return { signedIn: false, isAdmin: false }
    return {
      signedIn: true,
      isAdmin: Boolean(profile?.is_admin),
      userEmail: user.email,
    }
  } catch {
    return { signedIn: false, isAdmin: false }
  }
}
