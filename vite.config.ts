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

  base: '/RTSystemDesigner/',
}));
