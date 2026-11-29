/**
 * Expo Push Service 推送封裝（best-effort，失敗不拋錯）。
 * 對應 ARCHITECTURE.md：Expo Push（APNs / FCM 統一推播）。
 */

export interface PushMessage {
  to: string;
  title: string;
  body: string;
  data?: Record<string, unknown>;
}

export async function sendPush(messages: PushMessage[]): Promise<void> {
  if (messages.length === 0) return;

  const payload = messages.map((m) => ({
    to: m.to,
    title: m.title,
    body: m.body,
    data: m.data ?? {},
    sound: 'default',
  }));

  try {
    const res = await fetch('https://exp.host/--/api/v2/push/send', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      console.error('[push] Expo API 回應異常', res.status, await res.text());
    }
  } catch (err) {
    console.error('[push] 發送失敗', err);
  }
}

/** 對指定班級全體成員發送推播（依 push_tokens 表） */
export async function sendPushToClass(
  classId: string,
  title: string,
  body: string,
  data?: Record<string, unknown>,
): Promise<void> {
  const { supabase } = await import('./supabase.js');
  const { data: tokens, error } = await supabase
    .from('push_tokens')
    .select('expo_push_token')
    .eq('class_id', classId);

  if (error || !tokens) {
    console.error('[push] 查詢推播 Token 失敗', error);
    return;
  }

  const messages: PushMessage[] = tokens.map((t: { expo_push_token: string }) => ({
    to: t.expo_push_token,
    title,
    body,
    data,
  }));

  await sendPush(messages);
}
