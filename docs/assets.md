# MONO の素材とライセンス

- **自作素材**。MONO のロゴと PWA アイコン、ホームと計測の文字盤、光沢・目盛り、地球儀の描画シェーダー、抽選用の立体と軌跡、Web Audio の合成音。参考にした製品のアセットは含まない。
- **地球儀の海岸線**。Natural Earth の 1:110m Land（Public Domain）を WebP のマスクに加工。[出典・加工記録](../src/apps/earth/README.md)
- **フォント**。Space Grotesk Variable（SIL Open Font License 1.1）、日本語は端末のシステムフォント。[Space Grotesk](https://github.com/floriankarsten/space-grotesk) · [Fontsource パッケージ](https://www.npmjs.com/package/@fontsource-variable/space-grotesk)
- **実行時ライブラリ**。React・React DOM・Scheduler・Three.js・Decimal.js は MIT。Lucide React は ISC と、由来するアイコンの MIT 表記を含む。[React](https://github.com/facebook/react) · [Three.js](https://github.com/mrdoob/three.js) · [Decimal.js](https://github.com/MikeMcl/decimal.js) · [Lucide](https://lucide.dev/license)
- **開発と検証**。Vite と React プラグインは MIT、TypeScript と Playwright は Apache-2.0、axe-core は MPL-2.0。実行時には配布しない。[Vite](https://github.com/vitejs/vite) · [TypeScript](https://github.com/microsoft/TypeScript) · [Playwright](https://github.com/microsoft/playwright) · [axe-core](https://github.com/dequelabs/axe-core)

実行時ライブラリとフォントのライセンス全文を [third-party-licenses.txt](../public/third-party-licenses.txt) に収録し、サイトにも同梱します。
