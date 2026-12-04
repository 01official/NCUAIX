# 手作 3D 圣诞树 · Interactive 3D Christmas Tree

> **在线试玩地址**：https://01official.github.io/NCUAIX/  
> **完整探索过程与开发记录**：查看 [PROCESS.md](PROCESS.md)

![手作 3D 圣诞树效果](docs/images/stage3-tree.png)

---

## 这是什么作品？

这是我在零网页开发和 3D 基础的情况下，借助 AI Agent 从 0 搭建出来的 **可交互 3D 圣诞树网页**（NCUAIX 团队选拔开放探索题作品）。

相比静态图片或传统贺卡，我希望打开网页就能亲手装扮一棵立体的圣诞树：你可以 360° 旋转打量、把 6 种纯代码捏出来的 3D 挂件贴到树身任意位置，还能切换螺旋灯串模式、开启漫天飘雪，最后一键拍一张高清合影。

---

## 1 分钟快速试玩指南

打开上面的 **在线试玩地址**（电脑、手机浏览器均可直接打开）：

1. **看树 & 调角度**：鼠标左键（或单指）拖拽 **360° 旋转**，滚轮（或双指）**放大缩小**；右上角默认开启了柔和的「自动旋转」，可随时开关。
2. **贴 3D 挂件**：在底部工具栏挑选挂件（红宝石彩球、鎏金彩球、发光小星星、圣诞礼盒、拐杖糖、金色铃铛），鼠标移到树叶上出现金色圆环准星后点击即可贴上。
   - 支持**防拖拽误触**（拖着转视角松手不会乱贴）和**表面法线外移贴合**（挂件不穿模、不悬空）。
   - 支持 **撤销（或 `Ctrl + Z`）**、**清空**、**重置视角**，装饰进度会自动保存在本地浏览器中，刷新页面也不会丢失。
3. **切换氛围 & 拍照**：右上角控制栏可切换 **4 种灯串模式**（暖金星光 / 缤纷彩灯 / 流光跑马 / 关灯）、开关 **漫天飘雪**、点击 **📸 拍照** 直接下载 PNG 图片，或点 **纯净模式**（快捷键 `H`）隐藏所有按钮纯享画面。

---

## 项目模块结构

为了避免把样式、数据和逻辑全堆在单个 `index.html` 里，项目按职责拆成了清晰的模块：

```text
NCUAIX/
├── index.html                   # 页面骨架与悬浮 UI 结构
├── vite.config.js               # Vite 构建配置（已适配 GitHub Pages 相对路径）
├── .github/workflows/deploy.yml # GitHub Actions 自动构建并部署至 GitHub Pages
├── src/
│   ├── main.js                  # 总入口：串联场景、交互、动画循环与 UI 事件
│   ├── scene.js                 # 相机、OrbitControls、星空背景、UnrealBloomPass 泛光与截图
│   ├── tree.js                  # 雪地底座、树干、6 层松枝树冠、发光顶星与树底礼盒
│   ├── lights.js                # 螺旋缠绕灯串与 4 种灯光动画模式
│   ├── snow.js                  # 1,400 片飘雪粒子系统
│   ├── ornaments.js             # 【单一数据源】6 种纯代码 3D 挂件配置与模型生成
│   ├── interaction.js           # Raycaster 射线检测、防误触、法线贴合与 localStorage 存档
│   └── style.css                # 磨砂玻璃悬浮控制栏与响应式样式
├── README.md                    # 项目说明（本文件）
└── PROCESS.md                   # AI 探索过程、踩坑记录与对比截图
```

> **提示**：如果想新增一种挂件，只需在 [src/ornaments.js](src/ornaments.js) 的 `ORNAMENT_CATALOG` 中追加一项配置，底部选挂件按钮和 3D 模型生成会自动同步更新。

---

## 本地运行方式

1. 确保已安装 Node.js（建议 v20.19+ 或 v22+）。
2. 在项目根目录安装依赖并启动开发服务器：
   ```bash
   npm install
   npm run dev
   ```
   > Windows PowerShell 若提示策略拦截 `npm.ps1`，改用 `npm.cmd install` 和 `npm.cmd run dev` 即可。
3. 浏览器打开终端提示的 `http://localhost:5173/`。
