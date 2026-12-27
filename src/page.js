// 配色の切り替え、目次の追従、コードのコピー、Mermaid と数式の描画
{
	// 開いた直後は表示側の設定に従い、ボタンで選んだあとは選んだほうを保つ
	const root = document.documentElement
	const toggle = document.querySelector('.theme')
	const store = (value) => { try { return value ? localStorage.setItem('preview-theme', value) : localStorage.getItem('preview-theme') } catch {} }
	let chosen = store()
	const paint = () => {
		if (chosen && root.dataset.theme !== chosen) root.dataset.theme = chosen
		const label = `${root.dataset.theme === 'dark' ? 'ライト' : 'ダーク'}モードに切り替える`
		toggle.title = label
		toggle.setAttribute('aria-label', label)
	}
	new MutationObserver(paint).observe(root, { attributeFilter: ['data-theme'] })
	paint()
	toggle.addEventListener('click', () => {
		chosen = root.dataset.theme === 'dark' ? 'light' : 'dark'
		store(chosen)
		paint()
	})

	const content = document.querySelector('.znc')
	const headings = [...content.querySelectorAll('h2, h3')]
	const lists = [...document.querySelectorAll('[data-toc]')]
	const mobile = document.querySelector('.toc-mobile')
	const current = document.querySelector('.toc-mobile summary span')

	const update = () => {
		let active = -1
		if (content.getBoundingClientRect().bottom > 100) {
			headings.forEach((heading, index) => { if (heading.getBoundingClientRect().top <= 111) active = index })
		}
		for (const list of lists) list.querySelectorAll('a').forEach((link, index) => link.classList.toggle('active', index === active))
		if (current) current.textContent = headings[active]?.textContent ?? ''
	}
	addEventListener('scroll', update, { passive: true })
	update()

	const find = (id) => {
		try { return document.getElementById(id) ?? document.getElementById(decodeURIComponent(id)) } catch { return null }
	}
	document.addEventListener('click', (event) => {
		const link = event.target.closest('a[href^="#"]')
		const target = link && find(link.getAttribute('href').slice(1))
		if (target) {
			event.preventDefault()
			if (mobile) mobile.open = false
			target.scrollIntoView({ behavior: 'smooth' })
		}
		const button = event.target.closest('.copy')
		if (button) navigator.clipboard.writeText(button.parentElement.querySelector('code')?.textContent ?? '').then(() => {
			button.dataset.done = ''
			button.setAttribute('aria-label', 'コピーしました')
			button.style.color = 'rgb(134 239 172)'
			setTimeout(() => { button.style.color = ''; button.setAttribute('aria-label', 'コードをコピー') }, 1500)
		}, () => {})
	})

	const load = (src) => new Promise((resolve, reject) => {
		const script = document.createElement('script')
		script.src = src; script.onload = resolve; script.onerror = () => reject(new Error(src))
		document.head.append(script)
	})
	const charts = document.querySelectorAll('.mermaid')
	if (charts.length) load('https://cdn.jsdelivr.net/npm/mermaid@10.9.3/dist/mermaid.min.js').then(() => {
		mermaid.initialize({ startOnLoad: false })
		return mermaid.run({ nodes: charts })
	}).catch(console.error)
	const formulas = document.querySelectorAll('embed-katex')
	if (formulas.length) {
		const style = document.createElement('link')
		style.rel = 'stylesheet'; style.href = 'https://cdn.jsdelivr.net/npm/katex@0.16.11/dist/katex.min.css'
		document.head.append(style)
		load('https://cdn.jsdelivr.net/npm/katex@0.16.11/dist/katex.min.js').then(() => {
			for (const formula of formulas) {
				const inner = formula.firstElementChild ?? formula
				katex.render(inner.textContent, inner, { displayMode: formula.hasAttribute('display-mode'), throwOnError: false })
			}
		}).catch(console.error)
	}
}
