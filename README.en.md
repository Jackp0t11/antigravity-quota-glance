# Antigravity Quota Glance

[中文](./README.md) | [English](./README.en.md)

A lightweight, minimalist, **non-invasive** inline quota pill for **Google Antigravity Desktop**.  
Displays your `5h` and `7d` remaining quotas right next to the bottom model selector — **without patching `app.asar`** or breaking app signatures/localizations.

![Quota Glance Demo](assets/demo.gif)

---

## Highlights

- **Native Look & Typography Sync**: Dynamically reads the font family, font size, pill height, and icon size from the native model selector button for a 1:1 visual match. Uses Antigravity's restrained neutral charcoal palette, with soft amber/coral tints only when quota runs low.
- **Glyph-Level Countdown Fill**: Keeps left and right groups symmetrical with zero extra countdown clutter — uses CSS `background-clip: text` to render a horizontal countdown fill directly inside the `5h` and `7d` percentage digits, smoothly receding from right to left as reset approaches. Hover for exact reset times.

  ![Glyph Countdown Fill Demo](assets/countdown-demo.gif)

- **Smart Narrow Mode (Active Model Only)**: Observes toolbar resizes via `ResizeObserver`; when space gets tight, it automatically detects the currently selected model (Gemini / Claude) and displays only that model's full numbers and countdown fill without crowding native controls.
- **Tactile Refresh Feedback**: Click-to-refresh features press scaling, a guaranteed smooth 360° spin, and a brief native-green `✓` confirmation.
- **Zero Dependencies & Non-Invasive**: No global Node.js required on Windows (falls back to Antigravity's built-in Node via `ELECTRON_RUN_AS_NODE=1`), zero external network requests, zero npm packages.

---

## Quota Status Color Legend

| Remaining Quota | Status | Dark Theme Fill | Light Theme Fill | Visual Behavior |
| :--- | :--- | :--- | :--- | :--- |
| **`100%` (Full)** | Full | `#D4D6DB` (Neutral) | `#1F2328` (Neutral) | Plain text, no countdown fill |
| **`> 50%`** | Healthy | `#6BC462` (Sage Green) | `#3D8B37` | Green fill proportional to time until reset |
| **`20% – 50%`** | Warning | `#E0A73E` (Warm Amber) | `#C08018` | Amber fill proportional to time until reset |
| **`< 20%`** | Critical | `#E26B67` (Coral Red) | `#CF4541` | Coral-red fill proportional to time until reset |

> As reset approaches (`5h` over 5 hours, `7d` over 7 days), the colored portion of each percentage smoothly recedes from right to left back to neutral text. Hover over any group for exact reset countdowns.

---

## Requirements

- **Platform**: Antigravity Desktop on Windows (macOS / Linux users can point `sidecar.json` directly to `node server.cjs`).
- **Local DevTools Port**: Non-invasive hot injection uses Antigravity's `DevToolsActivePort`. Make sure your Antigravity shortcut includes:
  ```text
  --remote-debugging-port=0
  ```

---

## Installation

### Option 1: One-Line PowerShell Installer (Windows)

Run from the repository root:

```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\install-windows.ps1
```

### Option 2: Manual Install

1. Copy `plugin/quota-glance` into:
   ```text
   %USERPROFILE%\.gemini\config\plugins\quota-glance
   ```
2. Restart Antigravity Desktop and ensure **Quota Glance** is enabled in Plugins.
3. The inline pill appears next to the model selector within ~4 seconds.

---

## Uninstall

Delete `%USERPROFILE%\.gemini\config\plugins\quota-glance` and restart Antigravity. No core app files are ever modified.

---

## How It Works

1. **Silent Native Sidecar** (`"has_web_ui": false`): Antigravity starts `run-sidecar.cmd` → `server.cjs`, falling back to `Antigravity.exe` with `ELECTRON_RUN_AS_NODE=1` when `node` isn't on `PATH`.
2. **Local LS RPC**: Uses `node:http` directly against `127.0.0.1` (`ANTIGRAVITY_LS_ADDRESS` + `ANTIGRAVITY_CSRF_TOKEN`) to query `RetrieveUserQuotaSummary` (`5h` & `weekly` buckets + `resetTime`), with `GetUserStatus` fallback.
3. **Hot CDP Injection**: Reads `DevToolsActivePort` and injects `inject-ui.js` via `Runtime.evaluate`, with `VERSION` checks and a `__QG_CLEANUP__` hook for clean live reloads.

---

## Privacy & Security

- 100% local (`127.0.0.1` only), zero telemetry, zero outbound requests.
- Plain, auditable source (`server.cjs` + `inject-ui.js`), zero compiled binaries or third-party packages.

---

## License

[MIT](./LICENSE)
