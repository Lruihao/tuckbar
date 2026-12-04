import { readFileSync } from 'node:fs'
const config = JSON.parse(readFileSync('site/site.config.json', 'utf8'))
const repository = process.env.GITHUB_REPOSITORY || ''
if (config.url) {
  const url = new URL(config.url)
  console.log(url.pathname.endsWith('/') ? url.pathname : url.pathname + '/')
} else {
  const name = repository.split('/')[1]
  console.log(!name || name.endsWith('.github.io') ? '/' : `/${name}/`)
}
