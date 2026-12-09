// @spec PROMPT-04, SEC-01
import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname);

const ALLOWED_TOP_DIRS = new Set(['demo', 'src', 'docs', 'tests']);

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8',
  '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.txt': 'text/plain; charset=utf-8'
};

function sendJson(res, statusCode, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store'
  });
  res.end(body);
}

async function readJsonBody(req, maxBytes = 1024 * 1024) {
  const chunks = [];
  let total = 0;
  for await (const chunk of req) {
    total += chunk.length;
    if (total > maxBytes) {
      throw new Error('Request payload exceeds maximum allowed size.');
    }
    chunks.push(chunk);
  }
  const raw = Buffer.concat(chunks).toString('utf8');
  return raw ? JSON.parse(raw) : {};
}

async function handleLlmProxy(req, res) {
  let body;
  try {
    body = await readJsonBody(req);
  } catch (err) {
    return sendJson(res, 400, {
      error: {
        code: 'ERR_INVALID_REQUEST',
        message: err.message || 'Invalid JSON request body.'
      }
    });
  }

  const { endpoint, apiKey, model, messages, temperature = 0.2, timeoutMs = 15000 } = body || {};
  if (!endpoint || typeof endpoint !== 'string') {
    return sendJson(res, 400, {
      error: {
        code: 'ERR_INVALID_CONFIG',
        message: 'Missing target LLM endpoint.'
      }
    });
  }

  let parsedUrl;
  try {
    parsedUrl = new URL(endpoint);
  } catch {
    return sendJson(res, 400, {
      error: {
        code: 'ERR_INVALID_CONFIG',
        message: 'Invalid target LLM endpoint URL.'
      }
    });
  }

  if (!['http:', 'https:'].includes(parsedUrl.protocol)) {
    return sendJson(res, 400, {
      error: {
        code: 'ERR_INVALID_CONFIG',
        message: 'Only HTTP/HTTPS LLM endpoints are allowed.'
      }
    });
  }

  if (!Array.isArray(messages) || messages.length === 0) {
    return sendJson(res, 400, {
      error: {
        code: 'ERR_INVALID_REQUEST',
        message: 'messages array is required.'
      }
    });
  }

  const controller = new AbortController();
  const safeTimeout = Math.max(1000, Math.min(60000, Number(timeoutMs) || 15000));
  const timer = setTimeout(() => controller.abort(), safeTimeout);

  try {
    const headers = {
      'Content-Type': 'application/json'
    };
    if (apiKey) {
      headers.Authorization = `Bearer ${apiKey}`;
    }

    const upstream = await fetch(parsedUrl.toString(), {
      method: 'POST',
      headers,
      signal: controller.signal,
      body: JSON.stringify({
        model: model || 'gpt-4o-mini',
        messages,
        temperature
      })
    });

    const text = await upstream.text();
    let parsed = null;
    try {
      parsed = JSON.parse(text);
    } catch {
      parsed = { raw: text };
    }

    if (!upstream.ok) {
      const code = upstream.status === 429 ? 'ERR_MODEL_RATE_LIMIT' : 'ERR_MODEL_UNAVAILABLE';
      return sendJson(res, upstream.status, {
        error: {
          code,
          status: upstream.status,
          message: parsed?.error?.message || `Upstream LLM returned HTTP ${upstream.status}`,
          details: parsed
        }
      });
    }

    return sendJson(res, 200, parsed);
  } catch (err) {
    const isTimeout = err?.name === 'AbortError';
    return sendJson(res, isTimeout ? 504 : 502, {
      error: {
        code: isTimeout ? 'ERR_MODEL_TIMEOUT' : 'ERR_MODEL_UNAVAILABLE',
        message: isTimeout ? 'Upstream LLM request timed out.' : err?.message || 'Upstream request failed.'
      }
    });
  } finally {
    clearTimeout(timer);
  }
}

function resolveStaticPath(requestPathname) {
  let cleanPath = decodeURIComponent(requestPathname);
  if (cleanPath === '/' || cleanPath === '') {
    cleanPath = '/index.html';
  }
  const normalized = path.posix.normalize(cleanPath);
  if (normalized.includes('..')) {
    return null;
  }
  const trimmed = normalized.replace(/^\/+/, '');
  const topDir = trimmed.split('/')[0];
  if (trimmed !== 'index.html' && !ALLOWED_TOP_DIRS.has(topDir)) {
    return null;
  }
  const absolute = path.resolve(ROOT_DIR, trimmed);
  if (!absolute.startsWith(ROOT_DIR + path.sep)) {
    return null;
  }
  return absolute;
}

export function createAppServer() {
  return http.createServer(async (req, res) => {
    const reqUrl = new URL(req.url || '/', `http://${req.headers.host || '127.0.0.1'}`);

    if (req.method === 'GET' && reqUrl.pathname === '/health') {
      return sendJson(res, 200, { status: 'ok' });
    }

    if (req.method === 'POST' && reqUrl.pathname === '/api/llm-proxy') {
      return handleLlmProxy(req, res);
    }

    if (req.method !== 'GET' && req.method !== 'HEAD') {
      return sendJson(res, 405, { error: { code: 'ERR_METHOD_NOT_ALLOWED', message: 'Method not allowed' } });
    }

    let filePath;
    try {
      filePath = resolveStaticPath(reqUrl.pathname);
    } catch {
      return sendJson(res, 400, { error: { code: 'ERR_BAD_PATH', message: 'Malformed request path' } });
    }

    if (!filePath) {
      return sendJson(res, 404, { error: { code: 'ERR_NOT_FOUND', message: 'Resource not found' } });
    }

    try {
      let stat = await fs.stat(filePath);
      if (stat.isDirectory()) {
        filePath = path.join(filePath, 'index.html');
        stat = await fs.stat(filePath);
      }
      const ext = path.extname(filePath).toLowerCase();
      const contentType = MIME_TYPES[ext] || 'application/octet-stream';
      const content = await fs.readFile(filePath);
      res.writeHead(200, {
        'Content-Type': contentType,
        'Content-Length': content.byteLength,
        'Cache-Control': 'no-cache'
      });
      if (req.method === 'HEAD') {
        res.end();
      } else {
        res.end(content);
      }
    } catch {
      return sendJson(res, 404, { error: { code: 'ERR_NOT_FOUND', message: 'File not found' } });
    }
  });
}

const isDirectRun = process.argv[1] && path.resolve(process.argv[1]) === __filename;
if (isDirectRun) {
  const port = Number(process.env.PORT || 4173);
  const host = process.env.HOST || '127.0.0.1';
  const server = createAppServer();
  server.listen(port, host, () => {
    console.log(`Space AI Assistant Demo Server listening at http://${host}:${port}`);
  });
}
