# DSH 皮肤组

为 [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness) 的 Agent 预设绑定外观。可单独制作背景、立绘或品牌包，也可组合使用。未单独绑定的预设继承默认组，选择「不启用」即可例外。此项目为社区插件，不是 DeepSeek 官方产品。

| 模块 | 功能 |
| --- | --- |
| 背景 | 浅、深主题可各用一张图；可调透明度、模糊和遮罩。 |
| 立绘 | 调位置、大小、表情和文字避让；可手动换档，或按会话状态、Agent 工具、规则切换。没有立绘的皮肤不运行表情工具或摸头广播。 |
| 品牌与欢迎语 | 替换侧栏图标和字标、首页图标和欢迎语。PNG 保持原色；静态 SVG 图标可分浅色、深色调色，侧栏和首页同步。自定义徽章可分别开关。 |
| 通用外观 | UI 配色、文字与对比度、回复正文底板按组保存；编辑预览的深浅色彼此独立。 |

导入示例皮肤「鲸鱼女仆·随时待命」后，在 **设置 → 皮肤组** 顶部的「启用皮肤组」下方可单独切换 **开机动画**。开关默认开启，沿用已保存的选择，下次打开或刷新网页时生效。关闭时首页不加载动画脚本和线稿。目光跟随、尾鳍互动和待机动画仍可在「立绘互动」中分别设置。

开场动画约 5.7 秒，另加等待会话恢复的时间，点击或按键可跳过。光带沿发梢和耳翼收束，粒子随光尾散开。独立绘制线程沿手绘 SVG 曲线逐笔勾出轮廓、发丝和衣褶，光晕只跟随已画出的笔迹。如果会话还没恢复，绘制线程会先勾出闭眼浅笑。原生 SVG 接续同一组笔画并按当前表情逐笔补出五官。收笔时原画开始显色，随后高光和线稿淡出。线稿不读取立绘像素。不支持独立绘制时使用页面上的 SVG 和画布。

默认组和所有已绑定的预设都使用这套皮肤时，网页刚开始加载就播放开场。若不同预设可能使用其他皮肤或关闭皮肤，等当前预设确认后再播放。会话恢复较慢时，头饰、长发和衣褶会继续绘制，画完后保留微光和粒子，等收到会话表情和桌面位置再落位。更新本版后需重启 DSH 网页服务，让首页加载新的开场脚本。

开合左右侧栏时，立绘会跟随主会话区域移动，空间不足时临时缩小，保留已保存的位置和缩放。开启正文区立绘遮罩时，窄栏中会适当保留人物轮廓，避免人物完全消失。

鼠标掠过尾鳍时，两片鳍叶、分叉处和下面一小段尾柄一起左右轻摆。靠近围裙的鳍叶能摆出裙边，再从围裙后方收回。点击时摆幅加大，点尾鳍不计入摸头次数。开启待机动画时尾鳍会偶尔摆动。切换会话或表情不会重播开场。若已启用独立的 `dsh-boot-animation` 启动屏，则优先显示该启动屏。系统开启「减少动态效果」时四项动画均暂停。

开发时可用浏览器回归测试所需的 Chrome 和 `playwright-core` 运行 `node scripts/export-portrait.mjs mingyue.svg`。可追加表情文件名，例如 `cha_smile.png`。导出的 SVG 以原始 PNG 为纹理，用裁切路径拆分身体、尾鳍、脸、双眼和嘴，内含默认隐藏的描线层。导出前会按原始尺寸逐像素比对合成结果。此文件用于分层创作，皮肤 ZIP 继续使用原始素材。

## 有脾气的汐

选择「鲸鱼女仆·随时待命」，将表情切到常态，打开 **设置 → 皮肤组 → 立绘互动 → 有脾气的汐**。此项默认关闭，开启后才加载本地头模。原画以偏头姿势出现，随后缓缓回正。用鼠标在立绘可见的空白区域操作。

