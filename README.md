# NGA玩家社区 · 清爽护眼桌面客户端（macOS / Windows）

一款还原经典「护眼青灰」极简风格、基于 **Electron + React + TypeScript** 从零构建的跨平台 NGA 玩家社区桌面客户端，兼顾 **macOS (Apple Silicon arm64 / Intel x64)** 与 **Windows (x64)**。

## 主要功能

- **经典清爽三段式界面**：
  - 首页：横向版块分类 Pivot 栏（我的收藏、推荐版块、网事杂谈、魔兽世界、特约专区、手机游戏、传统游戏、网络游戏、社区事务）+ 圆形版块图标网格。
  - 版块主题列表：隔行交替护眼青灰列表、版块/子版块标识、标题颜色与加粗解析、精华区/搜索/发帖时间排序/直达页码/子版块抽屉。
  - 帖子详情：主楼与评论楼层清晰分隔、发帖设备标识（Android / iOS / Desktop）、金银铜币与威望展示、赞踩互动、BBCode 富文本与内置表情（AC娘/A2/NG娘/企鹅/潘斯特/麻将脸）渲染、图片灯箱缩放、只看楼主、只看此人、贴条与热评展示。
- **内置官方登录 & 账号功能**：
  - 一键呼出官方登录窗口自动捕获 `ngaPassportUid` / `ngaPassportCid`（附带 Cookie 手动导入兜底）。
  - 每日一键签到、未读消息提醒角标与直达跳转、发新帖/回帖/引用/贴条/编辑/表情选择器、主题与版块收藏同步。
- **macOS 原生细节 & 多主题**：
  - `hiddenInset` 标题栏适配红绿灯区域、完整系统 Edit/Browse 菜单快捷键（`Cmd+C`、`Cmd+V`、`Cmd+[` 返回、`Cmd+R` 刷新）。
  - 支持「护眼青灰」「夜间深色」「经典米黄」三套主题与字号调节。

---

## 本地开发运行（Windows / macOS）

前置依赖：**Node.js >= 20**。

```bash
cd nga-desktop
npm install
npm run dev
```

如果国内网络下载 Electron 二进制较慢，可指定镜像环境变量后再安装：

```bash
# macOS / Linux
ELECTRON_MIRROR=https://npmmirror.com/mirrors/electron/ npm install

# Windows PowerShell
$env:ELECTRON_MIRROR='https://npmmirror.com/mirrors/electron/'; npm install
```

### 代码检查与单元测试

```bash
npm run typecheck
npm test
```

---

## macOS 端构建 `.dmg` 安装包

### 方式一：在 Mac 本机一键打包

项目配置了免签名打包参数（`hardenedRuntime: false`, `identity: null`），无需苹果开发者证书即可在 Mac 上直接输出通用或单架构安装包：

```bash
# 同时打包 Apple Silicon (arm64) 与 Intel (x64)
npm run dist:mac

# 或仅打包 Apple Silicon (M 系列芯片)
npm run dist:mac:arm64

# 或仅打包 Intel Mac
npm run dist:mac:x64
```

构建产物将生成在 `release/` 目录下（如 `NGA-Desktop-0.1.0-macOS-arm64.dmg`）。

> **提示**：由于未进行 Apple 公证签名，首次打开拖入「应用程序」的客户端时如提示“已损坏”或无法验证开发者，可在终端执行一次以下命令解除隔离属性后正常打开：
> ```bash
> xattr -cr "/Applications/NGA玩家社区.app"
> ```

### 方式二：通过 GitHub Actions 云端自动构建 macOS `.dmg`

如果手头只有 Windows 电脑，可将本目录推送至 GitHub 仓库：
1. 仓库已内置 `.github/workflows/build-release.yml`。
2. 推送到 `main` 分支，或在 GitHub 仓库 **Actions -> Build Release** 页面点击 **Run workflow** 手动触发，即可同时在 `macos-latest` 与 `windows-latest` Runner 上自动编译测试并产出 `.dmg` / `.zip` / `.exe` 下载包。
3. 推送 `v*` 标签（如 `git tag v0.1.0 && git push origin v0.1.0`）还会自动创建 GitHub Release 并附带全平台安装包。
