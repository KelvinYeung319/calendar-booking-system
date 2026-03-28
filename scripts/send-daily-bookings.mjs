/**
 * 每日預約摘要：查詢「指定時區的今天」之 bookings，並以 Resend 寄給管理員。
 * 環境變數由 GitHub Secrets 或本機（勿提交）提供，不可寫死在程式碼。
 *
 * 必要：
 *   SUPABASE_URL
 *   SUPABASE_SERVICE_ROLE_KEY  （後台排程需略過 RLS 讀取全部預約；勿用 anon key）
 *   RESEND_API_KEY
 *   RESEND_FROM_EMAIL          （Resend 已驗證網域之寄件地址，或測試用 onboarding@resend.dev）
 *   NOTIFY_EMAIL               （管理員收件信箱，可逗號分隔多個）
 *
 * 選用：
 *   TIMEZONE（預設 Asia/Taipei）— 決定「今天」的日期
 *   RESEND_FROM_NAME
 *
 * Resend 免費額度請以官網為準：https://resend.com
 */

import { createClient } from '@supabase/supabase-js'

function requireEnv(name) {
  const v = process.env[name]
  if (!v || !String(v).trim()) {
    throw new Error(`缺少環境變數: ${name}`)
  }
  return v.trim()
}

/** @param {string} timeZone IANA 時區 */
function todayYmd(timeZone) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date())
  const y = parts.find((p) => p.type === 'year')?.value
  const m = parts.find((p) => p.type === 'month')?.value
  const d = parts.find((p) => p.type === 'day')?.value
  if (!y || !m || !d) throw new Error('無法計算今日日期（時區）')
  return `${y}-${m}-${d}`
}

async function fetchTodayBookings(supabase, ymd) {
  const { data: rows, error } = await supabase
    .from('bookings')
    .select('id, user_id, date, timeslot, status, created_at')
    .eq('date', ymd)
    .neq('status', 'cancelled')
    .order('timeslot', { ascending: true })

  if (error) throw error
  const list = rows ?? []
  if (list.length === 0) {
    return { bookings: [], profilesById: new Map() }
  }

  const userIds = [...new Set(list.map((b) => b.user_id).filter(Boolean))]
  const { data: profiles, error: pErr } = await supabase
    .from('profiles')
    .select('id, email, phone')
    .in('id', userIds)

  if (pErr) throw pErr

  const profilesById = new Map((profiles ?? []).map((p) => [p.id, p]))
  return { bookings: list, profilesById }
}

function buildPlainBody(ymd, bookings, profilesById) {
  const lines = [
    `預約日曆 — ${ymd} 預約清單`,
    `共 ${bookings.length} 筆`,
    '',
  ]
  if (bookings.length === 0) {
    lines.push('（今日尚無預約）')
    return lines.join('\n')
  }

  for (const b of bookings) {
    const p = profilesById.get(b.user_id)
    const who = p
      ? [p.email, p.phone].filter(Boolean).join(' / ') || b.user_id
      : b.user_id
    lines.push(
      `- ${b.timeslot} ｜ ${b.status} ｜ ${who} ｜ booking_id=${b.id}`
    )
  }
  return lines.join('\n')
}

/**
 * @see https://resend.com/docs/api-reference/emails/send-email
 */
async function sendResend({ toEmails, fromEmail, fromName, subject, text }) {
  const apiKey = requireEnv('RESEND_API_KEY')
  const from = fromName
    ? `${fromName} <${fromEmail}>`
    : fromEmail

  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      from,
      to: toEmails,
      subject,
      text,
    }),
  })

  if (!res.ok) {
    const errText = await res.text()
    throw new Error(`Resend HTTP ${res.status}: ${errText}`)
  }
}

async function main() {
  const timeZone = process.env.TIMEZONE || 'Asia/Taipei'
  const ymd = todayYmd(timeZone)

  const supabaseUrl = requireEnv('SUPABASE_URL')
  const serviceKey = requireEnv('SUPABASE_SERVICE_ROLE_KEY')
  const supabase = createClient(supabaseUrl, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  })

  const { bookings, profilesById } = await fetchTodayBookings(supabase, ymd)
  const body = buildPlainBody(ymd, bookings, profilesById)

  const notifyRaw = requireEnv('NOTIFY_EMAIL')
  const toEmails = notifyRaw
    .split(/[,;\s]+/)
    .map((s) => s.trim())
    .filter(Boolean)

  const fromEmail = requireEnv('RESEND_FROM_EMAIL')
  const fromName = process.env.RESEND_FROM_NAME || ''

  const subject = `[預約日曆] ${ymd} 共 ${bookings.length} 筆`

  await sendResend({
    toEmails,
    fromEmail,
    fromName,
    subject,
    text: body,
  })

  console.log(`已寄出：${ymd}，${bookings.length} 筆 → ${toEmails.join(', ')}`)
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