| 手势 | 反应 |
| --- | --- |
| 按住头发慢慢向下抚摸 | 闭眼微笑，向手指方向轻靠 |
| 快速左右揉头 | 发丝甩动，皱眉。短时间内再次靠近时会防备 |
| 戳一侧脸颊 | 局部轻微内收，同侧眯眼 |
| 拖动呆毛或左右拖动尾鳍 | 随手势弯曲，松手后回弹。尾鳍需开启「尾鳍互动」 |
| 连续戳弄后停下来 | 鼓腮、移开视线，暂时停止回应，随后偷看指针并恢复 |

触摸状态只保留在当前头模实例中。轻点头发沿用摸头计数，拖动不会重复计数。其他表情继续使用皮肤包原画。系统开启「减少动态效果」、隐藏角色或切到后台时暂停。加载失败或浏览器不支持 WebGL 2 时恢复原画。

在设置里点「偏头」，汐会从当前姿势侧过头、眨眼再回正。动作中也能试 A、I、U、E、O 五个口型。顺着头发抚摸时可以观察眉毛抬高、眼睛闭合和嘴角变化，连续戳脸则会压眉、鼓腮和嘟嘴。

两束肩前长发从鬓角延伸到发梢。转头时两侧发梢先后回摆，露出下方的肩带和荷叶边。连续戳左右脸颊时，两侧眼睑分别响应。开启互动时才会读取本地分层图集。

宿主可以按语音时间点发送本地事件，持续时间限制为 60–2500 毫秒。连续输入会从当前开口程度过渡到下一个元音，重复同一个元音可以延长发音，停止输入后收口。插件不录音、不做语音识别。

```js
window.dispatchEvent(new CustomEvent("dshsg:viseme", {
  detail: { vowel: "O", duration: 320 }
}));
```

