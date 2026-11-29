/**
 * 每小時自動排程 Worker（ARCHITECTURE.md §4 cron/hourly）：
 *   開放通知、1 小時前截止提醒、逾時催繳、行事曆提醒、固定店家展開。
 * 由外部排程器（如 Vercel Cron / node-cron）呼叫 runHourly()。
 */
import { supabase } from '../lib/supabase.js';
import { sendPushToClass, sendPush } from '../lib/push.js';
import { getIsoWeekLabel, parseUtc8Date } from '@ordering-master/shared/domain/datetime';

export async function runHourly(): Promise<void> {
  await notifyOpenSessions();
  await remindCutoff();
  await remindOverdue();
  await remindCalendar();
  await expandRecurring();
}

/** 已開放且未通知的場次 → 發送開放推播 */
async function notifyOpenSessions(): Promise<void> {
  const { data: sessions } = await supabase
    .from('sessions')
    .select('id, class_id')
    .eq('is_open', true)
    .eq('open_notified', false);

  for (const s of sessions ?? []) {
    await sendPushToClass(s.class_id, '訂餐開放', '新的訂餐場次已開放');
    await supabase.from('sessions').update({ open_notified: true }).eq('id', s.id);
  }
}

/** 距截止 1 小時內且未提醒 → 發送截止提醒 */
async function remindCutoff(): Promise<void> {
  const now = new Date();
  const inOneHour = new Date(now.getTime() + 60 * 60 * 1000);

  const { data: sessions } = await supabase
    .from('sessions')
    .select('id, class_id')
    .eq('is_open', true)
    .eq('cutoff_notified', false)
    .gt('cutoff_time', now.toISOString())
    .lte('cutoff_time', inOneHour.toISOString());

  for (const s of sessions ?? []) {
    await sendPushToClass(s.class_id, '訂餐即將截止', '請於 1 小時內完成訂餐');
    await supabase.from('sessions').update({ cutoff_notified: true }).eq('id', s.id);
  }
}

/** 逾時未繳催繳（依各班 overdue_reminder_hours） */
async function remindOverdue(): Promise<void> {
  const { data: classes } = await supabase.from('classes').select('id, overdue_reminder_hours');

  for (const klass of classes ?? []) {
    const threshold = new Date(Date.now() - klass.overdue_reminder_hours * 60 * 60 * 1000).toISOString();

    const { data: orders } = await supabase
      .from('orders')
      .select('id, user_id')
      .eq('class_id', klass.id)
      .eq('is_deleted', false)
      .in('payment_status', ['UnpaidCash', 'PartiallyPaid'])
      .lt('created_at', threshold)
      .or('last_overdue_notified_at.is.null,last_overdue_notified_at.lt.' + threshold);

    for (const order of orders ?? []) {
      const { data: tokens } = await supabase
        .from('push_tokens')
        .select('expo_push_token')
        .eq('user_id', order.user_id);
      if (tokens && tokens.length > 0) {
        await sendPush(
          tokens.map((t: any) => ({ to: t.expo_push_token, title: '繳費提醒', body: '您有尚未結清的餐費，請儘速繳納' })),
        );
      }
      await supabase.from('orders').update({ last_overdue_notified_at: new Date().toISOString() }).eq('id', order.id);
    }
  }
}

/** 明日行事曆提醒（考試 / 作業） */
async function remindCalendar(): Promise<void> {
  const tomorrow = new Date(Date.now() + 86400000).toISOString().slice(0, 10);

  const { data: events } = await supabase
    .from('calendar_events')
    .select('id, class_id, title')
    .eq('event_date', tomorrow)
    .eq('reminded', false)
    .in('category', ['考試', '作業']);

  for (const event of events ?? []) {
    await sendPushToClass(event.class_id, '明日提醒', `明日：${event.title}`);
    await supabase.from('calendar_events').update({ reminded: true }).eq('id', event.id);
  }
}

/** 固定店家展開：未來 14 天（跳過放假日）自動建立草稿場次 */
async function expandRecurring(): Promise<void> {
  const { data: recurring } = await supabase.from('recurring_schedules').select('*');

  for (const rule of recurring ?? []) {
    const { data: holidays } = await supabase
      .from('holidays')
      .select('holiday_date')
      .eq('class_id', rule.class_id);
    const holidaySet = new Set((holidays ?? []).map((h: any) => h.holiday_date));

    for (let i = 0; i < 14; i += 1) {
      const date = new Date(Date.now() + i * 86400000).toISOString().slice(0, 10);
      if (holidaySet.has(date)) continue;

      const [hh, mm] = rule.cutoff_hhmm.split(':');
      const cutoff = new Date(`${date}T${hh}:${mm}:00+08:00`).toISOString();

      const { count } = await supabase
        .from('sessions')
        .select('*', { count: 'exact', head: true })
        .eq('class_id', rule.class_id)
        .eq('store_id', rule.store_id)
        .eq('order_date', date);
      if ((count ?? 0) > 0) continue;

      await supabase.from('sessions').insert({
        school_id: rule.school_id,
        class_id: rule.class_id,
        store_id: rule.store_id,
        order_date: date,
        week_label: getIsoWeekLabel(parseUtc8Date(date)),
        cutoff_time: cutoff,
        is_open: false,
      });
    }
  }
}
