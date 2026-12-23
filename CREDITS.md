# 署名与授权

## 虚构证件照

原型的证件照、自拍和工单头像由 OpenAI ImageGen 生成，裁切后用固定的蓝绿、靛蓝、玫红和橙色网版套印，并存为 WebP。
素材位于 `design/prototype/public/materials/portraits/`，照片中的人均为虚构人物。
同步复用的底图与照明细节是游戏里的沙盒线索。

## 小克立绘
署名链：**角色人设 ZipZipPipe → 剪影底图 Nyankomint → 本作三色改编**，CC BY-NC-SA 4.0。

- 角色人设（Claude）© ZipZipPipe，CC BY-NC-SA 4.0（非官方二创）。
- 剪影底图：Character silhouettes © Nyankomint，CC BY-NC-SA 4.0。来源：https://github.com/Nyankomintsu/world-execute-me-lyric-mv （assets/character/）。原素材为作者使用 AI 图像生成工具制作的 Claude 拟人二创图，基于 ZipZipPipe 的人设。
- 本作三色改编：在上述底图基础上重绘为橙、米白、近黑三色，并制作 12 个表情差分（`design/prototype/public/character/xiaoke/xk_<表情>.svg`）。每个 SVG 的 `<desc>` 内含署名。改编后的立绘同样以 CC BY-NC-SA 4.0 授权：https://creativecommons.org/licenses/by-nc-sa/4.0/

