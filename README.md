# Antigravity Quota Glance · 额度一览

[中文](./README.md) | [English](./README.en.md)

一个轻量、克制、**零改盘**的 **Google Antigravity 桌面端**内联额度插件。  
无需修改 `app.asar`，不破坏官方签名与汉化补丁，将 `5h` 与 `7d` 剩余额度直接融入底部输入框工具栏、紧贴在模型选择器身旁。

![Quota Glance Demo](assets/demo.gif)

---

## 核心特性

- **原生级视觉融入**：挂载时动态读取原生模型选择按钮的字体、字号、胶囊高度与图标尺寸，统一字号并严格居中对齐；采用中性炭灰配色，满额柔和灰白、低余量柔和琥珀/柔红提醒。
- **字形内部倒计时填充**：不新增独立倒计时文本（避免左右不对称），也不套背景色块——直接通过 `background-clip: text` 在 `5h` 与 `7d` 百分比数字本身呈现水平渐变填充，随重置临近从右向左逐渐退回灰白；悬停可查看精确重置时间。

  ![字形内部倒计时填充演示](assets/countdown-demo.gif)

- **窄屏智能单组直出**：通过 `ResizeObserver` 实时响应窗口与分栏缩放；空间不足时自动识别当前选中的模型（Gemini / Claude），仅直出该模型的完整数字与字形倒计时，不挤压右侧原生控件。
- **三段式刷新动效**：手动点击刷新按钮提供按压缩压、至少一圈流畅旋转与原生绿 `✓` 完成确认。
- **零依赖 · 免改盘 · 纯本地**：无需全局安装 Node.js（自动降级使用 Antigravity 内置 Node），零外部网络请求，零第三方 npm 依赖，卸载只需删除插件目录。

---

## 颜色与剩余额度对照

| 剩余额度区间 | 状态 | 暗色模式填充色 | 亮色模式填充色 | 显示表现 |
| :--- | :--- | :--- | :--- | :--- |
| **`100%`（满额）** | 满额空闲 | `#D4D6DB`（原生灰白） | `#1F2328`（原生深灰） | 纯色无倒计时填充 |
| **`> 50%`** | 充裕 | `#6BC462`（原生低饱和绿） | `#3D8B37` | 绿色按剩余重置时间比例填充字形 |
| **`20% – 50%`** | 预警 | `#E0A73E`（柔和琥珀） | `#C08018` | 琥珀色按剩余重置时间比例填充字形 |
| **`< 20%`** | 告急 | `#E26B67`（柔和珊瑚红） | `#CF4541` | 柔红色按剩余重置时间比例填充字形 |

> 随着重置时间临近（`5h` 按 5 小时窗口、`7d` 按 7 天窗口），字形上的有色部分从右向左逐步退回原生灰白；鼠标悬停可随时查看精确剩余时长。

---

## 环境要求

- **平台**：Windows 版 Antigravity Desktop（macOS / Linux 可参考 `server.cjs` 自行替换启动命令为 `node server.cjs`）。
- **开启本地调试端口**：免改盘热注入依赖 Antigravity 的 `DevToolsActivePort`，请确保启动 Antigravity 快捷方式带有参数：
  ```text
  --remote-debugging-port=0
  ```
  > 注：Antigravity 会在 `%APPDATA%\Antigravity\DevToolsActivePort` 写入随机本机端口，本插件仅连接 `127.0.0.1` 本机页面进行轻量注入。

---

## 快速安装

### 方式一：一键安装脚本（Windows PowerShell）

在仓库根目录运行：

```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\install-windows.ps1
```

### 方式二：手动安装

1. 将本仓库中的 `plugin/quota-glance` 文件夹完整复制到：
   ```text
   %USERPROFILE%\.gemini\config\plugins\quota-glance
   ```
2. 重启 Antigravity 桌面端（或刷新插件列表），确保在插件设置中启用 **Quota Glance**。
3. 约 3–4 秒内，底部模型选择器右侧即会自动出现额度胶囊。

---

## 卸载方式

直接删除以下目录并重启 Antigravity 即可，零残留、不触碰主程序任何文件：

```text
%USERPROFILE%\.gemini\config\plugins\quota-glance
```

---

## 工作原理

1. **原生静默 Sidecar**（`sidecar.json` 中 `"has_web_ui": false`）：由 Antigravity 自动拉起 `run-sidecar.cmd` → `server.cjs`，若系统未安装 `node`，自动通过 `ELECTRON_RUN_AS_NODE=1` 复用 `Antigravity.exe` 内置 Node 运行时。
2. **本机 RPC 取数**：使用 `node:http` 直连 Sidecar 继承的 `ANTIGRAVITY_LS_ADDRESS`（避开系统代理劫持），调用 `RetrieveUserQuotaSummary` 获取 `5h` / `7d` 额度与 `resetTime`（兜底 `GetUserStatus`）。
3. **免改盘热注入**：读取本机 `DevToolsActivePort`，通过 CDP `Runtime.evaluate` 将 `inject-ui.js` 注入渲染页，内置 `VERSION` 校验与 `__QG_CLEANUP__` 卸载钩子，修改 `inject-ui.js` 后约 4 秒自动热更新，无需重启客户端。

---

## 隐私与安全

- 仅与本机 `127.0.0.1` 通信，不发送任何遥测或外部请求。
- 不读取、不持久化任何账号凭证，仅使用当前会话进程由 Antigravity 注入的内存级 CSRF 令牌。
- 全部源码仅由 `server.cjs` 与 `inject-ui.js` 两个纯文本 JS 文件组成，零编译产物，随时可审计。

---

## License

[MIT](./LICENSE)
