# 手入れ帖

「前はいつ手入れした？」をすぐに確かめられる、家のメンテナンスノートです。掃除・交換・点検の予定をまとめ、最後に実施した日から次の予定を計算します。

## 使い方

1. 初回は見本で予定と履歴を試せます。「自分の手入れ帖を始める」で空の記録を開くか、「手入れを追加」で最初の項目を登録します。
2. 手入れの名前、場所、初回予定日、周期を入力します。周期は1〜730日または1〜24か月です。
3. 予定の左の丸から、手入れをした日を記録します。過去の日付も記録でき、最新の完了日が次回計算の基準になります。月末に該当日がなければ、その月の末日を使います。
4. 手入れの名前を開くと、メモ、履歴、編集、削除、直近の完了の取り消しを操作できます。項目を削除すると、その完了履歴も削除されます。
5. 「データ管理」から JSON を書き出せます。別のブラウザや端末では、そのファイルを選び、件数を確認して復元します。

月曜から日曜を1週間とし、「今週の予定」には今日から今週の日曜までの予定を表示します。昨日以前は「期限超過」にまとまります。検索は名前・場所・メモを対象とし、ひらがなとカタカナ、全角と半角の違いを吸収します。

## 起動

Node.js 22.17 以上が必要です。ビルドと起動には npm パッケージのインストールが不要です。

```sh
npm run build
npm start
```

[ローカルで手入れ帖を開く](http://127.0.0.1:3000/)

変更を取り込むときはビルドし直します。開いたままのタブがあると、Service Worker の更新は古いタブをすべて閉じるまで待機します。

## 公開

`npm run build` で出力される `dist/` の内容を、HTTPS の静的ホスティングに配置してください。ビルドコマンドは `npm run build`、配信ディレクトリは `dist` です。ルートとプロジェクト用サブパスをサポートします。静的ホストでは JavaScript と Web App Manifest の MIME タイプが正しく設定されていることを確認してください。

GitHub Pages を使う場合は、新規の Pages 用ブランチへ `dist/` の**中身**と空の `.nojekyll` を置き、リポジトリの Settings → Pages → Deploy from a branch でそのブランチの root を選択します。公開先のサイトを開いて初回読み込みと再読み込みを確認します。[GitHub Pages の公開元の設定](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site)

HTTPS または localhost では、Service Worker のインストール後に再訪時のオフライン利用ができます。iPhone では Safari の共有メニューからホーム画面へ追加できます。実行時にサーバー、データベース、有料 API は不要です。静的ホストの無料枠と付与ドメインを使う場合、アプリ固有の月額費用は0円です。

## データとプライバシー

データは配信元の `localStorage` に、パスごとのキーで保管します。通信先はアプリの配信元だけです。アカウント、広告、アクセス解析、位置情報は使いません。ホストを変えたときや端末を移行するときは JSON を使って移行してください。ブラウザのデータ消去やストレージの自動整理に備えて、バックアップを手元に保管できます。

予定は500件、完了履歴は全体で3,000件、バックアップは UTF-8 の JSON で1 MiB までです。復元は現在のデータを置き換えます。保存失敗時はフォームに理由を表示し、元の記録を保ちます。

## テスト

```sh
npm test
npm ci
npx playwright install chromium webkit
# 別ターミナルで npm run build と npm start を実行
npm run test:browser
BROWSER=webkit PROFILE=mobile npm run test:browser
```

`CHROMIUM_EXECUTABLE` を指定すると既存の Chromium で実行できます。`SCREENSHOTS=artifacts` を指定すると提出画面を撮影し、`TEST_URL` で検証先を変更できます。テスト依存は Playwright（Apache-2.0）、axe-core（MPL-2.0）です。

- [競合調査と企画・設計](docs/design.md)
- [品質検証・改善記録](docs/quality.md)
- [素材の出典とライセンス](docs/assets.md)
