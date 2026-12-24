// MISOL AI — локальный сервер и защищённый прокси к OpenAI Responses API
// Требуется Node.js 20 или новее. API-ключ хранится только в .env на компьютере.
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

function loadEnv() {
  const envPath = path.join(__dirname, '.env');
  if (!fs.existsSync(envPath)) return;
  for (const line of fs.readFileSync(envPath, 'utf8').split(/\r?\n/)) {
    const match = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
    if (match && !process.env[match[1]]) process.env[match[1]] = match[2].replace(/^['"]|['"]$/g, '');
  }
}
loadEnv();

const PORT = Number(process.env.PORT || 3000);
const API_KEY = process.env.OPENAI_API_KEY;
const MODEL = process.env.OPENAI_MODEL || 'gpt-6.3-astra';
const ROOT = __dirname;
const MIME = { '.html':'text/html; charset=utf-8', '.css':'text/css; charset=utf-8', '.js':'text/javascript; charset=utf-8', '.json':'application/json; charset=utf-8', '.png':'image/png', '.jpg':'image/jpeg', '.jpeg':'image/jpeg', '.svg':'image/svg+xml', '.ico':'image/x-icon' };

function send(res, status, data) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(data));
}
function readBody(req) {
  return new Promise((resolve, reject) => {
    let body = ''; req.on('data', chunk => { body += chunk; if (body.length > 20000) reject(new Error('Слишком большой запрос')); });
    req.on('end', () => { try { resolve(JSON.parse(body || '{}')); } catch { reject(new Error('Некорректный JSON')); } });
    req.on('error', reject);
  });
}
function extractAnswer(data) {
  if (data.output_text) return data.output_text;
  const chunks = [];
  for (const item of (data.output || [])) for (const content of (item.content || [])) if (content.type === 'output_text' && content.text) chunks.push(content.text);
  return chunks.join('\n');
}
function extractSources(data) {
  const found = new Map();
  for (const item of (data.output || [])) for (const content of (item.content || [])) {
    for (const annotation of (content.annotations || [])) {
      const url = annotation.url || annotation.url_citation?.url;
      if (url && /^https?:\/\//i.test(url)) found.set(url, { url, title: annotation.title || annotation.url_citation?.title || url });
    }
  }
  return [...found.values()].slice(0, 8);
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  if (req.method === 'POST' && url.pathname === '/api/ask') {
    if (!API_KEY) return send(res, 503, { error: 'Не задан OPENAI_API_KEY. Создай файл .env по образцу .env.example и добавь API-ключ.' });
    try {
      const { question, mode } = await readBody(req);
      if (typeof question !== 'string' || !question.trim()) return send(res, 400, { error: 'Напиши вопрос или название препарата.' });
      const safeQuestion = question.trim().slice(0, 4000);
      const medicineInstructions = `Ты — MISOL AI, медицинский информационный помощник для пользователя из Казахстана. Пользователь вводит торговое название, международное название, действующее вещество или вопрос о препарате. ОБЯЗАТЕЛЬНО используй web_search для поиска актуальных сведений. В первую очередь ищи официальные источники Казахстана: Государственный реестр лекарственных средств/НЦЭЛС и медицинских изделий РК, официальные инструкции производителя, государственные медицинские источники. Если точного совпадения нет, не выдумывай и скажи об этом. Различай торговые названия, формы выпуска и варианты состава. Для найденного препарата укажи: точное название, действующее вещество, форму/состав (если подтверждено), для чего применяется, важные противопоказания и побочные реакции, особые предупреждения, статус/регистрацию в Казахстане только если это подтверждено источником. Приводи ссылки/названия источников. Не назначай дозы, не диагностируй, не предписывай начинать/отменять/менять лечение. Если состав зависит от варианта упаковки — попроси уточнить вариант. Отвечай по-русски понятным языком. Отделяй подтверждённые сведения от того, что не удалось проверить.`;
      const chatInstructions = `Ты — MISOL AI, дружелюбный медицинский информационный помощник. Отвечай по-русски понятно и структурированно. Для актуальных медицинских фактов и лекарств используй web_search и указывай источники. Не ставь диагноз, не назначай лечение, дозировки и не советуй самостоятельно начинать, отменять или менять лекарства. При опасных симптомах советуй срочно обратиться за медицинской помощью. Если данных недостаточно, честно скажи об этом.`;
      const payload = {
        model: MODEL,
        instructions: mode === 'medicine' ? medicineInstructions : chatInstructions,
        tools: [{ type: 'web_search' }],
        input: safeQuestion,
        max_output_tokens: 1400
      };
      const apiResponse = await fetch('https://api.openai.com/v1/responses', {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${API_KEY}`, 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      const result = await apiResponse.json().catch(() => ({}));
      if (!apiResponse.ok) {
        const detail = result.error?.message || `OpenAI API вернул ошибку ${apiResponse.status}`;
        return send(res, apiResponse.status, { error: detail });
      }
      const answer = extractAnswer(result);
      if (!answer) return send(res, 502, { error: 'Модель не вернула текстовый ответ. Проверь выбранную модель и доступ API.' });
      return send(res, 200, { answer, sources: extractSources(result) });
    } catch (error) {
      console.error(error);
      return send(res, 500, { error: error.message || 'Внутренняя ошибка сервера.' });
    }
  }

  if (req.method !== 'GET' && req.method !== 'HEAD') return send(res, 405, { error: 'Метод не поддерживается.' });
  let pathname = decodeURIComponent(url.pathname === '/' ? '/index.html' : url.pathname);
  const filePath = path.resolve(ROOT, '.' + pathname);
  if (!filePath.startsWith(ROOT + path.sep) && filePath !== path.join(ROOT, 'index.html')) return send(res, 403, { error: 'Forbidden' });
  fs.readFile(filePath, (error, content) => {
    if (error) { res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }); return res.end('Файл не найден: ' + pathname); }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(filePath).toLowerCase()] || 'application/octet-stream' });
    if (req.method === 'HEAD') return res.end();
    res.end(content);
  });
});
server.listen(PORT, () => console.log(`MISOL AI запущен: http://localhost:${PORT}`));
