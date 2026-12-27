import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { basename, dirname, extname, join, resolve } from 'node:path'
import { rehype } from 'rehype'
import { visit } from 'unist-util-visit'
import markdownToHtmlModule from 'zenn-markdown-html'
import css from '../.build/style.txt'
import script from '../.build/page.txt'

const markdownToHtml = markdownToHtmlModule.default ?? markdownToHtmlModule
const fail = (message) => { console.error(message); process.exit(2) }

const [, , articleArg, ...rest] = process.argv
const inline = rest.includes('--inline')
const outArg = rest.find((arg) => !arg.startsWith('--'))
if (!articleArg || !outArg) fail('使い方: node preview.mjs <記事ディレクトリ | 記事.md> <出力ディレクトリ> [--inline]')

const articlePath = resolve(articleArg)
const isDir = statSync(articlePath).isDirectory()
const dir = isDir ? articlePath : dirname(articlePath)
const mdPath = isDir ? join(dir, `${basename(dir)}.md`) : articlePath
const out = resolve(outArg)
if (out === dir || dir.startsWith(`${out}/`)) fail('出力先は記事ディレクトリの外にしてください')

const warnings = new Set()
const metaPath = join(dir, 'meta.json')
const meta = existsSync(metaPath) ? JSON.parse(readFileSync(metaPath, 'utf8')) : {}
if (!meta.title) warnings.add('タイトルが未設定です (meta.json の title)')
if (!meta.thumbnail) warnings.add('サムネイルが未設定です (meta.json の thumbnail)')

const decode = (text) => { try { return decodeURIComponent(text) } catch { return text } }
const escape = (text) => String(text).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

// 画像
const MIME = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.ico': 'image/x-icon' }
const assets = new Map()
const names = new Set()

const curl = (url, ...options) => execFileSync('curl', ['-sfL', '--proto', '=http,https', '--max-time', '20', '-A', 'Mozilla/5.0 (compatible; article-preview)', ...options, url], { maxBuffer: 20e6, stdio: ['ignore', 'pipe', 'ignore'] })
const imageType = (bytes) => {
	if (bytes.length < 12) return undefined
	if (bytes.subarray(0, 4).toString('latin1') === '\x89PNG') return '.png'
	if (bytes[0] === 0xff && bytes[1] === 0xd8) return '.jpg'
	if (bytes.subarray(0, 3).toString() === 'GIF') return '.gif'
	if (bytes.subarray(8, 12).toString() === 'WEBP') return '.webp'
	if (bytes.readUInt32BE(0) === 0x00000100) return '.ico'
}

/** URL の画像は 1 回だけ取得して .cache に置く */
const cache = join(dir, '.cache')
const download = (src) => {
	const stem = join(cache, createHash('sha256').update(src).digest('hex').slice(0, 16))
	const saved = ['.png', '.jpg', '.gif', '.webp', '.ico'].map((type) => stem + type).find((file) => existsSync(file))
	if (saved) return saved
	try {
		const bytes = curl(src)
		const type = imageType(bytes)
		if (!type) return undefined
		mkdirSync(cache, { recursive: true })
		writeFileSync(stem + type, bytes)
		return stem + type
	} catch {}
}

/** 出力側での画像の場所を返す。使えないときは undefined */
const asset = (src) => {
	if (src.startsWith('data:')) return src
	if (assets.has(src)) return assets.get(src)
	const remote = /^https?:/.test(src)
	const file = remote ? download(src) : resolve(dir, decode(src))
	if (!file || !existsSync(file)) {
		warnings.add(`${remote ? '外部の画像を取得できません' : '画像が見つかりません'}: ${src}`)
		return undefined
	}
	const extension = extname(file).toLowerCase()
	if (extension === '.svg') warnings.add(`SVG は公開時に使えません。PNG にしてください: ${src}`)
	let url
	if (inline || extension === '.ico') {
		url = `data:${MIME[extension] ?? 'application/octet-stream'};base64,${readFileSync(file).toString('base64')}`
	} else {
		const stem = basename(file, extname(file)).replace(/[^\w-]+/g, '_')
		let name = stem + extension
		for (let n = 1; names.has(name); n++) name = `${stem}-${n}${extension}`
		names.add(name)
		copyFileSync(file, join(out, 'images', name))
		url = `images/${name}`
	}
	assets.set(src, url)
	return url
}

