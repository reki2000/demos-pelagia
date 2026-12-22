import { build } from 'esbuild'
import { mkdir, readFile, writeFile } from 'node:fs/promises'

const bundle = await build({
  entryPoints: ['src/main.js'],
  minify: true, bundle: true, write: false,
})
let code = bundle.outputFiles[0].text
for (const key of ['f', 'e', 'b', 'c']) {
  const data = await readFile('src/' + key + '.webp')
  const token = 'IMG' + key
  if (!code.includes(token)) throw new Error('Missing image marker ' + token)
  code = code.replace(token, () => 'data:image/webp;base64,' + data.toString('base64'))
}
const template = await readFile('src/index.html', 'utf8')
await mkdir('docs', { recursive: true })
await writeFile('docs/index.html', template.replace('/*APP*/', () => code.replace(/<\/script/gi, '<\\/script')))
