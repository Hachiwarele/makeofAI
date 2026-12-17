# MONOの設計研究

## 調べた設計原則

- Apple HIG の Materials と Liquid Glass では、素材が操作面と背後のコンテンツを区別し、背景の色を受けながら階層を保つ。MONO ではテーマの光沢を操作面に集中させ、時刻・目盛り・本文の可読性を独立して調整する。[HIG Materials](https://developer.apple.com/design/human-interface-guidelines/materials) · [Liquid Glass](https://developer.apple.com/documentation/technologyoverviews/liquid-glass)
- visionOS の設計指針では、ウインドウと立体、没入空間の違いを用途に合わせて選ぶ。MONO のホームは時刻と日常操作が収まる平面を維持し、地球儀と確率ツールの立体を軌跡や状態の理解に使う。[Designing for visionOS](https://developer.apple.com/design/human-interface-guidelines/designing-for-visionos)
- Linear の UI 再設計では、サイドバー、タブ、見出し、パネルの整列とナビゲーションの密度を揃え、操作の階層を整理している。MONO でも常設のアプリ列に面積を使いすぎず、ツール本体に視線を向ける。[Linear UI redesign](https://linear.app/now/how-we-redesigned-the-linear-ui)
- Raycast の公式サイトはキーボード起点でツールへ移る設計を紹介する。Arc の公開リリースノートではサイドバー、スペース、コマンドからの移動を確認した。MONO はショートカットで検索を開き、現在のアプリと稼働中の機能をシェルで把握できる構成にした。[Raycast](https://www.raycast.com/) · [Arc リリースノート](https://resources.arc.net/hc/en-us/articles/20498293324823-Arc-for-macOS-2024-2026-Release-Notes)
- Awwwards 掲載の Active Theory v5 は作品閲覧をリアルタイムの空間に結び付ける。CSS Design Awards 掲載の Ardor Retro Computer は端末の起動と表示を物理的な機器に結び付ける。MONO では、操作の結果を視覚表現と一致させる方針を採った。地球儀は時刻と昼夜、抽選の立体は面や針と結果を同期させる。[Active Theory v5](https://www.awwwards.com/sites/active-theory-v5) · [Ardor Retro Computer](https://www.cssdesignawards.com/sites/ardor-retro-computer/50317/)
- Grand Seiko SBGX261 の製品写真と仕様では、黒いダイヤル上の明るい針と大きさを変えた目盛りを参照した。MONO は目盛り、針、操作可能な状態を線の濃淡と焼き付けた橙色に割り当てる。[Grand Seiko SBGX261](https://www.grand-seiko.com/jp-ja/collections/sbgx261)

Apple の本文は公式配信の DocC データでも確認した。受賞事例は公開された紹介・画像を参照し、実装コードや製品素材は取り込んでいない。

## 3つのブラウザ試作

| 案 | 情報の置き方 | 操作の考え方 | 比較結果 |
| --- | --- | --- | --- |
| **計器卓** | 中央に時刻、横に8アプリ、別の列に稼働状況・予定 | アプリ名を直接選択し、必要な情報を周辺で確認 | 現在時刻、稼働状態、次の操作を同時に見られ、作業を切り替えやすい。モバイルはアプリ列を移し、主表示を確保 |
| 光学スタック | 中央に選択中のアプリ、ランチャーは手前に開く | ガラスの層を開いてアプリを切り替え、1つの操作に集中 | 光源に対する反応が分かりやすい。毎回アプリ一覧を開く必要があり、複数機能の常時把握に向きにくい |
| 工具の軌道 | 外周にアプリ、中央に選択中の操作 | 隣の工具へ送り、目的の工具を空間から直接選択 | 次の操作への動きに意味がある。狭い画面で外周の選択対象と中央領域が重なりやすく、名前を一覧しにくい |

**計器卓を採用**した。時間を見る、タイマーを追加する、別のアプリへ移るという頻出操作が一続きになる。光学スタックの素材と光は専用テーマに、工具の軌道の運動は地球儀・抽選の操作に取り入れた。

Chromium で1440px・390pxの各3案を撮影し、タイマーの分調整と開始、アプリの選択、ガラスの一覧開閉、軌道を送る操作を確認した。初回の390px検証では、軌道上の「世界時計」に中央のパネルが重なり、タップできなかった。軌道の半径とパネルの占有幅を変更し、再テストを通過した。試作は情報設計の比較用で、中央の機能比較はタイマーを対象にした。

```sh
npx vite --open /design-prototypes/
CHROMIUM_EXECUTABLE=/usr/bin/chromium node design-prototypes/capture.mjs
```

## 技術評価

| 対象 | 比較した方法 | 採用方針 |
| --- | --- | --- |
| ガラスの光 | 背景上の CSS 反射とぼかし、画面全体を描くシェーダー | シェルで CSS の光反応を使う。背景の再描画に依存しない文字面を確保し、ぼかしを表示できない条件でも操作を保つ |
| 地球儀 | 画像だけの地図、Canvas による投影、WebGL の3D球面 | Three.js の球面と昼夜シェーダーを遅延読み込みする。WebGL が使えない場合は Canvas に切り替える |
| 抽選 | ランダム結果と演出を別に決める、物理エンジンだけで結果を決める、選択結果への姿勢を計算する | 一度決めた結果に対応する姿勢・角度へ収束させる。乱数の偏りと結果の再現性を演出から独立して検証できる |
| 画面遷移 | DOMを即時切替、全画面アニメーション専用ライブラリ、ブラウザ標準の遷移 | 安定した共通ナビゲーションと軽量な遷移を土台にし、利用できる環境で遷移を強化する |
| 計器とダイヤル | Canvas、SVG、CSS | 解像度によらず目盛りを出せる図形を優先。回転や数値入力を併用し、ポインター以外の操作経路も残す |
| 端末内運用 | アカウント同期、IndexedDB、端末内の即時ストア | 小さな構造化データを端末内に保存し、バックアップを復元できる静的配信にする。オフラインは Service Worker を利用 |
| 時間計測 | 描画フレームや interval の積算、終了時刻と実経過の比較 | 時刻・経過時間から状態を復元する。タブの描画停止中も経過は失われず、音の再生可否はブラウザに従う |

[Three.js ドキュメント](https://threejs.org/docs/) · [View Transition API](https://developer.mozilla.org/en-US/docs/Web/API/View_Transition_API) · [Page Visibility API](https://developer.mozilla.org/en-US/docs/Web/API/Page_Visibility_API) · [Service Worker API](https://developer.mozilla.org/en-US/docs/Web/API/Service_Worker_API) · [IndexedDB API](https://developer.mozilla.org/en-US/docs/Web/API/IndexedDB_API)