// 本文
const element = (tagName, properties, ...children) => ({
	type: 'element', tagName, properties,
	children: children.filter(Boolean).map((child) => typeof child === 'string' ? { type: 'text', value: child } : child),
})
const textOf = (node) => node.type === 'text' ? node.value : (node.children ?? []).map(textOf).join('')

const copyIcon = () => element('svg', { width: 24, height: 24, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', ariaHidden: 'true' },
	element('rect', { x: 8, y: 8, width: 14, height: 14, rx: 2 }),
	element('path', { d: 'M4 16a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2' }))

/** カードの内容を取得する。公開ページのカードと同じ API を使い、だめならリンク先から読む。結果は .cache/link-cards.json に残す */
const EMBED = 'https://embed.zenn.studio'
const cardsPath = join(cache, 'link-cards.json')
const fetched = existsSync(cardsPath) ? JSON.parse(readFileSync(cardsPath, 'utf8')) : {}
const readPage = (url) => {
	const found = {}
	visit(rehype().parse(curl(url).toString('utf8')), 'element', (node) => {
		if (node.tagName === 'title') found.title ??= textOf(node).trim()
		if (node.tagName !== 'meta') return
		const name = node.properties.property ?? node.properties.name
		if (name) found[String(name).toLowerCase()] ??= String(node.properties.content ?? '').trim()
	})
	const image = found['og:image'] || found['twitter:image']
	return {
		title: found['og:title'] || found.title,
		description: found['og:description'] || found.description,
		image: image && URL.canParse(image, url) ? new URL(image, url).href : undefined,
	}
}
const readLink = (url) => {
	const data = JSON.parse(curl(`${EMBED}/api/link-data?url=${encodeURIComponent(url)}`))
	return { title: data.title, description: data.description, image: data.imageUrl && new URL(data.imageUrl, EMBED).href }
}
const readRepository = (name) => {
	const data = JSON.parse(curl(`${EMBED}/api/github-repo?full_name=${name}`))
	return { title: data.fullName, description: data.description, stars: data.stargazersCount, forks: data.forksCount, language: data.language }
}
const fetchCard = (url, ...readers) => {
	if (fetched[url]) return fetched[url]
	for (const read of readers) {
		try {
			const card = read()
			if (!card.title) continue
			fetched[url] = card
			mkdirSync(cache, { recursive: true })
			writeFileSync(cardsPath, JSON.stringify(fetched, null, 2))
			return card
		} catch {}
	}
	return {}
}

const icon = (viewBox, ...paths) => element('svg', { viewBox, fill: 'currentColor', ariaHidden: 'true' }, ...paths.map((d) => element('path', { d, fillRule: 'evenodd' })))
// GitHub Octicons (MIT)
const icons = {
	github: () => icon('0 0 16 16', 'M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0016 8c0-4.42-3.58-8-8-8z'),
	star: () => icon('0 0 24 24', 'M12 .25a.75.75 0 01.673.418l3.058 6.197 6.839.994a.75.75 0 01.415 1.279l-4.948 4.823 1.168 6.811a.75.75 0 01-1.088.791L12 18.347l-6.117 3.216a.75.75 0 01-1.088-.79l1.168-6.812-4.948-4.823a.75.75 0 01.416-1.28l6.838-.993L11.328.668A.75.75 0 0112 .25zm0 2.445L9.44 7.882a.75.75 0 01-.565.41l-5.725.832 4.143 4.038a.75.75 0 01.215.664l-.978 5.702 5.121-2.692a.75.75 0 01.698 0l5.12 2.692-.977-5.702a.75.75 0 01.215-.664l4.143-4.038-5.725-.831a.75.75 0 01-.565-.41L12 2.694z'),
	fork: () => icon('0 0 24 24', 'M12 21a1.75 1.75 0 110-3.5 1.75 1.75 0 010 3.5zm-3.25-1.75a3.25 3.25 0 106.5 0 3.25 3.25 0 00-6.5 0zm-3-12.75a1.75 1.75 0 110-3.5 1.75 1.75 0 010 3.5zM2.5 4.75a3.25 3.25 0 106.5 0 3.25 3.25 0 00-6.5 0zM18.25 6.5a1.75 1.75 0 110-3.5 1.75 1.75 0 010 3.5zM15 4.75a3.25 3.25 0 106.5 0 3.25 3.25 0 00-6.5 0z', 'M6.5 7.75v1A2.25 2.25 0 008.75 11h6.5a2.25 2.25 0 002.25-2.25v-1H19v1a3.75 3.75 0 01-3.75 3.75h-6.5A3.75 3.75 0 015 8.75v-1h1.5z', 'M11.25 16.25v-5h1.5v5h-1.5z'),
	code: () => element('svg', { viewBox: '0 0 26 26', fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round', ariaHidden: 'true' }, element('path', { d: 'M5.4 8 1.2 13l4.2 5M20.6 8l4.2 5-4.2 5M15.8 4.9 10.2 21.1' })),
}

const linkCard = (url, host, link) => {
	const card = { ...fetchCard(url, () => readLink(url), () => readPage(url)), ...meta.cards?.[url] }
	if (!card.title) warnings.add(`リンク先の情報を取得できません。meta.json の cards に title を書いてください: ${url}`)
	const image = card.image && asset(card.image)
	const favicon = `https://${host}/favicon.ico`
	return element('a', { ...link, className: ['card'] },
		element('span', { className: ['card-main'] },
			element('span', { className: ['card-title'] }, card.title ?? decode(url)),
			card.description && element('span', { className: ['card-desc'] }, card.description),
			element('span', { className: ['card-host'] }, download(favicon) && element('img', { src: asset(favicon), alt: '' }), host)),
		image && element('img', { className: ['card-image'], src: image, alt: '' }))
}

const repositoryCard = (url, repository, link) => {
	const card = { ...fetchCard(url, () => readRepository(repository)), ...meta.cards?.[url] }
	if (!card.title) warnings.add(`GitHub リポジトリの情報を取得できません。非公開でないか確認してください: ${url}`)
	const [owner, name] = repository.split('/')
	const count = (kind, value) => value ? element('span', { className: ['repo-item', kind] }, icons[kind](), String(value)) : undefined
	return element('a', { ...link, className: ['card', 'repo'] },
		element('span', {},
			element('span', { className: ['repo-title'] }, icons.github(),
				element('b', {}, owner, element('i', {}, '/'), name)),
			card.description && element('span', { className: ['repo-desc'] }, card.description),
			element('span', { className: ['repo-meta'] }, count('star', card.stars), count('fork', card.forks), count('code', card.language))))
}

/** 埋め込みの iframe はアーティファクトで動かないので、静的な表示に置き換える */
const staticEmbed = (iframe) => {
	const src = String(iframe.properties.src ?? '')
	const kind = src.match(/^https:\/\/embed\.zenn\.studio\/([\w-]+)/)?.[1]
	const content = decode(String(iframe.properties.dataContent ?? ''))
	if (kind === 'mermaid') {
		// 公開ページは、この上限を超えた図を描かずにエラーを出す
		if (content.length > 4000) warnings.add(`Mermaid の図が 4000 文字を超えています。公開ページでは表示されません: ${content.slice(0, 40)}…`)
		if ((content.match(/&/g) ?? []).length > 10) warnings.add(`Mermaid の図の & が 10 個を超えています。公開ページでは表示されません: ${content.slice(0, 40)}…`)
	}
	if (kind === 'mermaid') return element('span', { className: ['mermaid'] }, content)
	const url = content || src
	const host = URL.canParse(url) ? new URL(url).host : url
	const link = { href: url, title: decode(url), target: '_blank', rel: ['noreferrer'] }
	if (kind === 'card' || kind === 'github') {
		const repository = url.match(/^https:\/\/github\.com\/([\w.-]+\/[\w.-]+)\/?$/)?.[1]
		if (repository) return repositoryCard(url, repository, link)
		if (kind === 'card') return linkCard(url, host, link)
	}
	return element('span', { className: kind ? ['frame'] : ['frame', 'wide'] },
		`${kind ?? host} の埋め込み（公開ページで表示されます）`, element('a', link, url))
}

const toc = []
const transform = () => (tree) => {
	visit(tree, 'element', (node, index, parent) => {
		if (!parent || typeof index !== 'number') return
		if (node.tagName === 'h2' || node.tagName === 'h3') {
			toc.push({ id: String(node.properties.id ?? ''), title: textOf(node).trim(), level: node.tagName })
		} else if (node.tagName === 'pre' && !parent.properties?.className?.includes('code')) {
			node.children.unshift(element('button', { type: 'button', className: ['copy'], ariaLabel: 'コードをコピー' }, copyIcon()))
			parent.children[index] = element('div', { className: ['code'] }, node)
		} else if (node.tagName === 'iframe') {
			parent.children[index] = staticEmbed(node)
			parent.properties.className = ['embed']
		} else if (node.tagName === 'img' && !parent.properties?.className?.some((name) => name.startsWith('card'))) {
			const src = String(node.properties.src)
			const url = asset(src)
			if (url) node.properties.src = url
			else parent.children[index] = element('span', { className: ['missing'] }, `画像を表示できません: ${src}`)
		}
	})
}

if (!inline) rmSync(join(out, 'images'), { recursive: true, force: true })
mkdirSync(inline ? out : join(out, 'images'), { recursive: true })

const markdown = readFileSync(mdPath, 'utf8')
const converted = await markdownToHtml(markdown, { embedOrigin: 'https://embed.zenn.studio' })
const content = rehype().data('settings', { fragment: true }).use(transform).processSync(converted).toString()

// ページ
const title = meta.title ?? '（タイトル未設定）'
const thumbnail = meta.thumbnail && asset(meta.thumbnail)
const links = toc.map(({ id, title, level }) => `<a class="${level}" href="#${escape(encodeURIComponent(id))}">${escape(title)}</a>`).join('')
const tags = (meta.tags ?? []).slice(0, 5).map((tag) => `<span>#${escape(tag)}</span>`).join('')
const byline = [meta.author, meta.date].filter(Boolean).map(escape).join('　')

const page = `<!DOCTYPE html>
<html lang="ja">
<head>
<meta charset="utf-8">
<title>${escape(`【プレビュー】${title}`)}</title>
<meta name="claude:search" content="${escape(`ブログ記事「${title}」の下書きプレビュー。公開ページに近い見た目で、目次・サムネイル・本文を確認できる。`)}">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex,nofollow">
<style>${css}</style>
</head>
<body>
<header class="brand">
<svg width="26" height="26" viewBox="0 0 26 26" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 3h13l5 5v15H4z"/><path d="m10 11-3 3.5 3 3.5M16 11l3 3.5-3 3.5"/></svg>
<b>DevIO</b><span>ローカルプレビュー</span>
<button type="button" class="theme" aria-label="ダークモードに切り替える" title="ダークモードに切り替える">
<svg class="moon" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5Z"/></svg>
<svg class="sun" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>
</button>
</header>
${links && `<details class="toc-mobile"><summary><span></span><span>目次</span></summary><nav data-toc>${links}</nav></details>`}
<div class="layout">
<aside class="toc">${links && `<h2>目次</h2><nav data-toc>${links}</nav>`}</aside>
<main class="paper">
<article>
${thumbnail ? `<img class="thumbnail" src="${escape(thumbnail)}" alt="">` : '<div class="thumbnail">サムネイル未設定</div>'}
<h1 class="title">${escape(title)}</h1>
${meta.excerpt ? `<p class="excerpt">${escape(meta.excerpt)}</p>` : ''}
${tags && `<div class="tags">${tags}</div>`}
${byline && `<p class="byline">${byline}</p>`}
<div class="znc">${content}</div>
</article>
</main>
</div>
<script>${script}</script>
</body>
</html>
`
writeFileSync(join(out, 'index.html'), page)
console.log(JSON.stringify({ out: join(out, 'index.html'), title, images: [...names].map((name) => `images/${name}`), warnings: [...warnings] }, null, 2))
