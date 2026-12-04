import { readFileSync, readdirSync, statSync } from 'node:fs'
import { gzipSync } from 'node:zlib'
import { resolve } from 'node:path'
const config = JSON.parse(readFileSync('app.config.json', 'utf8'))
const files = readdirSync('dist/assets').filter((name) => /\.(js|css)$/.test(name))
let total = 0
for (const name of files) {
  const bytes = gzipSync(readFileSync(resolve('dist/assets', name))).length
  total += bytes
  console.log(`${name}: ${statSync(resolve('dist/assets', name)).size} bytes; gzip ${bytes} bytes`)
  if (name.startsWith('index-') && bytes > config.budgets.initialGzipBytes)
    throw new Error('Initial bundle exceeds configured budget')
}
if (total > config.budgets.totalGzipBytes)
  throw new Error('Total runtime bundle exceeds configured budget')
console.log(`Total JS + CSS gzip: ${total} / ${config.budgets.totalGzipBytes} bytes`)
