/**
 * AI 多模態辨識路由（API_SPEC.md §6.2）：Gemini 降級鏈 + OpenAI 備援。
 * 需設定 GEMINI_API_KEY 或 OPENAI_API_KEY 環境變數。
 */
import { Hono } from 'hono';
import { recognizeMenuSchema, recognizeCalendarSchema } from '@ordering-master/shared/schemas/menu';
import { ok, fail } from '../lib/http.js';
import { authMiddleware } from '../middleware/auth.js';
import { requireClassAdmin } from '../middleware/requireRole.js';
import type { AppEnv } from '../types.js';

export const aiRoutes = new Hono<AppEnv>();
aiRoutes.use('*', authMiddleware, requireClassAdmin);

interface RecognizeResult {
  provider: string;
  raw: string;
  parsed: unknown;
}

function extractJson(text: string): unknown {
  const cleaned = text
    .replace(/```json/gi, '')
    .replace(/```/g, '')
    .trim();
  const start = cleaned.indexOf('{');
  const end = cleaned.lastIndexOf('}');
  if (start === -1 || end === -1) return cleaned;
  return JSON.parse(cleaned.slice(start, end + 1));
}

async function recognizeWithGemini(
  imageBase64: string,
  mimeType: string,
  prompt: string,
): Promise<RecognizeResult> {
  const key = process.env.GEMINI_API_KEY;
  if (!key) throw new Error('GEMINI_API_KEY 未設定');
  const model = process.env.GEMINI_MODEL ?? 'gemini-1.5-flash';

  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${key}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [
          {
            parts: [
              { text: prompt },
              { inlineData: { mimeType, data: imageBase64 } },
            ],
          },
        ],
      }),
    },
  );
  if (!res.ok) throw new Error(`Gemini API 錯誤：${res.status}`);

  const json: any = await res.json();
  const raw = json.candidates?.[0]?.content?.parts?.[0]?.text ?? '';
  return { provider: 'gemini', raw, parsed: extractJson(raw) };
}

async function recognizeWithOpenai(
  imageBase64: string,
  mimeType: string,
  prompt: string,
): Promise<RecognizeResult> {
  const key = process.env.OPENAI_API_KEY;
  if (!key) throw new Error('OPENAI_API_KEY 未設定');

  const res = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
    body: JSON.stringify({
      model: process.env.OPENAI_MODEL ?? 'gpt-4o-mini',
      messages: [
        {
          role: 'user',
          content: [
            { type: 'text', text: prompt },
            { type: 'image_url', image_url: { url: `data:${mimeType};base64,${imageBase64}` } },
          ],
        },
      ],
    }),
  });
  if (!res.ok) throw new Error(`OpenAI API 錯誤：${res.status}`);

  const json: any = await res.json();
  const raw = json.choices?.[0]?.message?.content ?? '';
  return { provider: 'openai', raw, parsed: extractJson(raw) };
}

async function recognize(
  imageBase64: string,
  mimeType: string,
  prompt: string,
): Promise<RecognizeResult> {
  const provider = process.env.AI_PROVIDER ?? 'gemini';
  try {
    if (provider === 'openai') return await recognizeWithOpenai(imageBase64, mimeType, prompt);
    return await recognizeWithGemini(imageBase64, mimeType, prompt);
  } catch (geminiErr) {
    if (provider === 'gemini') {
      // Gemini 降級鏈：失敗則嘗試 OpenAI 備援
      try {
        return await recognizeWithOpenai(imageBase64, mimeType, prompt);
      } catch {
        throw geminiErr;
      }
    }
    throw geminiErr;
  }
}

// POST /ai/recognize-menu：辨識店家菜單 / 每日內訂月菜單
aiRoutes.post('/ai/recognize-menu', async (c) => {
  const body = await c.req.json().catch(() => null);
  const parsed = recognizeMenuSchema.safeParse(body);
  if (!parsed.success) return fail(c, 422, 'VALIDATION_ERROR', parsed.error.issues[0]?.message ?? '輸入格式錯誤');

  const prompt =
    parsed.data.mode === 'single_store'
      ? '請辨識這張店家菜單，輸出 JSON：{"items":[{"itemName":"品項","basePrice":整數,"isVegetarian":布林,"optionsSchema":[{"name":"選項","priceDelta":整數,"required":布林,"group":"群組"}]}]}。價格單位為新臺幣元，請只回傳 JSON。'
      : '請辨識這張每月內訂菜單，輸出 JSON：{"items":[{"menuDate":"YYYY-MM-DD","vendorName":"廠商","itemName":"餐點","dishDesc":"說明","price":整數}]}。請只回傳 JSON。';

  try {
    const result = await recognize(parsed.data.imageBase64, parsed.data.mimeType, prompt);
    return ok(c, { provider: result.provider, items: result.parsed });
  } catch (e) {
    return fail(c, 400, 'AI_RECOGNIZE_FAILED', (e as Error).message);
  }
});

// POST /ai/recognize-calendar：辨識班級行事曆 / 聯絡簿
aiRoutes.post('/ai/recognize-calendar', async (c) => {
  const body = await c.req.json().catch(() => null);
  const parsed = recognizeCalendarSchema.safeParse(body);
  if (!parsed.success) return fail(c, 422, 'VALIDATION_ERROR', parsed.error.issues[0]?.message ?? '輸入格式錯誤');

  const prompt =
    '請辨識這張行事曆或聯絡簿，輸出 JSON：{"events":[{"eventDate":"YYYY-MM-DD","category":"考試|作業|活動|其他","title":"標題","description":"說明"}]}。請只回傳 JSON。';

  try {
    const result = await recognize(parsed.data.imageBase64, parsed.data.mimeType, prompt);
    return ok(c, { provider: result.provider, events: result.parsed });
  } catch (e) {
    return fail(c, 400, 'AI_RECOGNIZE_FAILED', (e as Error).message);
  }
});
