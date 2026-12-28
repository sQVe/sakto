import { format, lint, react, vitest } from '@sqve/stomme-style';
import { defineConfig } from 'vite-plus';

export default defineConfig({
  lint: {
    extends: [lint, react, vitest],
    ignorePatterns: ['mods/**/main.js', 'mods/**/gpui-kit.d.ts'],
  },
  fmt: {
    ...format,
    ignorePatterns: [
      'pnpm-lock.yaml',
      'package.json',
      'AGENTS.md',
      'docs/stomme/**',
      'mods/**/main.js',
      'mods/**/gpui-kit.d.ts',
    ],
  },
  test: {
    include: [
      'verification/evals/**/*.test.ts',
      'src/**/*.test.ts',
      'src/**/*.test.tsx',
      'tests/**/*.test.ts',
      'mods/**/*.test.ts',
    ],
    setupFiles: ['tests/errorEquality.ts'],
    // Tests that start processes pass 5 seconds when several checks share the machine.
    testTimeout: 60_000,
  },
});
