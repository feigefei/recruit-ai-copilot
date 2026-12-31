import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import { handleAiRequest } from './api/ai.js';
import { handleWebhookRequest } from './api/webhook.js';
import { handleSubmissionsRequest } from './api/submissions.js';

function readJsonBody(req: any): Promise<any> {
  return new Promise((resolve) => {
    let raw = '';
    req.on('data', (chunk: Buffer) => {
      raw += chunk.toString('utf-8');
    });
    req.on('end', () => {
      if (!raw) return resolve({});
      try {
        resolve(JSON.parse(raw));
      } catch {
        resolve({});
      }
    });
  });
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  Object.assign(process.env, env);

  return {
    plugins: [
      react(),
      {
        name: 'local-api-middleware',
        configureServer(server) {
          server.middlewares.use('/api/ai', async (req, res) => {
            const body = req.method === 'POST' ? await readJsonBody(req) : {};
            const result = await handleAiRequest(req.method, body);
            res.statusCode = result.status;
            res.setHeader('Content-Type', 'application/json; charset=utf-8');
            res.end(JSON.stringify(result.json));
          });

          server.middlewares.use('/api/webhook', async (req, res) => {
            const body = req.method === 'POST' ? await readJsonBody(req) : {};
            const result = await handleWebhookRequest(req.method, body);
            res.statusCode = result.status;
            res.setHeader('Content-Type', 'application/json; charset=utf-8');
            res.end(JSON.stringify(result.json));
          });

          server.middlewares.use('/api/submissions', async (req, res) => {
            const urlObj = new URL(req.url || '/', 'http://localhost');
            const query = Object.fromEntries(urlObj.searchParams.entries());
            const body = req.method === 'POST' ? await readJsonBody(req) : {};
            const result = await handleSubmissionsRequest(req.method, body, query);
            res.statusCode = result.status;
            res.setHeader('Content-Type', 'application/json; charset=utf-8');
            res.end(JSON.stringify(result.json));
          });
        },
      },
    ],
  };
});
