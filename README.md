# devio-local-preview

記事の Markdown を公開ページに近い見た目の HTML にするツールです。目次・サムネイル・タイトル・本文だけを出します。
Node 20.11 以上があれば動きます。

![サンプル記事のプレビュー](docs/preview-light.png)

## 表示の例

[examples/sample-article](examples/sample-article) のサンプル記事をプレビューした画面です。

図・数式・表も公開ページに近い見た目で確認できます。左の目次は読んでいる場所に合わせて切り替わります。

![図・数式・表の表示](docs/preview-body.png)

右上のボタンでダークモードとライトモードを切り替えられます。スマートフォンの幅でも確認できます。

| ダークモード | スマートフォン |
| --- | --- |
| <img src="docs/preview-dark.png" alt="ダークモードの表示" width="640"> | <img src="docs/preview-mobile.png" alt="スマートフォンの表示" width="200"> |

手元で試すときはクローンしてから実行します。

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

クローンやビルドは要りません。クローンしてあれば `node dist/preview.mjs <記事ディレクトリ> <出力ディレクトリ>` でも動きます。

出力ディレクトリに `index.html` と `images/` ができます。`--inline` を付けると、画像も埋め込んだ 1 ファイルになります。
足りない画像や未設定の項目は、結果の `warnings` に出ます。

## AI に使ってもらうとき

このリポジトリの URL を渡して「この記事をプレビューして」と頼んでください。AI は次の手順で進めます。

1. 下の「記事ディレクトリ」の形で、本文・`meta.json`・画像を用意する。タイトルやタグなど、分からない項目は勝手に作らず、記事を書いた人に聞く
2. 上の `npx` コマンドを実行する。出力先は記事ディレクトリの外にする
3. 結果の `warnings` を確認し、足りない画像や未設定の項目を直してから、もう一度実行する
4. 記事を書いた人が見られる形で渡す
   - Claude のアーティファクトなら、`index.html` と `images/` をまとめて 1 つのアーティファクトにする。直したときは新しく作らず、同じものを更新する
   - 1 ファイルで渡すなら `--inline` を付ける
   - 手元で見るなら `index.html` をブラウザで開く

このツールは表示を確認するだけで、記事の投稿や公開はしません。

実行する環境から次のサイトにつながる必要があります。

- `github.com` と `registry.npmjs.org`: ツールの取得
- `embed.zenn.studio`: リンクカードの内容の取得

リンク先のサイトにつながらないと、カードのアイコンだけが出ません。Mermaid と数式を描くには、プレビューを開くブラウザから `cdn.jsdelivr.net` につながる必要があります。

## 記事ディレクトリ

```
<slug>/
  <slug>.md      本文 (Zenn 互換 Markdown)。画像は images/xxx.png の相対パス
  meta.json      タイトルなど
  images/        図・スクリーンショット・サムネイル (SVG は不可)
```

`meta.json` の例です。`title` 以外は省略できます。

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

本文に URL だけの行があるとリンクカードになります。カードの内容は公開ページと同じ API (embed.zenn.studio) から自動で取得し、`.cache` に残します。`cards` に書くのは、取得できないときや内容を変えたいときだけです。

## 公開ページと違うところ

- 公開ページのヘッダー、フッター、シェアボタン、右側の欄、広告、関連記事は出ません。本文の幅は同じです。
- リンクカードは公開ページと同じ内容・寸法で作った静的な表示です。カーソルを合わせると URL が出ます。
- YouTube や X などの埋め込みは枠だけを表示します。

Mermaid と数式は公開ページと同じライブラリで描きます。ライブラリはプレビューを開いたときに jsDelivr から読み込みます。Mermaid のバージョン (11.14.0) と設定は、公開ページで使われている Zenn の埋め込みに合わせてあります。

## ツールを変更してビルドする

```
npm install && npm run build
```

見た目は `src/style.css`、変換は `src/cli.mjs`、目次などの動きは `src/page.js` にあります。

Markdown の変換には zenn-markdown-html、本文の基本スタイルには zenn-content-css (どちらも MIT) を使っています。同梱しているライブラリのライセンスは、ビルド時に作られる `dist/THIRD_PARTY_LICENSES.txt` で確認できます。
