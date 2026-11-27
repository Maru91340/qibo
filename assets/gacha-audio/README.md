# 抽卡模拟音频素材

准备日期：2026-11-25。仅在本地下载、筛选和转码，未修改 HTML、小程序源码或上传云存储。

## 使用文件

只使用 ready/ 内的六个 MP3。originals/、licenses/ 和本说明用于留档，不应打包或部署。

| 用途 | 文件 | 解码后时长 | 体积（1 KB = 1024 字节） | 作者 |
|---|---|---|---|---|
| 卡池背景音乐 | `bgm-pool.mp3` | 33.652 秒 | 263.5 KB | isaiah658 |
| 切换卡池 | `sfx-pool-switch.mp3` | 0.122 秒 | 1.5 KB | Kenney |
| 点击抽卡 | `sfx-draw.mp3` | 0.539 秒 | 4.7 KB | Kenney |
| 三星获取 | `sfx-rarity-3.mp3` | 0.692 秒 | 6.0 KB | Kenney |
| 四星获取 | `sfx-rarity-4.mp3` | 0.933 秒 | 9.7 KB | Kenney |
| 五星获取 | `sfx-rarity-5.mp3` | 1.387 秒 | 17.2 KB | Kenney |

六个成品总计 309867 字节，约 302.6 KB。五个短音效总计 39.1 KB。

这是第一套候选素材，尚未由用户试听确认。文件名表达计划用途，并非原作者对音效的命名。

## 来源与授权

- 背景音乐：isaiah658 的 Heavenly Loop，https://opengameart.org/content/heavenly-loop 。原作者说明为 seamless heavenly / dreamy sound loop，CC0；可不署名，作者欢迎自愿署名。
- 切池、抽卡、三星：Kenney Interface Sounds，https://kenney.nl/assets/interface-sounds 。原始文件分别为 glass_002.ogg、confirmation_002.ogg、glass_004.ogg。
- 四星、五星：Kenney Music Jingles，https://kenney.nl/assets/music-jingles 。原始文件分别为 jingles_STEEL00.ogg、jingles_STEEL02.ogg。
- 三个素材来源均为 CC0 1.0：https://creativecommons.org/publicdomain/zero/1.0/ 。来源页面快照和 Kenney 包内原始 License.txt 保存在 licenses/，未改写。
- originals/ 保留原始背景音乐、所选五个音效和两份 Kenney 原始 ZIP，便于换格式或换音效。不包含蓝色星原官方音频。

## 转码与检查

- 背景音乐：MP3、44.1 kHz、双声道、64 kbps，完整保留原始约 33.65 秒长度；不额外加入淡入淡出或静音。
- 五个短音效：MP3、44.1 kHz、单声道、64–96 kbps；转码前缩放到约 -6 dBFS 峰值，转码后检查峰值未超过 0 dBFS。
- 六个文件均使用 FFmpeg 完整解码检查通过；具体来源、SHA-256、字节数和音频参数见 manifest.json。
- MP3 文件写入时长和无缝播放元数据，但具体播放器不一定使用这些信息。原素材支持循环不代表微信小程序 InnerAudioContext.loop 在所有手机上都完全无缝；接入后必须真机反复试听循环处，必要时再调整播放衔接。
- 本次未进行微信真机播放、主观听感验收或云存储访问验证。

## 微信小程序后续建议

- 背景音乐放云存储，用户开启音乐时下载并缓存；复用本地缓存路径，避免每轮循环或切池重新请求。缓存可能被系统清理，需保留失效后重新下载的逻辑。
- 五个短音效合计仅约 39 KB，可放小程序静态资源目录，避免第一次点击时临时请求造成延迟；若统一放云存储，进入抽卡页后预先下载并复用缓存。
- 背景音乐优先通过 InnerAudioContext 播放。压缩文件体积不等于运行内存占用；如把整首背景音乐解码成浮点 PCM，约需 11.3 MiB，因此不要为了循环而预先解码整首背景音乐，除非真机验证有必要。
- 分开控制背景音乐和音效音量；页面离开时暂停背景音乐，页面卸载时释放音频实例。
- 十连只播放一次抽卡音，结果只播放最高星级对应音效，避免多声叠加。
- 本次未配置 cloud:// fileID、上传白名单或云存储映射；实际上传应沿用仓库规定的上传流程。
