import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { validVersion } from './versions.mjs'

const root = resolve(import.meta.dirname, '..')

export function nextVersion(current, requested) {
  if (!['patch', 'minor', 'major'].includes(requested)) return requested.replace(/^v/, '')
  const [major, minor, patch] = current
    .replace(/^v/, '')
    .split('-')[0]
    .split('+')[0]
    .split('.')
    .map(Number)
  if (requested === 'major') return `${major + 1}.0.0`
  if (requested === 'minor') return `${major}.${minor + 1}.0`
  return `${major}.${minor}.${patch + 1}`
}

function main() {
  const requested = process.argv[2]?.replace(/^v/, '')
  if (!requested) {
    console.error('Usage: pnpm release <version|patch|minor|major>')
    process.exit(1)
  }
  const config = JSON.parse(readFileSync(resolve(root, 'app.config.json'), 'utf8'))
  const version = nextVersion(config.version, requested)
  if (!validVersion(version)) {
    console.error(`Invalid release version: ${version}`)
    process.exit(1)
  }
  const git = (args) => execFileSync('git', args, { cwd: root, encoding: 'utf8' }).trim()
  if (git(['status', '--porcelain'])) {
    console.error('Commit or stash local changes before releasing.')
    process.exit(1)
  }
  if (git(['rev-parse', '--abbrev-ref', 'HEAD']) !== 'main') {
    console.error('Release from the main branch.')
    process.exit(1)
  }
  try {
    git(['fetch', '--tags', '--quiet'])
  } catch {
    console.warn('Could not fetch tags; continuing with local tags.')
  }

  execFileSync(process.execPath, [resolve(root, 'scripts/prepare-release.mjs'), version], {
    cwd: root,
    stdio: 'inherit',
  })
  try {
    execFileSync(process.platform === 'win32' ? 'pnpm.cmd' : 'pnpm', ['verify'], {
      cwd: root,
      stdio: 'inherit',
    })
  } catch {
    console.error('Verification failed; changes were left uncommitted and no tag was created.')
    process.exit(1)
  }

  git(['add', '-A'])
  git(['commit', '-m', `chore(release): prepare ${version}`])
  git(['tag', '-a', '-m', `TuckBar v${version}`, `v${version}`])
  console.log(`\nRelease v${version} prepared, committed and tagged locally.`)
  console.log('Review it, then push when ready:')
  console.log(`  git push origin main v${version}`)
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main()
