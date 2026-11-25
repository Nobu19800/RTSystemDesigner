import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { localSessions } from './local-sessions.js';

export default defineConfig(({ command, mode }) => ({
  plugins: [
    react(),
    ...(command === 'serve' && mode === 'local-integration' ? [localSessions()] : []),
  ],

  base: '/RTSystemDesigner/',
}));
