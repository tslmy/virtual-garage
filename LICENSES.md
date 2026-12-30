# 每样东西的出处和许可

| 文件                                                          | 是什么                                                                       | 作者                                | 许可                            |
| ------------------------------------------------------------- | ---------------------------------------------------------------------------- | ----------------------------------- | ------------------------------- |
| `index.html`、`src/`、`style/`、`skills/`、`tests/`、说明文字 | 网页、做车的工具、测试和测试用的方盒子                                       | 本项目                              | MIT，见 `LICENSE`               |
| `tex/garage.glb`、`poster.jpg`                                | 车库的形状和事先算好的灯光，车库的照片                                       | 本项目，自己建模，用 Blender 算的光 | MIT，见 `LICENSE`               |
| `tex/plastic.png`                                             | 按键上塑料的颗粒                                                             | 本项目                              | MIT，见 `LICENSE`               |
| `tex/detail.jpg` 左                                           | 墙面，[white_plaster_02](https://polyhaven.com/a/white_plaster_02)           | Rob Tuytel，Poly Haven              | CC0 1.0                         |
| `tex/detail.jpg` 中                                           | 顶板，[concrete_slab_wall](https://polyhaven.com/a/concrete_slab_wall)       | Dimitrios Savva，Poly Haven         | CC0 1.0                         |
| `tex/detail.jpg` 右                                           | 地面，[smooth_concrete_floor](https://polyhaven.com/a/smooth_concrete_floor) | Dimitrios Savva，Poly Haven         | CC0 1.0                         |
| `snd/roll.mp3`                                                | 车轮滚动，[Vehicle Drive-By](https://freesound.org/s/336205)                 | Anthousai                           | CC0 1.0                         |
| `snd/bump.mp3`                                                | 碰到挡车器，[Car Trunk](https://freesound.org/s/433591)                      | jacklmurr27                         | CC0 1.0                         |
| `snd/cloth_off.mp3`                                           | 绒布滑落，[Blanket Movement 4](https://freesound.org/s/320142)               | OwlStorm                            | CC0 1.0                         |
| `snd/cloth_drag.mp3`                                          | 拖绒布，[Blanket Movement 1](https://freesound.org/s/320137)                 | OwlStorm                            | CC0 1.0                         |
| `snd/switch.mp3`、`snd/tick.mp3`                              | 开关和灯管，[100 CC0 SFX](https://opengameart.org/content/100-cc0-sfx)       | rubberduck                          | CC0 1.0                         |
| `fonts/garage-sign.woff2`                                     | 牌子上的字：汉字来自 Noto Sans SC，数字和字母来自 Overpass                   | Adobe；The Overpass Project Authors | SIL OFL 1.1，见 `fonts/OFL.txt` |
| `lib/three/`                                                  | [three.js](https://threejs.org) 0.169 和它的 GLTFLoader、BufferGeometryUtils | three.js authors                    | MIT，见 `lib/three/LICENSE`     |
| `lib/three/addons/libs/meshopt_decoder.module.js`             | [meshoptimizer](https://github.com/zeux/meshoptimizer) 的解码器              | Arseny Kapoulkine                   | MIT，写在文件开头               |

CC0 的贴图和声音不要求署名，写在这里是想让人找得到原作。贴图改成了灰度，声音剪短过。

`npm install` 另外下载、不在这个仓库里的工具，网页都不用它们：

- 做车：glTF Transform（MIT）、meshoptimizer（MIT）、glTF Validator（Apache 2.0）。
- 整理代码：Prettier（MIT）、oxlint（MIT）、prek（MIT）。
- 测试：Playwright（Apache 2.0），第一次测试时它会下载 Chromium（BSD 等）。
