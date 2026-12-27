# devio-local-preview

記事の Markdown を、公開ページに近い見た目の HTML にするツールです。目次・サムネイル・タイトル・本文だけを出します。
Node 20.11 以上があれば動きます。

![サンプル記事のプレビュー](docs/preview-light.png)

## 表示の例

[examples/sample-article](examples/sample-article) のサンプル記事をプレビューした画面です。

図・数式・表も、公開ページに近い見た目で確認できます。左の目次は、読んでいる場所に合わせて切り替わります。

![図・数式・表の表示](docs/preview-body.png)

右上のボタンで、ダークモードとライトモードを切り替えられます。スマートフォンの幅でも確認できます。

| ダークモード | スマートフォン |
| --- | --- |
| <img src="docs/preview-dark.png" alt="ダークモードの表示" width="640"> | <img src="docs/preview-mobile.png" alt="スマートフォンの表示" width="200"> |

手元で試すときは、クローンしてから実行します。

```
git clone https://github.com/ShuntaToda/devio-local-preview
cd devio-local-preview
node dist/preview.mjs examples/sample-article preview
```

できた `preview/index.html` をブラウザで開くと、同じ画面が出ます。

## 使い方

```
npx github:ShuntaToda/devio-local-preview <記事ディレクトリ> <出力ディレクトリ>
```

クローンやビルドは要りません。クローンしてあるなら `node dist/preview.mjs <記事ディレクトリ> <出力ディレクトリ>` でも動きます。

出力は `index.html` と `images/`。`--inline` を付けると、画像も埋め込んだ 1 ファイルになります。
結果の `warnings` に、足りない画像や未設定の項目が出ます。

## AI に使ってもらうとき

このリポジトリの URL を渡して「この記事をプレビューして」と頼んでください。AI は次の手順で進めます。

1. 下の「記事ディレクトリ」の形で、本文・`meta.json`・画像を用意する。タイトルやタグなど、分からない項目は勝手に作らず書いた人に聞く
2. 上の `npx` コマンドを実行する。出力先は記事ディレクトリの外にする
3. 結果の `warnings` を確認し、足りない画像や未設定の項目を直してから、もう一度実行する
4. 書いた人が見られる形で渡す
   - Claude のアーティファクトなら、`index.html` と `images/` をまとめて 1 つのアーティファクトにする。直したときは新しく作らず、同じものを更新する
   - 1 ファイルで渡すなら `--inline` を付ける
   - 手元で見るなら `index.html` をブラウザで開く

このツールは表示を確認するだけで、記事の投稿や公開はしません。

実行する環境から `github.com`、`registry.npmjs.org`、`embed.zenn.studio` (リンクカードの内容) につながる必要があります。リンク先のサイトにつながらないと、カードのアイコンだけが出ません。Mermaid と数式は、開いたブラウザから `cdn.jsdelivr.net` につながると描かれます。

## 記事ディレクトリ

```
<slug>/
  <slug>.md      本文 (Zenn 互換 Markdown)。画像は images/xxx.png の相対パス
  meta.json      タイトルなど
  images/        図・スクリーンショット・サムネイル (SVG は不可)
```

meta.json の例 (title 以外は省略できる):

```json
{
  "title": "記事タイトル",
  "slug": "my-article",
  "excerpt": "概要",
  "tags": ["AWS", "Claude Code"],
  "thumbnail": "images/thumbnail.png",
  "author": "著者名",
  "date": "2026.12.27",
  "preview": "プレビューの URL",
  "cards": {
    "https://example.com/": { "title": "リンク先のタイトル", "description": "説明", "image": "images/ogp.png" }
  }
}
```

本文に URL だけの行があるとリンクカードになります。内容は公開ページのカードと同じ API (embed.zenn.studio) から自動で取得し、`.cache` に残します。取得できないときや変えたいときだけ `cards` に書きます。

## 公開ページと違うところ

- 公開ページのヘッダー、フッター、シェアボタン、右側の欄、広告、関連記事は出ない (本文の幅は同じ)
- リンクカードは、公開ページと同じ内容・寸法で作った静的な表示 (カーソルを合わせると URL が出る)。YouTube や X などの埋め込みは枠だけ
- Mermaid と数式は、公開ページと同じライブラリを使い、開いたときに jsDelivr から読み込んで描く。Mermaid のバージョンと設定は、公開ページで使われている Zenn の埋め込みに合わせてある (11.14.0)

## 作り直す

```
npm install && npm run build
```

見た目は `src/style.css`、変換は `src/cli.mjs`、目次などの動きは `src/page.js` にあります。
Markdown の変換と本文の基本スタイルは、zenn-markdown-html と zenn-content-css (MIT) を使っています。
同梱しているライブラリのライセンスは `dist/THIRD_PARTY_LICENSES.txt` にあります (ビルド時に作られます)。
