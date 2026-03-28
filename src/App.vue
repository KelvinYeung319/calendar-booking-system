<script setup>
import Login from './components/Login.vue'
import BookingCalendar from './components/BookingCalendar.vue'
import { useAuth } from './composables/useAuth'

const { user, profile, role, isAdmin, loading, signOut } = useAuth()
</script>

<template>
  <div class="min-h-screen bg-slate-50">
    <header
      class="border-b border-slate-200 bg-white/80 backdrop-blur"
    >
      <div
        class="mx-auto flex max-w-4xl items-center justify-between px-4 py-4"
      >
        <span class="font-semibold text-slate-900">預約日曆</span>
        <button
          v-if="user"
          type="button"
          class="rounded-lg px-3 py-1.5 text-sm text-slate-600 hover:bg-slate-100"
          @click="signOut"
        >
          登出
        </button>
      </div>
    </header>

    <main class="mx-auto max-w-4xl px-4 py-10">
      <div v-if="loading" class="text-center text-slate-600">載入中…</div>

      <template v-else>
        <Login v-if="!user" />

        <div v-else class="space-y-8">
          <div class="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <p class="text-sm text-slate-600">已登入</p>
            <p class="mt-2 text-slate-900">
              {{ profile?.email ?? user.email }}
            </p>
            <p class="mt-4 text-sm text-slate-600">
              角色：<span class="font-medium text-slate-900">{{
                role ?? '（尚無 profile 列，請確認觸發器或手動建立）'
              }}</span>
            </p>
            <p v-if="isAdmin" class="mt-2 text-sm text-amber-800">管理員</p>
          </div>

          <BookingCalendar />
        </div>
      </template>
    </main>
  </div>
</template>
