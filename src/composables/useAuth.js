import { ref, computed } from 'vue'
import { supabase } from '../lib/supabase'

const session = ref(null)
const user = ref(null)
const profile = ref(null)
const loading = ref(true)

async function loadProfile(uid) {
  if (!uid) {
    profile.value = null
    return
  }
  const { data, error } = await supabase
    .from('profiles')
    .select('id, phone, email, role')
    .eq('id', uid)
    .maybeSingle()

  if (error) {
    console.error('[useAuth] profiles', error)
    profile.value = null
    return
  }
  profile.value = data
}

;(async () => {
  const {
    data: { session: initial },
  } = await supabase.auth.getSession()
  session.value = initial
  user.value = initial?.user ?? null
  await loadProfile(user.value?.id)
  loading.value = false
})()

supabase.auth.onAuthStateChange(async (_event, nextSession) => {
  session.value = nextSession
  user.value = nextSession?.user ?? null
  await loadProfile(user.value?.id)
  loading.value = false
})

export function useAuth() {
  const role = computed(() => profile.value?.role ?? null)
  const isAdmin = computed(() => profile.value?.role === 'admin')

  async function signOut() {
    await supabase.auth.signOut()
  }

  async function refreshProfile() {
    await loadProfile(user.value?.id)
  }

  return {
    session,
    user,
    profile,
    role,
    isAdmin,
    loading,
    signOut,
    refreshProfile,
  }
}
