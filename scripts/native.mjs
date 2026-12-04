import { spawn } from 'node:child_process'
import { resolve } from 'node:path'
import { configure } from './configure.mjs'
await configure()
// npm and pnpm forward separators differently; keep one portable CLI entrypoint.
const args = process.argv.slice(2).filter((argument) => argument !== '--')
const child = spawn(process.execPath, [resolve('node_modules/@tauri-apps/cli/tauri.js'), ...args], {
  stdio: 'inherit',
})
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => child.kill(signal))
child.on('error', (error) => {
  console.error(error.message)
  process.exitCode = 1
})
child.on('exit', (code) => {
  process.exitCode = code ?? 1
})
