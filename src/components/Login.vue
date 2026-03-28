<script setup>
import { ref, computed } from 'vue'
import { supabase } from '../lib/supabase'

const email = ref('')
const otp = ref('')
const sending = ref(false)
const verifying = ref(false)
const message = ref('')
const errorMsg = ref('')

const showOtp = ref(false)

const canSend = computed(() => email.value.trim().length > 0 && !sending.value)
const canVerify = computed(
  () =>
    email.value.trim().length > 0 &&
    otp.value.trim().length >= 6 &&
    !verifying.value
)

async function sendMagicLink() {
  errorMsg.value = ''
  message.value = ''
  sending.value = true
  try {
    const { error } = await supabase.auth.signInWithOtp({
      email: email.value.trim(),
      options: {
        emailRedirectTo: `${window.location.origin}/`,
      },
    })
    if (error) throw error
    message.value =
      '已寄出登入信。若開啟 Magic Link，請點擊信中的連結回到本站；若使用郵件驗證碼，請在下方輸入 6 位數代碼。'
    showOtp.value = true
  } catch (e) {
    errorMsg.value = e.message ?? String(e)
  } finally {
    sending.value = false
  }
}

async function verifyEmailOtp() {
  errorMsg.value = ''
  message.value = ''
  verifying.value = true
  try {
    const { error } = await supabase.auth.verifyOtp({
      email: email.value.trim(),
      token: otp.value.trim(),
      type: 'email',
    })
    if (error) throw error
    message.value = '登入成功'
    otp.value = ''
  } catch (e) {
    errorMsg.value = e.message ?? String(e)
  } finally {
    verifying.value = false
  }
}
</script>

<template>
  <div
    class="mx-auto w-full max-w-md rounded-2xl border border-slate-200 bg-white p-8 shadow-sm"
  >
    <h1 class="text-xl font-semibold text-slate-900">以電子郵件登入</h1>
    <p class="mt-1 text-sm text-slate-600">
      Magic Link 與 Email OTP 皆透過 Supabase
      <code class="rounded bg-slate-100 px-1">signInWithOtp</code>
      寄送；若專案啟用驗證碼，請在收到信後於下方輸入代碼。
    </p>

    <form class="mt-6 space-y-4" @submit.prevent="sendMagicLink">
      <div>
        <label
          for="email"
          class="mb-1 block text-sm font-medium text-slate-700"
          >Email</label
        >
        <input
          id="email"
          v-model="email"
          type="email"
          autocomplete="email"
          required
          class="w-full rounded-lg border border-slate-300 px-3 py-2 text-slate-900 shadow-sm outline-none ring-slate-400 focus:border-slate-500 focus:ring-2 focus:ring-slate-200"
          placeholder="you@example.com"
        />
      </div>

      <button
        type="submit"
        :disabled="!canSend"
        class="w-full rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50"
      >
        {{ sending ? '寄送中…' : '寄送登入信（Magic Link / OTP）' }}
      </button>
    </form>

    <div v-if="showOtp" class="mt-6 border-t border-slate-200 pt-6">
      <label
        for="otp"
        class="mb-1 block text-sm font-medium text-slate-700"
        >驗證碼（選填）</label
      >
      <input
        id="otp"
        v-model="otp"
        type="text"
        inputmode="numeric"
        maxlength="8"
        autocomplete="one-time-code"
        class="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono tracking-widest text-slate-900 shadow-sm outline-none focus:border-slate-500 focus:ring-2 focus:ring-slate-200"
        placeholder="123456"
      />
      <button
        type="button"
        :disabled="!canVerify"
        class="mt-3 w-full rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-800 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
        @click="verifyEmailOtp"
      >
        {{ verifying ? '驗證中…' : '以驗證碼登入' }}
      </button>
    </div>

    <p v-if="message" class="mt-4 rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-800">
      {{ message }}
    </p>
    <p v-if="errorMsg" class="mt-2 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800">
      {{ errorMsg }}
    </p>
  </div>
</template>
