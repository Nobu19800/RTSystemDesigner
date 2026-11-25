import { randomUUID } from 'node:crypto';
import express from 'express';
import type { Plugin } from 'vite';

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
    configureServer({ middlewares }) {
      const sessions = new Map<string, Record<string, unknown>>();
      const api = express();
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
        res.status(201).json({
          sessionId,
          designerUrl: `http://${req.get('host')}/RTSystemDesigner/?session=${sessionId}`,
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
