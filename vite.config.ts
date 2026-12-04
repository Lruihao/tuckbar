import { defineConfig } from 'vitest/config'

export default defineConfig({
  cacheDir: 'node_modules/.vite/desktop',
  clearScreen: false,
  server: {
    port: 1430,
    strictPort: true,
    host: '127.0.0.1',
    watch: {
      ignored: [
        '**/src-tauri/**',
        '**/.agents/**',
        '**/docs/**',
        '**/site/**',
        '**/site-dist/**',
        '**/artifacts/**',
        '**/.impeccable/**',
      ],
    },
    fs: {
      deny: [
        '.env',
        '.env.*',
        '*.{crt,pem}',
        '**/.git/**',
        '**/.agents/**',
        '**/.impeccable/**',
        '**/docs/**',
        '**/AGENTS.md',
        '**/PRODUCT.md',
        '**/DESIGN.md',
      ],
    },
  },
  preview: { port: 1431, strictPort: true },
  build: { target: 'safari15', sourcemap: false, minify: 'oxc', chunkSizeWarningLimit: 100 },
  test: {
    environment: 'jsdom',
    include: ['src/**/*.test.ts', 'site/src/**/*.test.ts'],
    maxWorkers: 1,
  },
})
