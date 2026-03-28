<script setup>
import { ref, computed, watch } from 'vue'
import { supabase } from '../lib/supabase'
import { useAuth } from '../composables/useAuth'

const { user, isAdmin } = useAuth()

/** 10:00–20:00 以小時為一格：10:00 … 19:00（與 DB timeslot 一致） */
const SLOT_KEYS = [
  '10:00',
  '11:00',
  '12:00',
  '13:00',
  '14:00',
  '15:00',
  '16:00',
  '17:00',
  '18:00',
  '19:00',
]

const viewMonth = ref(startOfMonth(new Date()))
const selectedDate = ref(null)
const monthBookings = ref([])
const bookingsLoading = ref(false)
const bookingsError = ref('')

const confirmOpen = ref(false)
const confirmKind = ref('book')
const pendingSlot = ref(null)
const pendingBooking = ref(null)
const actionLoading = ref(false)
const actionError = ref('')

function startOfMonth(d) {
  return new Date(d.getFullYear(), d.getMonth(), 1)
}

function toYMD(d) {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

function parseYMD(str) {
  const [y, m, d] = str.split('-').map(Number)
  return new Date(y, m - 1, d)
}

const weekdayLabels = ['日', '一', '二', '三', '四', '五', '六']

const calendarTitle = computed(() => {
  const y = viewMonth.value.getFullYear()
  const m = viewMonth.value.getMonth() + 1
  return `${y} 年 ${m} 月`
})

const calendarCells = computed(() => {
  const y = viewMonth.value.getFullYear()
  const m = viewMonth.value.getMonth()
  const first = new Date(y, m, 1)
  const startPad = first.getDay()
  const daysInMonth = new Date(y, m + 1, 0).getDate()
  const cells = []
  for (let i = 0; i < startPad; i++) cells.push({ type: 'pad' })
  for (let d = 1; d <= daysInMonth; d++) {
    cells.push({ type: 'day', date: new Date(y, m, d) })
  }
  return cells
})

const selectedYMD = computed(() =>
  selectedDate.value ? toYMD(selectedDate.value) : null
)

/** key: "YYYY-MM-DD_HH:mm" -> 預約列 */
const bookingMap = computed(() => {
  const map = new Map()
  for (const row of monthBookings.value) {
    const key = `${row.date}_${row.timeslot}`
    map.set(key, row)
  }
  return map
})

function bookingForSlot(ymd, slotKey) {
  return bookingMap.value.get(`${ymd}_${slotKey}`) ?? null
}

function isPastDay(d) {
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  const x = new Date(d)
  x.setHours(0, 0, 0, 0)
  return x < today
}

function isSlotInPast(d, slotKey) {
  const [h] = slotKey.split(':').map(Number)
  const t = new Date(d)
  t.setHours(h, 0, 0, 0)
  return t.getTime() < Date.now()
}

async function fetchMonthBookings() {
  bookingsError.value = ''
  bookingsLoading.value = true
  const y = viewMonth.value.getFullYear()
  const m = viewMonth.value.getMonth()
  const from = toYMD(new Date(y, m, 1))
  const to = toYMD(new Date(y, m + 1, 0))

  const { data, error } = await supabase
    .from('bookings')
    .select('id, user_id, date, timeslot, status, created_at')
    .gte('date', from)
    .lte('date', to)
    .neq('status', 'cancelled')
    .order('date', { ascending: true })
    .order('timeslot', { ascending: true })

  bookingsLoading.value = false
  if (error) {
    bookingsError.value = error.message
    monthBookings.value = []
    return
  }
  monthBookings.value = data ?? []
}

watch(
  viewMonth,
  () => {
    fetchMonthBookings()
    const sel = selectedDate.value
    if (sel && (sel.getFullYear() !== viewMonth.value.getFullYear() || sel.getMonth() !== viewMonth.value.getMonth())) {
      selectedDate.value = null
    }
  },
  { immediate: true }
)

function prevMonth() {
  const d = new Date(viewMonth.value)
  d.setMonth(d.getMonth() - 1)
  viewMonth.value = startOfMonth(d)
}

function nextMonth() {
  const d = new Date(viewMonth.value)
  d.setMonth(d.getMonth() + 1)
  viewMonth.value = startOfMonth(d)
}

function selectDay(dayDate) {
  if (isPastDay(dayDate)) return
  selectedDate.value = dayDate
}

function slotLabel(slotKey) {
  const [h] = slotKey.split(':').map(Number)
  const nextH = h + 1
  return `${String(h).padStart(2, '0')}:00–${String(nextH).padStart(2, '0')}:00`
}

function openBookConfirm(slotKey) {
  if (!user.value || !selectedYMD.value) return
  pendingSlot.value = slotKey
  pendingBooking.value = null
  confirmKind.value = 'book'
  actionError.value = ''
  confirmOpen.value = true
}

function openCancelConfirm(booking) {
  pendingBooking.value = booking
  pendingSlot.value = booking.timeslot
  confirmKind.value = 'cancel'
  actionError.value = ''
  confirmOpen.value = true
}

function closeConfirm() {
  if (actionLoading.value) return
  confirmOpen.value = false
  pendingSlot.value = null
  pendingBooking.value = null
}

async function confirmAction() {
  if (!user.value) return
  actionError.value = ''
  actionLoading.value = true

  try {
    if (confirmKind.value === 'book') {
      const ymd = selectedYMD.value
      const slotKey = pendingSlot.value
      const { error } = await supabase.from('bookings').insert({
        user_id: user.value.id,
        date: ymd,
        timeslot: slotKey,
        status: 'pending',
      })
      if (error) throw error
    } else if (confirmKind.value === 'cancel' && pendingBooking.value) {
      const { error } = await supabase
        .from('bookings')
        .delete()
        .eq('id', pendingBooking.value.id)
      if (error) throw error
    }
    await fetchMonthBookings()
    closeConfirm()
  } catch (e) {
    actionError.value = e.message ?? String(e)
  } finally {
    actionLoading.value = false
  }
}

function isSelectedDay(d) {
  if (!selectedDate.value) return false
  return toYMD(d) === toYMD(selectedDate.value)
}
</script>

<template>
  <div class="space-y-6">
    <div class="flex flex-wrap items-center justify-between gap-3">
      <h2 class="text-lg font-semibold text-slate-900">預約月曆</h2>
      <div class="flex items-center gap-2">
        <button
          type="button"
          class="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-800 hover:bg-slate-50"
          @click="prevMonth"
        >
          上月
        </button>
        <span class="min-w-[8rem] text-center text-sm font-medium text-slate-800">
          {{ calendarTitle }}
        </span>
        <button
          type="button"
          class="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-800 hover:bg-slate-50"
          @click="nextMonth"
        >
          下月
        </button>
      </div>
    </div>

    <p v-if="bookingsError" class="text-sm text-red-600">{{ bookingsError }}</p>
    <p v-if="bookingsLoading" class="text-sm text-slate-500">載入預約資料…</p>

    <div class="overflow-x-auto rounded-xl border border-slate-200 bg-white">
      <div class="grid grid-cols-7 gap-px bg-slate-200 p-px text-center text-xs font-medium text-slate-600">
        <div
          v-for="w in weekdayLabels"
          :key="w"
          class="bg-slate-50 py-2"
        >
          {{ w }}
        </div>
      </div>
      <div class="grid grid-cols-7 gap-px bg-slate-200 p-px">
        <template v-for="(cell, idx) in calendarCells" :key="idx">
          <div
            v-if="cell.type === 'pad'"
            class="min-h-[3rem] bg-slate-50"
          />
          <button
            v-else
            type="button"
            class="min-h-[3rem] bg-white px-1 py-2 text-sm transition hover:bg-slate-50"
            :class="{
              'ring-2 ring-inset ring-slate-900': isSelectedDay(cell.date),
              'cursor-not-allowed text-slate-300 hover:bg-white': isPastDay(cell.date),
              'font-medium text-slate-900': !isPastDay(cell.date),
            }"
            :disabled="isPastDay(cell.date)"
            @click="selectDay(cell.date)"
          >
            {{ cell.date.getDate() }}
          </button>
        </template>
      </div>
    </div>

    <div
      v-if="selectedDate"
      class="rounded-xl border border-slate-200 bg-white p-5 shadow-sm"
    >
      <h3 class="text-base font-medium text-slate-900">
        {{ toYMD(selectedDate) }}　10:00 – 20:00 時段
      </h3>
      <p class="mt-1 text-sm text-slate-500">
        已佔用為灰色；空白時段可點選預約。
        <span v-if="isAdmin" class="text-amber-800">管理員可強制取消已佔用時段。</span>
      </p>

      <ul class="mt-4 grid gap-2 sm:grid-cols-2">
        <li
          v-for="slotKey in SLOT_KEYS"
          :key="slotKey"
          class="flex flex-wrap items-center gap-2 rounded-lg border border-slate-200 px-3 py-2"
          :class="{
            'bg-slate-100 text-slate-500': bookingForSlot(selectedYMD, slotKey),
            'bg-white': !bookingForSlot(selectedYMD, slotKey),
          }"
        >
          <span class="text-sm font-medium tabular-nums text-slate-800">
            {{ slotLabel(slotKey) }}
          </span>

          <template v-if="bookingForSlot(selectedYMD, slotKey)">
            <span class="text-xs text-slate-500">已預約</span>
            <button
              v-if="isAdmin"
              type="button"
              class="ml-auto rounded-md bg-red-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-red-700"
              @click="openCancelConfirm(bookingForSlot(selectedYMD, slotKey))"
            >
              強制取消
            </button>
          </template>

          <button
            v-else-if="!isSlotInPast(selectedDate, slotKey)"
            type="button"
            class="ml-auto rounded-md bg-slate-900 px-2.5 py-1 text-xs font-medium text-white hover:bg-slate-800"
            @click="openBookConfirm(slotKey)"
          >
            預約
          </button>
          <span v-else class="ml-auto text-xs text-slate-400">已過時段</span>
        </li>
      </ul>
    </div>

    <p v-else class="text-center text-sm text-slate-500">
      請點選上方日期以查看當日 10:00–20:00 時段。
    </p>

    <!-- 確認視窗 -->
    <Teleport to="body">
      <div
        v-if="confirmOpen"
        class="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
        role="dialog"
        aria-modal="true"
        @click.self="closeConfirm"
      >
        <div
          class="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xl"
        >
          <h4 class="text-lg font-semibold text-slate-900">
            {{ confirmKind === 'book' ? '確認預約' : '強制取消預約' }}
          </h4>
          <p class="mt-2 text-sm text-slate-600">
            <template v-if="confirmKind === 'book' && selectedYMD && pendingSlot">
              確定要預約
              <strong>{{ selectedYMD }}</strong>
              的
              <strong>{{ slotLabel(pendingSlot) }}</strong>
              嗎？
            </template>
            <template v-else-if="confirmKind === 'cancel' && pendingBooking">
              確定要強制取消
              <strong>{{ pendingBooking.date }}</strong>
              {{ slotLabel(pendingBooking.timeslot) }}
              的預約嗎？此操作無法復原。
            </template>
          </p>
          <p v-if="actionError" class="mt-2 text-sm text-red-600">
            {{ actionError }}
          </p>
          <div class="mt-6 flex justify-end gap-2">
            <button
              type="button"
              class="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm text-slate-800 hover:bg-slate-50"
              :disabled="actionLoading"
              @click="closeConfirm"
            >
              取消
            </button>
            <button
              type="button"
              class="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-50"
              :disabled="actionLoading"
              @click="confirmAction"
            >
              {{ actionLoading ? '處理中…' : '確認' }}
            </button>
          </div>
        </div>
      </div>
    </Teleport>
  </div>
</template>