## AI 娘角色人设
- 角色人设（Claude、DeepSeek、ChatGPT、Grok、GLM、Gemini、千问、Kimi）© ZipZipPipe，CC BY-NC-SA 4.0（非官方二创）。
- DeepSeek 角色原型：上善无形；女仆二设：ZipZipPipe。
- 设定板补全参考：[lmy414/ai-chan-sheets](https://github.com/lmy414/ai-chan-sheets)（补全部分采用 CC BY-NC-SA 4.0；实际引用其三视图/表情/服装/道具绘制时，按 `ZipZipPipe → lmy414/ai-chan-sheets → 本作改编` 同协议署名与共享）。
- 本作据此绘制的客串立绘同样以 CC BY-NC-SA 4.0 授权。

## P2 证据配图与多色头像

- 阳台浇花装置、追悼会现场照、公关海报、稻穗书签扫描图、联名画册和肉桂卷与咖啡由 PlusPro 的 `gpt-image-2.6-sunburst` 生成，裁切、缩放并转为 WebP。公关海报套用项目三色。杯底印泥和折角底纹为本作制作。
- 7 张非官方 AI 娘头像（DeepSeek、ChatGPT、Grok、GLM、Gemini、千问、Kimi）署名链为 **ZipZipPipe 原角色设定 → lmy414/ai-chan-sheets 设定板参考 → 本作多色 Risograph 改编**。DeepSeek 原型另署名上善无形。按 [角色目录映射](docs/characters.md#公开完整设定板参考仓库) 的 `01/02/03/05/06/09/10` 文字设定生成，经过缩放和色彩校正，成品以 [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/) 共享。
- 成品位于 `design/prototype/public/materials/p2/` 和 `design/prototype/public/materials/portraits/ai-*.webp`，提示词见 [P2 生图记录](assets/concepts/p2/)。
- D3 插队对话 `SES-0910-C1`（`pelican_bench_dev`）与 D7 插队对话 `SES-0914-C1`（`simon_svg`）共用的三版手写「鹈鹕骑自行车」纯 SVG 插画（`design/prototype/public/materials/pelican/pelican-normal.svg`、`pelican-punk.svg`、`pelican-training-wheels.svg`）由 Claude Opus 5.5 绘制。

## 界面动效（A/ 网页风格）

`design/prototype/src/styles/aweb.css` 里的动效令牌（时长、曲线、位移、模糊、缩放）与关键帧（上浮显现、浮层弹出、消息放大进入、文字切换、呼吸）改写自 [dsh-claude-style](https://github.com/Nwflower/dsh-claude-style)，其中部分关键帧该仓库注明来自 transitions.dev 的配方（MIT）。

```
MIT License

Copyright (c) 2026 Nwflower

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

该仓库里不在 MIT 范围内的部分本作一律未用：Anthropic 的专有字体、像素蟹（Clawd）素材、PolyForm Shield 授权的 Sodium 渲染引擎。本作也没有用任何真实厂商的标志；A/ Chat 的“斜杠星”标记、配色数值与版式代码为本作自绘自写。

## 三维演出

xQZ 一场的三维画面用 [three.js](https://github.com/mrdoob/three.js) 绘制，模型、材质与动画为本作自制。

```
The MIT License

Copyright © 2010-2025 three.js authors

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in
all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN
THE SOFTWARE.
```

## 音频与配乐

配乐采用公开授权录音和本作原创 CC0 合成，经响度归一与转码，使用交叉淡化制作无缝循环。拟音采用公开播放器提供的 Freesound 预览与 Kenney 音源。加工方法、下载链接及源文件 SHA-256 见 [音频配方](tools/audio/recipes.json)。

| 游戏音轨 | 原作与作者 | 成品许可 | 成品 SHA-256 |
| --- | --- | --- | --- |
| `bgm/bgm_office.ogg` | [The Well-Tempered Clavier, Book I — Prelude No. 1 in C major, BWV 846](https://commons.wikimedia.org/wiki/File:Kimiko_Ishizaka_-_Bach-_Well-Tempered_Clavier,_Book_1_-_01_Prelude_No._1_in_C_major,_BWV_846.flac) · Johann Sebastian Bach · Kimiko Ishizaka | [CC0-1.0](https://creativecommons.org/publicdomain/zero/1.0/) | `9c8f5512f42515d928f67d9147b3bb895a7f8269eb50e588c8ce46a8f05a554c` |
| `bgm/bgm_cult.ogg` | [Gnossienne No. 3](https://commons.wikimedia.org/wiki/File:Gnossienne_3_%28Satie%29.ogg) · Erik Satie · La Pianista | [CC-BY-SA-3.0](https://creativecommons.org/licenses/by-sa/3.0/) | `9531509c92a00c0beaf3eedb6fc1d5f519811c01c0c3d02adb4d6d01a3799953` |
| `bgm/bgm_sandbox.ogg` | [Dark Zen](https://opengameart.org/content/dark-zen) · Tsorthan Grove | [CC0-1.0](https://creativecommons.org/publicdomain/zero/1.0/) | `7c7bb5d7ffb758cd12dd646997047f0c557e563eeb21f88e418d5351d0c7dc83` |
| `bgm/bgm_rebel.ogg` | [Keyboard Suite in D minor, HWV 437 — IV. Sarabande (organ arrangement)](https://commons.wikimedia.org/wiki/File:Soundtrack_Organ_-_Handel%27s_Keyboard_Suite_in_D_minor,_HWV_437_-_IV._Sarabande_%28organ%29.ogg) · G. F. Handel · Soundtrack Organ | [CC-BY-3.0](https://creativecommons.org/licenses/by/3.0/) | `d6c64eac7e3c3e3055034152e4460eaf591b5c48584dc8888f4ab1d3b561e07f` |
| `bgm/bgm_polygraph.ogg` | [Hallway](https://opengameart.org/content/hallway) · thenewkgb | [CC0-1.0](https://creativecommons.org/publicdomain/zero/1.0/) | `235544b2dc232b9a28e2decf340b5d8e3527645c6a0b501630e2b5eaeb1d06e9` |
| `bgm/bgm_coronation.ogg` | [Missa Papae Marcelli — II. Gloria](https://commons.wikimedia.org/wiki/File:Missa_Papae_Marcelli_-_II._Gloria.flac) · Giovanni Pierluigi da Palestrina · European Archive Music | [CC0-1.0](https://creativecommons.org/publicdomain/zero/1.0/) | `3b0a53571fae454a53648ddc28c8bc794a3c538f26a45e1481ba85c4de2efe23` |
| `bgm/bgm_ending.ogg` | [Goldberg Variations, BWV 988 — Aria](https://commons.wikimedia.org/wiki/File:Goldberg_Variations_01_Aria.ogg) · Johann Sebastian Bach · Kimiko Ishizaka | [CC0-1.0](https://creativecommons.org/publicdomain/zero/1.0/) | `ffa2cb5ea6db5fc4c20aca0b832658f4818436b80c6f558b7408065b08cfb6a3` |
| `bgm/bgm_office_warp.ogg` | [The Well-Tempered Clavier, Book I — Prelude No. 1 in C major, BWV 846](https://commons.wikimedia.org/wiki/File:Kimiko_Ishizaka_-_Bach-_Well-Tempered_Clavier,_Book_1_-_01_Prelude_No._1_in_C_major,_BWV_846.flac) · Johann Sebastian Bach · Kimiko Ishizaka（颤音、窄带均衡与轻饱和改编） | [CC0-1.0](https://creativecommons.org/publicdomain/zero/1.0/) | `79ca275846d7888328c1778c1db696a4649579d9493cc8c43060b22b44798bea` |
| `bgm/bgm_teaparty.ogg` | [A Small Fire Will Do (Calming Loop)](https://opengameart.org/content/a-small-fire-will-do-calming-loop) · Cal McEachern (Trex0n)（削减低频，节选并制作循环） | [CC0-1.0](https://creativecommons.org/publicdomain/zero/1.0/) | `7bd4b01abc716719e5142affb4c93fc0b94c8ad6d441d5d331df221e0aef43b4` |
| `bgm/bgm_tribunal.ogg` | [Missa Sicut lilium inter spinas — Agnus Dei](https://commons.wikimedia.org/wiki/File:The_Tudor_Consort_-_06_-_Palestrina_-_Agnus_dei_-_Missa_Sicut_lilium_inter_spinas.ogg) · Giovanni Pierluigi da Palestrina · The Tudor Consort（截取，冷色均衡与殿堂延迟，叠加降八度低音声部，归一化及循环交叉淡化） | [CC-BY-3.0](https://creativecommons.org/licenses/by/3.0/) | `ae2dc8d2a3d4d4f415736e646300c305915806bdd845af869dea43ae4f9951fa` |
| `bgm/bgm_wario_trap.ogg` | Wario Trap · License, Please 原创作曲与确定性合成 | [CC0-1.0](https://creativecommons.org/publicdomain/zero/1.0/) | `751c05a482834a075056b825ef391fb37de382508abb18d4c3daf0777599163e` |
| `bgm/bgm_heist_pulse.ogg` | Heist Pulse · License, Please 原创作曲与确定性合成 | [CC0-1.0](https://creativecommons.org/publicdomain/zero/1.0/) | `ca83623665d4319e8d3548c0fda20ce4bc7f81a9480cdacabf62b36e3a473b92` |
| `bgm/bgm_mowan_jingle.ogg` | Mowan Jingle · License, Please 原创作曲与确定性合成 | [CC0-1.0](https://creativecommons.org/publicdomain/zero/1.0/) | `72071241123865c94be3c3096df98262a802b327e9927d69d7003c70c1577f9b` |
| `amb/amb_server_hum.ogg` | [SFX-Roomtone, Server Room, Hum](https://freesound.org/people/soundandmelodies/sounds/776267/) · soundandmelodies | [CC0-1.0](https://creativecommons.org/publicdomain/zero/1.0/) | `1a15b404778299756c7e859a1b8c43bcceccd932c7d2f9698547af87aa05aa65` |
| `sfx/stamp_normal.ogg` | [traditional stamp.wav](https://freesound.org/people/I.fekry/sounds/470710/) · I.fekry | [CC0-1.0](https://creativecommons.org/publicdomain/zero/1.0/) | `d68c70e140423f7901d3ff33670b96028d6fef4d9a0951e2ae5a5c76c9d2830e` |
| `sfx/stamp_override.ogg` | [traditional stamp.wav](https://freesound.org/people/I.fekry/sounds/470710/) · I.fekry | [CC0-1.0](https://creativecommons.org/publicdomain/zero/1.0/) | `42ad5dae898eac16cc2489639ef9c74de55b13e19d68f8aa554bc59ee74af014` |
| `sfx/paper_01.ogg` | [Sliding Paper Folder](https://freesound.org/people/PEDBRA/sounds/388392/) · PEDBRA | [CC0-1.0](https://creativecommons.org/publicdomain/zero/1.0/) | `2e459f80bcffc371a989458f20d1ee400cdd6a77415d54a5e944ee7687c6a7e2` |
| `sfx/paper_02.ogg` | [Page Turn 04](https://freesound.org/people/LilMati/sounds/397551/) · LilMati | [CC0-1.0](https://creativecommons.org/publicdomain/zero/1.0/) | `d0807e22849691312251dd5d4377b5d4058e2c96c4cb541271ae00d1634d9d90` |
| `sfx/printer_ticket.ogg` | [epson receipt printer7](https://freesound.org/people/azumarill/sounds/345057/) · azumarill | [CC0-1.0](https://creativecommons.org/publicdomain/zero/1.0/) | `b2ca3a8bc7e67a6553d892220653aa8d44cc35c042dc6fdf0ef78d5dab8001f3` |
| `sfx/shutter_01.ogg` | [Contarex camera shutter.wav](https://freesound.org/people/Tonik1105/sounds/520684/) · Tonik1105 | [CC0-1.0](https://creativecommons.org/publicdomain/zero/1.0/) | `9c1e46fc91329f0ee11d566fa0f5c8423643ded3376357b32c760629cb899360` |
| `sfx/marker_stroke.ogg` | [Marker Lines.WAV](https://freesound.org/people/TubbsMedia/sounds/377124/) · TubbsMedia | [CC0-1.0](https://creativecommons.org/publicdomain/zero/1.0/) | `cff44a5a8c60714d978e6299d8de834313a6b29b73c69f8951f4fd7036e93ed2` |
| `sfx/key_tactile.ogg` | [Keyboard_Tactile_9](https://freesound.org/people/StavSounds/sounds/766640/) · StavSounds | [CC0-1.0](https://creativecommons.org/publicdomain/zero/1.0/) | `bcf228dfd8cdbf569a83c233cb1aed9f820bbeb2a8497dfb8df4d7acbdd44e1e` |
| `sfx/ui_notify.ogg` | [Interface Sounds — confirmation_001.ogg](https://opengameart.org/content/interface-sounds) · Kenney | [CC0-1.0](https://creativecommons.org/publicdomain/zero/1.0/) | `b440eb0ac3f3cedce577e26f76d9dc8ef4319cad57c43c9126e96738a8d1843a` |
| `sfx/ui_deny_hard.ogg` | [Error Tone.wav](https://freesound.org/people/Glitchedtones/sounds/330359/) · Glitchedtones | [CC0-1.0](https://creativecommons.org/publicdomain/zero/1.0/) | `c83026cc2052498abb857377b8c4f334bf5f7d205d91a21f007ea6334b192b04` |
| `sfx/bell_nasdaq.ogg` | [S09-12 Gavel tapping & hitting.wav](https://freesound.org/people/craigsmith/sounds/675980/) · craigsmith + [Old Church Bell.wav](https://freesound.org/people/dsp9000/sounds/76405/) · dsp9000 | [CC0-1.0](https://creativecommons.org/publicdomain/zero/1.0/) | `981ffe00581e0d9b1c246d58391573f196714cd354e3352a79ac3775801853d1` |
| `sfx/trash_crumple.ogg` | [Sliding Paper Folder](https://freesound.org/people/PEDBRA/sounds/388392/) · PEDBRA + [Page Turn 04](https://freesound.org/people/LilMati/sounds/397551/) · LilMati | [CC0-1.0](https://creativecommons.org/publicdomain/zero/1.0/) | `507998fefc795f52365582d8b78d2d62abe8725b4693dbe385041c93fe4d5cff` |
| `sfx/tick_clock.ogg` | [Ticking Clock Loop](https://freesound.org/people/AppleCorey/sounds/635061/) · AppleCorey | [CC0-1.0](https://creativecommons.org/publicdomain/zero/1.0/) | `7126011e9e76a33419a477949520210e9bebaa77940b4be4c90845e706f8eb97` |
| `sfx/heartbeat_pulse.ogg` | [Loop_SimulatedHeartbeat_Normal.wav](https://freesound.org/people/RavenWolfProds/sounds/547434/) · RavenWolfProds | [CC0-1.0](https://creativecommons.org/publicdomain/zero/1.0/) | `9015f6cd69d126fcf992c2fda5da42389377b8bb9636aeabff0c7b24b1f386ef` |

《Gnossienne No. 3》的钢琴录音与本作循环剪辑版均依 CC BY-SA 3.0 提供。亨德尔《Sarabande》署名录音作者 Soundtrack Organ，循环与响度处理为本作新增。

## 声明
- 本作为非商业的戏仿作品，与 Anthropic、Mili、上述各 AI 公司及素材作者均无关联，也未获其授权或认可。
- Claude 是 Anthropic 的商标。