开发者安装 Chrome 和 `playwright-core` 后，可用 `node scripts/check-xi.mjs <输出目录>` 检查肩颈覆盖、隐藏前发后的底图和两侧发梢，用 `node scripts/preview-xi.mjs <输出目录>` 生成离线互动页。两个脚本都需要仓库中的示例皮肤。只有要重新烘焙头模时才需要自备合法的 Web Core 和校准过的常规版 MingyueHead 模型。运行 `node scripts/bake-xi.mjs <模型目录> <core.min.js>` 后再次运行浏览器检查。分层和遮挡设计参考 [LangCore 的拆件说明](https://github.com/Misakago/langcore-live2d-studio/tree/main/scripts/nb3-batch-split)。

插件已经包含 `lib/xi/shoulders.webp`。要重新打包肩颈图集，在仓库根目录运行 `node scripts/pack-xi-layers.mjs <分层素材目录>`。目录中需要后发 `back.png`、颈肩服装 `body.png` 和透明卷发 `locks.png`。三张图共用 10∶7 画幅，对齐原画左上角 (600, 330) 到右下角 (1200, 750)。高分辨率素材单独交付。

## 安装

当前验证目标：**DeepSeek Harness 0.3.0-rc.3**。使用 DSH CLI 安装需要在 PATH 上提供 pnpm。不需要 npm 发布或额外构建权限，仓库包含可直接加载的 JavaScript。

~~~powershell
dsh plugin --profile web add "github:Rafistiev/dsh-skin-groups#v0.6.0"
dsh --profile web --dump-config
~~~

安装进你实际使用的 profile；上例用的是 `web`。校验输出包含 `dsh-skin-groups`，然后在对应界面打开「设置 → 皮肤组」。固定版本安装也可以将标签替换成该版本的完整 Git commit SHA。想从本地安装，可克隆或解压仓库并保留目录，用插件管理器的「安装组合包」，或执行：

~~~powershell
dsh plugin --profile web add "./dsh-skin-groups"
~~~

卸载用 `dsh plugin --profile web remove dsh-skin-groups`。安装插件不会自动导入示例，也不会更换默认皮肤。

### 可选示例：鲸鱼女仆·随时待命

1. 下载 [示例皮肤 ZIP](skin/whale-maid-ready-for-duty-current.zip)。它和图标不属于 MIT，先阅读 [素材署名与许可](ASSETS-LICENSE.md)。
2. 在「设置 → 皮肤组」导入 ZIP，不用解压。
3. 启用插件后，把示例绑定到一个测试预设，打开新会话，确认能看到背景和立绘。未生效时检查当前会话是否使用该预设。关闭皮肤组开关即可恢复原生外观。

## 制作一个皮肤包

### 1. 从最小包开始

在空目录创建 UTF-8 的 `manifest.json`。下面只用文案就能做出可导入的品牌包，无须图片：

~~~json
{
  "schemaVersion": 2,
  "id": "hello-harness",
  "name": "你好，Harness",
  "version": "0.1.0",
  "requires": ["brand.modular"],
  "brand": {
    "greetings": ["你好，今天想做什么？", "欢迎回来。"]
  }
}
~~~

新皮肤使用独立 ID；更新同一皮肤时保留 ID。`schemaVersion` 是格式版本，`version` 是皮肤自定版本。

### 2. 按需加入图片

| 需求 | 清单字段 | 准备素材 |
| --- | --- | --- |
| 背景 | 顶层的 `backgrounds` | 相对路径数组，如 `["backgrounds/day.png","backgrounds/night.png"]`。 |
| 立绘 | 顶层的 `characters` | 推荐透明 PNG；差分保持画布、锚点、构图一致。 |
| 品牌图标或字标 | `brand.mark` / `brand.wordmark` | 引用包内 PNG 或仅路径图形的静态 SVG；SVG 图标可设 `markColor` 与 `markDarkColor`。 |

每个路径采用 `/`，且对应文件必须存在。背景和立绘各自可以省略。ZIP 根目录直接放 `manifest.json` 和对应资源，不使用额外套层：

~~~text
hello-harness.zip
├── manifest.json
├── backgrounds/day.png
├── characters/idle.png
└── brand/mark.svg
~~~

例中三个图片路径都只是可选项：只打包清单实际引用且有权分发的文件。需要分层立绘、动画、配色保存或脚本规则时，参阅 [完整皮肤格式](SKIN-FORMAT.md) 和 [外部 Agent 制包指南](docs/外部Agent皮肤包编写指南.md)。

### 3. 可选：按时段或节日欢迎

把 `brand.calendar` 加入 `requires`，然后在 `brand` 下增加 `greetingSchedule`，例如与普通 `greetings` 同时使用：

~~~json
{
  "greetings": ["欢迎回来，{皮肤名}在这里。"],
  "greetingSchedule": {
    "periods": { "morning": ["{时段}好，今天从哪里开始？"] },
    "holidays": [
      { "date": "2027-10-05", "start": "09:30", "greetings": ["今天是纪念日。"] }
    ]
  }
}
~~~

每次打开新欢迎页，按 Host 本地时间依次尝试节日、时段、普通随机语。节日和时段的额度互不占用、全窗口共享；已打开的页面不会整点换字。日期格式、七个时段、默认 04:00、模板字段及跨窗口行为见 [品牌与欢迎语](docs/品牌与欢迎语.md)。欢迎语只显示在界面，不发给模型。

### 4. 校验和实测

~~~powershell
node scripts/validate-skin.mjs "<你的皮肤包.zip>"
~~~

校验通过后仍要在设置页导入，打开测试会话，检查所需模块、浅深主题以及禁用后能否恢复原生。同 ID 更新时，界面会提示替换；确认前保留旧包与设置备份。

## 交给 Agent 安装

可以复制下面的请求给支持本地 DSH 的 Agent：

> 请先读此 README，核对本机 DSH 版本，再把本仓库指定版本安装进我指定的 profile。用 dump-config 和「设置 → 皮肤组」验证，报告安装的版本与 profile。示例皮肤可下载；只有我明确选择示例，并指定试用预设或同意改默认组，才导入、绑定或替换现有皮肤。

安装机制见 [DSH 官方打包文档](https://github.com/deepseek-ai/deepseek-harness/blob/master/docs/user/develop/basic/publish.zh.md)。源码许可见 [LICENSE](LICENSE)；示例素材与图标另见 [素材署名与许可](ASSETS-LICENSE.md)。
