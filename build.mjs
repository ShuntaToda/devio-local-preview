// dist/preview.mjs を作る: npm install && npm run build
import { mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { build } from 'esbuild'

const root = import.meta.dirname
const read = (...path) => readFileSync(join(root, ...path), 'utf8')
rmSync(join(root, 'dist'), { recursive: true, force: true })
mkdirSync(join(root, '.build'), { recursive: true })
const reset = read('node_modules/tailwindcss/preflight.css').replace(/--theme\([^,]+,([^()]*)\)/g, '$1')
writeFileSync(join(root, '.build/style.txt'), [
	`@layer base {\n${reset}\nhtml { line-height: 1.5; }\n}`,
	read('node_modules/zenn-content-css/lib/index.css'),
	read('src/style.css'),
].join('\n'))
writeFileSync(join(root, '.build/page.txt'), read('src/page.js'))
const { metafile } = await build({
	metafile: true,
	entryPoints: [join(root, 'src/cli.mjs')], outfile: join(root, 'dist/preview.mjs'),
	bundle: true, platform: 'node', format: 'esm', target: 'node20', minifySyntax: true, legalComments: 'eof',
	loader: { '.txt': 'text' },
	banner: { js: "#!/usr/bin/env node\nimport { createRequire as __cr } from 'node:module'; const require = __cr(import.meta.url); const __filename = import.meta.filename; const __dirname = import.meta.dirname;" },
})
rmSync(join(root, '.build'), { recursive: true })

// 同梱したライブラリのライセンス表記を集める
const packages = new Set(['node_modules/tailwindcss', 'node_modules/zenn-content-css'])
for (const input of Object.keys(metafile.inputs)) {
	const found = input.match(/^.*node_modules\/(?:@[^/]+\/)?[^/]+/)
	if (found) packages.add(found[0])
}
const missing = []
const notices = [...packages].sort().map((path) => {
	const info = JSON.parse(read(path, 'package.json'))
	const file = readdirSync(join(root, path)).find((name) => /^(licen[sc]e|copying)/i.test(name))
	if (!file) missing.push(`${info.name}@${info.version} (${info.license})`)
	const author = typeof info.author === 'string' ? info.author : info.author?.name
	const text = file ? read(path, file).trim() : `License: ${info.license}${author ? `\nCopyright (c) ${author}` : ''}`
	return `${info.name}@${info.version}\n\n${text}`
})
writeFileSync(join(root, 'dist/THIRD_PARTY_LICENSES.txt'), `${notices.join(`\n\n${'-'.repeat(72)}\n\n`)}\n`)
if (missing.length) console.log(`ライセンスファイルのないパッケージ (package.json の記載だけを出力): ${missing.join(', ')}`)
