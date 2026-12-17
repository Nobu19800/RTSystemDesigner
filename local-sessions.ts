import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import express from 'express';
import type { Plugin } from 'vite';

const pagesOrigin = 'https://nobu19800.github.io';

function hasComposition(body: unknown): body is Record<string, unknown> {
  if (!body || typeof body !== 'object') return false;
  const session = body as Record<string, unknown>;
  return typeof session.name === 'string'
    && typeof session.description === 'string'
    && Array.isArray(session.components)
    && Array.isArray(session.edges);
}

export function localSessions(): Plugin {
  return {
    name: 'local-session-api',
    configureServer({ middlewares, config }) {
      for (const kind of ['orin', 'ros1']) {
        middlewares.use(`${config.base}catalog/${kind}_catalog.json`, async (req, res, next) => {
          if (req.method !== 'GET') return next();
          try {
            const catalog = await readFile(resolve(config.root, `../RTC-Agent-Tools/catalog/${kind}_catalog.json`));
            res.setHeader('Content-Type', 'application/json; charset=utf-8');
            res.end(catalog);
          } catch {
            res.statusCode = 404;
            res.end();
          }
        });
      }
      const sessions = new Map<string, Record<string, unknown>>();
      const api = express();
      api.use((req, res, next) => {
        const host = req.get('host') ?? '';
        if (!/^(127\.0\.0\.1|localhost)(:\d+)?$/.test(host)) {
          res.sendStatus(403);
          return;
        }
        const origin = req.get('origin');
        if (origin && origin !== pagesOrigin && origin !== `http://${host}`) {
          res.sendStatus(403);
          return;
        }
        res.vary('Origin');
        if (origin === pagesOrigin) {
          res.set('Access-Control-Allow-Origin', pagesOrigin);
          res.set('Access-Control-Allow-Methods', 'GET, POST, PUT, OPTIONS');
          res.set('Access-Control-Allow-Headers', 'Content-Type');
        }
        if (req.method === 'OPTIONS') {
          res.sendStatus(204);
          return;
        }
        next();
      });
      api.use(express.json({ limit: '2mb' }));

      api.post('/', (req, res) => {
        const session = req.body;
        if (!hasComposition(session) || session.version !== 2
          || typeof session.id !== 'string' || !session.id.trim()) {
          res.status(400).json({ error: 'Expected a version 2 composition' });
          return;
        }
        const sessionId = randomUUID();
        sessions.set(sessionId, session);
        const localPort = req.socket.localPort ?? 5173;
        const pagesUrl = new URL('/RTSystemDesigner/', pagesOrigin);
        pagesUrl.search = new URLSearchParams({
          session: sessionId,
          sessionServer: 'local',
          sessionPort: String(localPort),
        }).toString();
        res.status(201).json({
          sessionId,
          designerUrl: `http://${req.get('host')}/RTSystemDesigner/?session=${sessionId}`,
          pagesDesignerUrl: pagesUrl.href,
        });
      });

      api.get('/:id', (req, res) => {
        const session = sessions.get(req.params.id);
        if (!session) {
          res.status(404).json({ error: 'Session not found' });
          return;
        }
        res.json(session);
      });

      api.put('/:id', (req, res) => {
        const session = sessions.get(req.params.id);
        if (!session) {
          res.status(404).json({ error: 'Session not found' });
          return;
        }
        if (!hasComposition(req.body)) {
          res.status(400).json({ error: 'Expected a composition' });
          return;
        }
        const { name, description, components, edges } = req.body;
        sessions.set(req.params.id, { ...session, name, description, components, edges });
        res.sendStatus(204);
      });

      middlewares.use('/api/sessions', api);
    },
  };
}
