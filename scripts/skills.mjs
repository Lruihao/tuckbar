import { existsSync, readFileSync } from 'node:fs'
const sources = JSON.parse(readFileSync('.agents/skills/SOURCES.json', 'utf8'))
for (const source of sources) {
  const path = `.agents/skills/${source.name}/SKILL.md`
  if (!existsSync(path) || !readFileSync(path, 'utf8').startsWith('---'))
    throw new Error(`Invalid skill: ${path}`)
  if (!existsSync(`.agents/skills/${source.name}/LICENSE`))
    throw new Error(`Missing upstream license: ${source.name}`)
  console.log(
    `${source.name}: ${source.repository} (${source.upstreamHeadAtDownload.slice(0, 8)})${source.adapted ? ' — adapted for Appbox' : ''}`,
  )
}
