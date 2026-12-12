# PELAGIA — サンゴ礁の海

32種類の熱帯魚が泳ぐ水中を自由に移動できる、Three.js と WebGPU の3Dデモです。WebGPU が使えない場合は WebGL 2 に切り替わります。

[デモを開く](https://reki2000.github.io/rgallery/assets/pelagia.htm) · [ギャラリー](https://reki2000.github.io/rgallery/#project-pelagia)

## 操作

- 魚をクリック、または図鑑から選んで追従。ドラッグで見回し、ホイールで前後移動
- W / S で前後、A / D で左右、Q / E で下降・上昇、Shift で加速
- R で視点をリセット。画面右下のコンパスからタッチ操作と観察ポイントを利用可能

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

ソースは `src/main.js`、画面は `src/index.html`、生成した魚と背景のテクスチャは `src/*.webp` にあります。ビルドはこれらを `docs/index.html` にまとめます。比較ページは独立した静的ファイルです。

GitHub Pages では main ブランチの /docs を公開対象にします。Three.js のライセンス表記は HTML 内に、比較写真の作者、出典、ライセンスは各写真の下に記載しています。遊泳や呼吸は観察用に簡略化した表現です。
