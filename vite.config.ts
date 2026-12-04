import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { bundledLicenses } from './bundled-licenses.js';
import { localSessions } from './local-sessions.js';

export default defineConfig(({ command, mode }) => ({
  plugins: [
    react(),
    bundledLicenses(),
    ...(command === 'serve' && mode === 'local-integration' ? [localSessions()] : []),
  ],

  // The session middleware applies its own origin policy, including preflights.
  ...(mode === 'local-integration' ? { server: { cors: false } } : {}),
  base: '/RTSystemDesigner/',
}));
