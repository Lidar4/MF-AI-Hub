import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

/**
 * Two projects:
 *  - "client": React component tests in a jsdom environment.
 *  - "server": API, database, security and adapter tests against real code
 *              (in-memory SQLite, real HTTP handlers, local SSE stub).
 */
export default defineConfig({
  test: {
    projects: [
      {
        extends: true,
        plugins: [react()],
        test: {
          name: 'client',
          environment: 'jsdom',
          globals: true,
          setupFiles: ['./src/test/setup.ts'],
          include: ['src/**/*.test.{ts,tsx}']
        }
      },
      {
        test: {
          name: 'server',
          environment: 'node',
          globals: true,
          include: ['server/**/*.test.ts'],
          setupFiles: ['./server/tests/setup.ts'],
          // node:sqlite is flagged experimental; silence the warning noise.
          env: { NODE_NO_WARNINGS: '1' }
        }
      }
    ]
  }
});
