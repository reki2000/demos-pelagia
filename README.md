# PELAGIA — サンゴ礁の海

32種類の熱帯魚が泳ぐ水中を自由に移動できる、Three.js と WebGPU の3Dデモです。WebGPU が使えない場合は WebGL 2 に切り替わります。

[デモを開く](https://reki2000.github.io/rgallery/assets/pelagia.htm) · [ギャラリー](https://reki2000.github.io/rgallery/#project-pelagia)

## 操作

- 魚をクリック、または図鑑から選んで追従。ドラッグで見回し、ホイールで前後移動
- W / S で前後、A / D で左右、Q / E で下降・上昇、Shift で加速
- R で視点をリセット。画面右下のコンパスからタッチ操作と観察ポイントを利用可能

## 画質

画面右下の「画質」で 自動 / 低 / 中 / 高 を選べます。選択はブラウザに保存され、切り替え時に再読み込みします。`?q=low` のような URL 指定は保存済みの選択より優先されます。

| | 低 | 中 | 高 |
|---|---|---|---|
| 魚の数(群れ) | 約160匹 | 約270匹 | 約390匹 |
| 解像度の上限 | 0.9 Mピクセル | 2.0 Mピクセル | 3.6 Mピクセル |
| 輪郭のアンチエイリアス | なし | 4× MSAA | 4× MSAA |
| ボケ・光芒の標本数 | 8 / 8 | 14 / 12 | 26 / 20 |
| 影 | 魚のみ | 魚・岩・海藻 | 魚・岩・海藻(光芒も遮る) |

自動では端末に応じて段階を選び、重いときは描画解像度を下げます。

## ローカル実行

ビルド済みの HTML は単独で動作します。WebGPU の利用には localhost または HTTPS を推奨します。

```sh
python3 -m http.server 3000 --directory docs
```

http://localhost:3000/ を開いてください。実写と調整前後の比較は http://localhost:3000/comparison.html で確認できます。

## 再ビルド

Node.js 22 と npm を使用します。

```sh
npm ci
npm run build
```

ビルドは次のソースを `docs/index.html` にまとめます。

- `src/main.js` 起動、カメラ、操作 / `src/index.html` 画面 / `src/quality.js` 画質の段階
- `src/water.js` 水の色と減衰、水面、コースティクス、影、粒子、ボケと光芒
- `src/scenery.js` 写真から切り出したサンゴ礁の層、砂地、岩、海藻
- `src/fish.js` 魚の形状と質感 / `src/swim.js` 群れと行動
- `src/*.webp` 魚と背景のテクスチャ

`npm test` で魚の行動を検査します。背景の層(`b.webp`、`c.webp`、`layers.json`)は `python3 tools/cutout.py` で `r.webp` から作り直せます。必要なパッケージはスクリプトの冒頭に記載しています。

比較ページは独立した静的ファイルです。

GitHub Pages では main ブランチの /docs を公開対象にします。Three.js のライセンス表記は HTML 内に、比較写真の作者、出典、ライセンスは各写真の下に記載しています。遊泳や呼吸は観察用に簡略化した表現です。
