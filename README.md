# QR・バーコード作成

ブラウザだけで動く、QRコードとバーコードの作成ツールです。
`index.html` 1ファイルで完結していて、インターネット上の外部ライブラリやサーバーは使いません。入力した内容は外部に送信されず、すべてブラウザの中で処理されます。

## できること
- QRコード（URL・日本語対応、誤り訂正レベル L/M/Q/H）
- JAN（EAN-13）：12桁入力でチェックデジットを自動計算、13桁入力ではチェック
- Code128 / Code39
- バーコード下の文字表示 ON/OFF
- 画像サイズ（小・中・大）を選んで PNG / SVG で保存

## 使い方（いちばん簡単）
`index.html` をダブルクリックしてブラウザで開くだけで使えます。

## GitHub Pages で公開する手順
1. GitHub で新しいリポジトリを作成します。
2. 「Add file」→「Upload files」で、このフォルダの中身（`index.html` ほか）をアップロードして「Commit changes」。
3. リポジトリの「Settings」→「Pages」を開きます。
4. 「Build and deployment」の Source を「Deploy from a branch」、Branch を `main` ／ `/ (root)` にして「Save」。
5. 1〜2分後、同じ画面に表示される URL（`https://<ユーザー名>.github.io/<リポジトリ名>/`）で開けます。

> 注意：公開リポジトリの GitHub Pages はインターネット上の誰でも閲覧できます。社内利用に限定したい場合は、会社のルール（GitHub Enterprise の非公開 Pages など）に従ってください。

## ファイル構成
| ファイル | 内容 |
|---|---|
| `index.html` | アプリ本体（画面＋下記ソースをまとめたもの）。これだけで動きます |
| `src/main.ts` | 画面の操作（ボタン・入力・保存） |
| `src/codes.ts` | JAN / Code128 / Code39 の生成、SVG・PNG 出力 |
| `src/qr.ts` | QRコード生成（バイトモード・UTF-8、Reed-Solomon 誤り訂正） |
| `src/png.ts` | PNG 画像の書き出し |
| `src/glyphs.ts` | PNG にバーコード下の文字を描くためのビットマップフォント（DejaVu Sans Mono から生成） |

## ソースを変更して index.html を作り直す場合（開発者向け）
`src/` を編集したら、[esbuild](https://esbuild.github.io/) で1ファイルにまとめ、`index.html` 内の `<script>` の中身と差し替えます。

```bash
npx esbuild src/main.ts --bundle --format=iife --target=es2019 --outfile=bundle.js
```
