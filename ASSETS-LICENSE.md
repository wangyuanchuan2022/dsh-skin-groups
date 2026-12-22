# 素材署名与许可

仓库的插件源代码与文档使用 [MIT](LICENSE)。下列素材另按 [CC BY-NC-SA 4.0 国际](https://creativecommons.org/licenses/by-nc-sa/4.0/) 声明提供。须保留署名、许可链接及修改说明，仅限非商用，发布改编版本须采用相同许可。

| 文件 | 素材与修改 |
| --- | --- |
| [鲸鱼女仆·随时待命皮肤 ZIP](skin/whale-maid-ready-for-duty-current.zip) | 含改编立绘、表情差分和背景；仓库保留指定 ZIP 原字节与包内授权声明，不改原图、声明及清单。 |
| [icon.png](icon.png) | 参照本皮肤鲸鱼女仆立绘重绘的插件图标剪影，并非原作原图。 |
| [开场线稿](lib/entrance.cjs) 中的 `entranceLines` 和 `uprightLines` | 依照示例皮肤立绘手工描绘的 SVG 路径。开场在原画上叠加描线、光带、粒子和眼部动作。 |
| [分层立绘](scripts/export-portrait.mjs) 及其预览 | 沿用示例皮肤原画纹理，以 SVG 裁切身体、尾鳍和表情部件，叠加鳍尖摆动、眼神跟随及开场描线。 |
| [汐的肩颈分层图集](lib/xi/shoulders.webp) | 参照上述鲸鱼女仆立绘，借助图像生成补绘后发、颈肩和衣领，按原画坐标分层。 |
| [汐的五官图集](lib/xi/lips.webp) | 用 [图集脚本](scripts/pack-xi-lips.mjs) 从原皮肤 15 张差分提取唇部笔触，并从常态、闭眼笑和星星眼提取鼻尖、睫毛、眼褶及虹膜，分别绑定到动态头模。 |
| [汐的眉形与五官动作](lib/xi/render.js) | 参照上述鲸鱼女仆皮肤的 15 张表情差分描绘眉形，为分层眼部和嘴型校准正面比例与动作。 |
| [汐的头模图集](lib/xi/atlas.webp)、[动作网格](lib/xi/poses.gz) 和 [前发动画](lib/xi/render.js) 中的造型 | 沿用上述鲸鱼女仆的原型和配色，借助图像生成重绘头部，将刘海、鬓发和两侧长发整片重绘并重新绑定，加入偏头搭肩、回正垂落与回摆动作。使用 [EasyVtuberLive2D](https://github.com/yuyuyzl/EasyVtuberLive2D/tree/15f60358a878a5ebeaee89d645e5e307fd337067) 和 [THA4](https://github.com/pkhungurn/talking-head-anime-4-demo) 辅助制作，THA4 权重采用 CC BY-NC 4.0。插件不含这些权重或 Cubism Core。 |

- 形象二创：[ZipZipPipe](https://space.bilibili.com/4168597)。
- 原型：[上善无形](https://space.bilibili.com/4456176) 的原创角色「溟月」。
- 原帖：[小黑盒](https://www.xiaoheihe.cn/app/bbs/link/195389905)；[哔哩哔哩](https://www.bilibili.com/opus/1264842021581881350#reply53677714)。

示例和图标为非官方同人素材；不代表任何列名作者或 DeepSeek 为本插件背书。请勿将代码的 MIT 许可理解成对素材的商业使用授权。
