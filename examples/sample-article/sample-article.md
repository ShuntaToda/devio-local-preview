この記事は DevIO ローカルプレビューで記事がどう表示されるかを確認するためのサンプルです。よく使う記法をひととおり載せています。

:::message
目次、サムネイル、タイトル、本文が公開ページに近い見た目で表示されます。
:::

## プレビューの流れ

Markdownと画像を用意してコマンドを実行すると、HTMLができます。

![Markdownと画像からプレビューができるまでの流れ](images/flow.png)
*Markdownと画像からプレビューができるまで*

## やってみた

### コマンドを実行する

記事のディレクトリと出力先を指定します。

```bash
npx github:ShuntaToda/devio-local-preview examples/sample-article preview
```

### 記事を直す

直したいところを書き換えて、同じコマンドをもう一度実行します。変更した部分は次のように差分で載せられます。

```diff json:meta.json
 {
-  "title": "タイトル（仮）",
+  "title": "Markdownで書いた記事を、公開前に手元で確認してみた",
   "slug": "sample-article"
 }
```

## 表示できるもの

| 記法 | 表示 |
| --- | --- |
| URLだけの行 | リンクカード |
| `mermaid`のコードブロック | 図 |
| `$$`で囲んだ式 | 数式 |

### 図

```mermaid
graph LR
  A[記事を書く] --> B[プレビューする]
  B --> C{直すところがある？}
  C -->|はい| A
  C -->|いいえ| D[公開の準備をする]
```

### 数式

$$
\sum_{k=1}^{n} k = \frac{n(n+1)}{2}
$$

:::details 折りたたみも使えます
クリックすると中の文章が表示されます。
:::

## 参考

https://dev.classmethod.jp/

https://github.com/ShuntaToda/devio-local-preview
