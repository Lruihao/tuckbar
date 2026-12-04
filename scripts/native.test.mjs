import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { spawnSync } from 'node:child_process'

test('native packaging never launches its CLI when asynchronous configuration fails', () => {
  const root = mkdtempSync(join(tmpdir(), 'appbox-native-test-'))
  try {
    writeFileSync(join(root, 'native.mjs'), readFileSync(new URL('./native.mjs', import.meta.url)))
    writeFileSync(
      join(root, 'configure.mjs'),
      'export async function configure() { await new Promise(resolve => setTimeout(resolve, 100)); throw new Error("CONFIGURATION_FAILED") }',
    )
    mkdirSync(join(root, 'node_modules/@tauri-apps/cli'), { recursive: true })
    writeFileSync(
      join(root, 'node_modules/@tauri-apps/cli/tauri.js'),
      'console.log("CLI_SHOULD_NOT_RUN")',
    )
    const result = spawnSync(process.execPath, [join(root, 'native.mjs'), 'build'], {
      cwd: root,
      encoding: 'utf8',
    })
    assert.notEqual(result.status, 0)
    assert.match(result.stderr, /CONFIGURATION_FAILED/)
    assert.doesNotMatch(result.stdout, /CLI_SHOULD_NOT_RUN/)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})
