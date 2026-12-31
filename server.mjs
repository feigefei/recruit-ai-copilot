// Zero-dependency production Node.js server
// Ready for ModelScope Studio (魔搭创空间 Docker 7860), Zeabur, Render, and local `npm start`
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { handleAiRequest } from './api/ai.js';
import { handleWebhookRequest } from './api/webhook.js';
import { handleSubmissionsRequest } from './api/submissions.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DIST_DIR = path.join(__dirname, 'dist');
const MAX_BODY_BYTES = 10 * 1024 * 1024; // 10 MB for screenshots / scanned PDF thumbnails

// Load .env locally if present (Node 20.12+ / 24+)
const envPath = path.join(__dirname, '.env');
if (fs.existsSync(envPath) && typeof process.loadEnvFile === 'function') {
  try {
    process.loadEnvFile(envPath);
  } catch {}
}

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.wasm': 'application/wasm',
  '.woff2': 'font/woff2',
};

// Lightweight per-IP rate limiter for server-hosted LLM calls (protects owner's API quota on public demo URLs)
const RATE_WINDOW_MS = 10 * 60 * 1000; // 10 minutes
const RATE_MAX_REQUESTS = Number(process.env.RATE_LIMIT_MAX || 60);
const ipRequestLog = new Map();

function checkRateLimit(ip) {
  const now = Date.now();
  const timestamps = (ipRequestLog.get(ip) || []).filter((ts) => now - ts < RATE_WINDOW_MS);
  if (timestamps.length >= RATE_MAX_REQUESTS) {
    ipRequestLog.set(ip, timestamps);
    return false;
  }
  timestamps.push(now);
  ipRequestLog.set(ip, timestamps);
  // Prevent unbounded map growth
  if (ipRequestLog.size > 2000) {
    for (const [k, v] of ipRequestLog.entries()) {
      if (v.every((ts) => now - ts >= RATE_WINDOW_MS)) ipRequestLog.delete(k);
    }
  }
  return true;
}

function getClientIp(req) {
  const xff = req.headers['x-forwarded-for'];
  if (typeof xff === 'string' && xff.trim()) {
    return xff.split(',')[0].trim();
  }
  return req.socket?.remoteAddress || 'unknown';
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let totalBytes = 0;
    req.on('data', (chunk) => {
      totalBytes += chunk.length;
      if (totalBytes > MAX_BODY_BYTES) {
        reject(new Error('PAYLOAD_TOO_LARGE'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (chunks.length === 0) return resolve({});
      const raw = Buffer.concat(chunks).toString('utf-8');
      try {
        resolve(JSON.parse(raw));
      } catch {
        resolve({});
      }
    });
    req.on('error', reject);
  });
}

// ModelScope Studio requires listening on 0.0.0.0:7860 by default
const PORT = Number(process.env.PORT || 7860);
const HOST = process.env.HOST || '0.0.0.0';

const server = http.createServer(async (req, res) => {
  const urlObj = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
  const pathname = urlObj.pathname;

  if (pathname === '/health' || pathname === '/healthz') {
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ ok: true, status: 'healthy', port: PORT }));
    return;
  }

  if (pathname === '/api/ai') {
    let body = {};
    if (req.method === 'POST') {
      try {
        body = await readBody(req);
      } catch (err) {
        const isTooLarge = err?.message === 'PAYLOAD_TOO_LARGE';
        res.writeHead(isTooLarge ? 413 : 400, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ ok: false, error: isTooLarge ? '上传图片过大（上限 10MB）' : '请求体格式异常' }));
        return;
      }

      // Only apply quota protection when client relies on server-hosted API Key
      const usingServerKey = !(body?.apiKey && String(body.apiKey).trim());
      if (usingServerKey && !checkRateLimit(getClientIp(req))) {
        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(
          JSON.stringify({
            ok: false,
            rateLimited: true,
            error: '当前访问频次达到演示保护上限，已自动切换至内置智能解析引擎',
          })
        );
        return;
      }
    }

    const result = await handleAiRequest(req.method, body);
    res.writeHead(result.status, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify(result.json));
    return;
  }

  if (pathname === '/api/submissions') {
    let body = {};
    if (req.method === 'POST') {
      try {
        body = await readBody(req);
      } catch {
        res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ ok: false, error: '请求体格式异常' }));
        return;
      }
    }
    const query = Object.fromEntries(urlObj.searchParams.entries());
    const result = await handleSubmissionsRequest(req.method, body, query);
    res.writeHead(result.status, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify(result.json));
    return;
  }

  if (pathname === '/api/webhook') {
    let body = {};
    if (req.method === 'POST') {
      try {
        body = await readBody(req);
      } catch {
        res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ ok: false, error: '请求体格式异常' }));
        return;
      }
    }
    const result = await handleWebhookRequest(req.method, body);
    res.writeHead(result.status, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify(result.json));
    return;
  }

  let filePath = path.join(DIST_DIR, pathname === '/' ? 'index.html' : decodeURIComponent(pathname));
  if (!filePath.startsWith(DIST_DIR)) {
    res.writeHead(403);
    res.end('Forbidden');
    return;
  }

  if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
    filePath = path.join(DIST_DIR, 'index.html');
  }

  if (!fs.existsSync(filePath)) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Build not found. Run `npm run build` first.');
    return;
  }

  const ext = path.extname(filePath).toLowerCase();
  const headers = {
    'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
  };
  if (pathname.startsWith('/assets/')) {
    headers['Cache-Control'] = 'public, max-age=31536000, immutable';
  }
  res.writeHead(200, headers);
  fs.createReadStream(filePath).pipe(res);
});

server.listen(PORT, HOST, () => {
  console.log(`🚀 RecruitAI Copilot production server listening at http://${HOST}:${PORT}`);
});
