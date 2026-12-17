# MONO

**MONO** は、時間、予定、メモ、計算を同じ作業台に置ける日本語のブラウザ用ユーティリティです。アプリを切り替えても稼働中のタイマーや計測をシェルから確認でき、計算や抽選の結果をメモに、次の予定をタイマーにつなげられます。

[公開版を開く](https://hachiwarele.github.io/makeofAI/)

## ワークスペース

ホームには現在時刻、よく使うアプリ、今日の予定、最近のメモ、タイマーを表示します。ウィジェットの表示と配置を変更できます。アプリは長押し、ドラッグ、または並べ替えボタンで配置できます。⌘/Ctrl + K で検索を開き、矢印キーと Enter で移動します。ダーク、ライト、ガラス、モノクロ、システム連動のテーマと、オフにできる音を選べます。

| ツール | できること |
| --- | --- |
| タイマー | 24件まで、同時実行、円形ダイヤルと時分秒入力、開始・一時停止・再開・リセット、独自プリセット、終了音、終了時刻、共通ライブ表示 |
| 電卓 | 四則演算・関数電卓、DEG/RAD、式の編集、優先順位・桁・エラー処理、キーボード、履歴、コピー、メモへ保存 |
| メモ帳 | 作成・自動保存・編集・削除、フォルダ、検索、ピン留め、文字装飾・チェックリスト、ゴミ箱と復元、Markdown または JSON の書き出し |
| 世界時計 | 都市の検索と追加・削除、複数都市のデジタル時刻と時差、アナログ時計、夏時間、回転・拡縮できる地球儀、昼夜境界 |
| カレンダー | 月・週・日、ボタン・キー・スワイプ移動、色、終日、日・週・月・年の繰り返し、編集・削除、今日の予定、予定の開始までのタイマー |
| ストップウォッチ | 開始・停止・再開・リセット、アナログ・デジタル表示、200件までのラップと最短・最長の比較、共通ライブ表示 |
| 単位変換 | 長さ、質量、温度、面積、体積、速度、時間、データ容量。リアルタイム計算、入れ替え、コピー、対応ブラウザでの共有 |
| ランダム | ドラッグでも投げられる3Dサイコロ、3Dコイン、重み付きルーレット、範囲と重複を指定できる整数抽選。選択肢・履歴の保存、コピー、メモ連携 |

## 開発と起動

Node.js 22.18以上が必要です。

```sh
npm ci
npm run dev
```

開発用HTMLは `mono.source.html` です。本番に近い構成で確認する場合は、ビルド後にプレビューします。

```sh
npm run build
npm start -- --host 127.0.0.1 --port 3000 --strictPort
```

[ローカルプレビュー](http://127.0.0.1:3000/)

React・TypeScript・Vite を基盤に、SVG の計器、Three.js と GLSL の地球儀、Canvas の代替描画、CSS 3D の抽選、Web Audio、View Transitions API を組み合わせています。

## 保存と公開

予定やメモは配信元とパス単位でブラウザに保存し、IndexedDB にも記録します。「設定」のバックアップで JSON を書き出し、別端末で復元できます。復元は現在のワークスペースを置き換えます。ブラウザのデータ消去や保存領域の整理に備えて、バックアップを保管できます。

`npm run build` で作成された `dist/` の中身を HTTPS の静的ホストに配置します。相対パスと Service Worker のスコープにより、GitHub Pages のようなサブパス配信にも対応します。このリポジトリの GitHub Pages は `main` のルートを配信します。更新時は `npm run prepare:pages` でルートの公開ファイルを生成し、ソースと一緒にコミットします。無料枠と付与ドメインでアプリの運用費は月額0円です。[GitHub Pages の公開元の構成](https://docs.github.com/ja/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site)

初回のオフラインキャッシュが作られた後はネット接続なしで使えます。iPhone では Safari の共有メニューでホーム画面に追加できます。更新時に古いタブが開いている場合は、すべて閉じて開き直すと新しいキャッシュへ切り替わります。バックグラウンドや画面ロック中の終了音はブラウザとOSに依存します。復帰時は終了予定時刻や経過時間から表示を補正します。

## 検証資料

```sh
npm test
npx playwright install chromium webkit firefox
# npm start で本番ビルドを配信してから実行
npm run test:browser
BROWSER=webkit PROFILE=iphone npm run test:browser
BROWSER=firefox PROFILE=tablet npm run test:browser
```

`QA_CASES=layout,workflows,offline,storage,axe,quality` で検査対象、`SCREENSHOTS=artifacts` で撮影先、`TEST_URL` で接続先を指定できます。既にある Chromium は `CHROMIUM_EXECUTABLE=/usr/bin/chromium` で使用できます。

- [開発の再開点と進捗](PROGRESS.md)
- [設計調査と3案の試作](docs/research.md)
- [素材とライセンス](docs/assets.md)
- [回帰テストと最終レビュー](docs/verification.md)
