import { defineConfig } from 'vitest/config';

// The strength tests simulate every gun at every stage, which takes a while on a small machine
export default defineConfig({ test: { include: ['tests/**/*.test.ts'], environment: 'node', testTimeout: 90000 } });
