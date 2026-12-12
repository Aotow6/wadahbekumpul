const pool = require('../db/pool');
const { fail } = require('../utils/http');

const SERVICES = {
  classifier: { url: 'CLASSIFIER_URL', key: 'CLASSIFIER_API_KEY', label: 'klasifikasi kategori' },
  busyHours: { url: 'BUSY_HOURS_URL', key: 'BUSY_HOURS_API_KEY', label: 'prediksi jam ramai' },
  promo: { url: 'PROMO_URL', key: 'PROMO_API_KEY', label: 'rekomendasi promo' },
  chatbot: { url: 'CHATBOT_URL', key: 'CHATBOT_API_KEY', label: 'chatbot (Gemini)' },
  chatbotLocal: { url: 'CHATBOT_LOCAL_URL', key: 'CHATBOT_LOCAL_API_KEY', label: 'chatbot lokal' },
};

const AI_LIMIT_PER_MINUTE = 10;

// Batas per akun, dihitung dari ai_logs (tetap berlaku di Vercel yang tanpa memori bersama)
async function assertRateLimit(user) {
  const { rows } = await pool.query(
    "SELECT COUNT(*)::int AS n FROM ai_logs WHERE created_by = $1 AND created_at > now() - interval '1 minute'",
    [user.id]
  );
  if (rows[0].n >= AI_LIMIT_PER_MINUTE) {
    throw fail(429, 'Terlalu banyak permintaan AI. Tunggu sebentar lalu coba lagi.');
  }
}

async function callService(name, path, { method = 'GET', body, query = {}, timeoutMs = 25000 } = {}) {
  const svc = SERVICES[name];
  const baseUrl = process.env[svc.url];
  const apiKey = process.env[svc.key];
  if (!baseUrl || !apiKey) throw fail(503, `Layanan ${svc.label} belum dikonfigurasi di server`);

  const url = new URL(path, baseUrl);
  Object.entries(query).forEach(([k, v]) => {
    if (v !== undefined && v !== null && v !== '') url.searchParams.set(k, String(v));
  });

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const started = Date.now();
  try {
    const res = await fetch(url, {
      method,
      headers: { 'X-API-Key': apiKey, ...(body ? { 'Content-Type': 'application/json' } : {}) },
      body: body ? JSON.stringify(body) : undefined,
      signal: controller.signal,
    });
    const json = await res.json().catch(() => null);
    const latency = Date.now() - started;
    if (!res.ok) {
      const message = json?.message || `status ${res.status}`;
      if (res.status === 400 || res.status === 422) throw Object.assign(fail(400, message), { latency });
      if (res.status === 429) throw Object.assign(fail(429, `Kuota layanan ${svc.label} sedang habis, coba lagi nanti`), { latency });
      throw Object.assign(fail(502, `Layanan ${svc.label} sedang bermasalah`), { latency, detail: message });
    }
    return { json, latency };
  } catch (err) {
    if (err.status) throw err;
    const timeout = err.name === 'AbortError';
    throw Object.assign(
      fail(timeout ? 504 : 502, timeout
        ? `Layanan ${svc.label} terlalu lama merespons`
        : `Layanan ${svc.label} tidak dapat dihubungi`),
      { latency: Date.now() - started, timeout }
    );
  } finally {
    clearTimeout(timer);
  }
}

// Setiap pemanggilan dicatat; kegagalan mencatat tidak boleh menggagalkan fitur
async function logCall({ user, feature, input, output = null, error = null, latency = null, timeout = false, provider }) {
  try {
    const { rows } = await pool.query(
      `INSERT INTO ai_logs (feature, input_text, output_json, provider, call_status, error_message, latency_ms, created_by)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING id`,
      [feature, input, output ? JSON.stringify(output) : null, provider,
       error ? (timeout ? 'TIMEOUT' : 'GAGAL') : 'SUKSES', error, latency, user.id]
    );
    return rows[0].id;
  } catch (err) {
    console.error('Gagal mencatat ai_logs:', err.message);
    return null;
  }
}

async function classifyExpense(user, description) {
  await assertRateLimit(user);
  const meta = { user, feature: 'KATEGORI_PENGELUARAN', input: description, provider: 'expense-classifier' };
  let result;
  try {
    result = await callService('classifier', '/api/v1/expenses/classify', { method: 'POST', body: { description } });
  } catch (err) {
    await logCall({ ...meta, error: err.message, latency: err.latency, timeout: err.timeout });
    throw err;
  }
  const suggestion = result.json?.data;
  const { rows } = await pool.query(
    'SELECT id FROM expense_categories WHERE lower(name) = lower($1)', [suggestion.category]
  );
  const aiLogId = await logCall({ ...meta, output: suggestion, latency: result.latency });
  return { ...suggestion, category_id: rows[0]?.id ?? null, ai_log_id: aiLogId };
}

async function forecastBusyHours(query) {
  const { json } = await callService('busyHours', '/api/v1/forecast/busy-hours', { query });
  return json.data;
}

async function promoRecommendations(query) {
  const { json } = await callService('promo', '/api/v1/promos/recommendations', { query, timeoutMs: 30000 });
  return json.data;
}

// engine: 'gemini' (Gemini, jawaban bebas) atau 'local' (model lokal TF-IDF, tanpa Gemini)
async function chat(user, { question, days, as_of, engine = 'gemini' }) {
  await assertRateLimit(user);
  const isLocal = engine === 'local';
  const meta = {
    user, feature: 'LAINNYA', input: question,
    provider: isLocal ? 'chatbot-lokal' : 'chatbot-gemini',
  };
  let result;
  try {
    result = await callService(isLocal ? 'chatbotLocal' : 'chatbot', '/api/v1/chat', {
      method: 'POST',
      body: { question, days, ...(as_of ? { as_of } : {}) },
      timeoutMs: 45000,
    });
  } catch (err) {
    await logCall({ ...meta, error: err.message, latency: err.latency, timeout: err.timeout });
    throw err;
  }
  // Layanan mengirim field di level atas (answer, intent, ...) atau di dalam data
  const body = result.json?.data ?? result.json ?? {};
  const output = {
    engine,
    answer: body.answer,
    intent: body.intent ?? null,
    confidence: body.confidence ?? null,
    alasan: body.alasan ?? null,
    rute: body.rute ?? null,
    source: body.source ?? (isLocal ? 'lokal' : null),
    warning: body.warning ?? null,
    data_period: body.data_period ?? null,
  };
  await logCall({ ...meta, output, latency: result.latency });
  return output;
}

module.exports = { classifyExpense, forecastBusyHours, promoRecommendations, chat };
