# YouTube Like-Dislike Shortcut

Like, dislike and un-rate from the keyboard, on both **YouTube** and **YouTube Music**

<img src="assets/popup.png" width="824" height="615" alt="The extension's popup. Shortcuts: Shift + Equal or NumpadAdd to like, Shift + Minus or NumpadSubtract to dislike, Shift + 0 to un-rate, each with a reset button. Auto-like videos: after watching a chosen percentage (60% here), in subscribed channels, and separate switches for YouTube, YouTube Shorts and YouTube Music. Auto, light and dark themes">

**This extension does not reveal the videos' dislike counters**

## Install

[![Chrome Web Store users](https://img.shields.io/badge/dynamic/regex?url=https%3A%2F%2Fchromewebstore.google.com%2Fdetail%2Ffdkpkpelkkdkjhpacficichkfifijipc&search=%28%5B0-9%5D%5B0-9%2C%5D%2A%29%20users&replace=%241&labelColor=f1f3f4&color=white&label=Chrome%20Web%20Store%20users&style=flat-square&logo=googlechrome&logoColor=4285F4)](https://chromewebstore.google.com/detail/fdkpkpelkkdkjhpacficichkfifijipc) Chrome 120+\
[![Firefox Add-ons users](https://img.shields.io/amo/users/youtube-like-dislike-shortcut?labelColor=f1f3f4&color=white&label=Firefox%20Add-ons%20users%E2%A0%80%E3%85%A4&style=flat-square&logo=firefoxbrowser)](https://addons.mozilla.org/addon/youtube-like-dislike-shortcut) Firefox 142+\
[![Opera Add-ons users](https://img.shields.io/badge/dynamic/regex?url=https%3A%2F%2Faddons.opera.com%2Fen%2Fextensions%2Fdetails%2Fyoutube-like-dislike-shortcut%2F&search=Downloads%3C%2Fdt%3E%3Cdd%3E%28%5B0-9%2C%5D%2B%29%3C%2Fdd%3E&replace=%241&labelColor=f1f3f4&color=white&label=Opera%20Add-ons%20users%E2%A0%80%E2%A0%80%E2%A0%80&style=flat-square&logo=opera&logoColor=FF1B2D)](https://addons.opera.com/en/extensions/details/youtube-like-dislike-shortcut) Opera 106+

## Good to know

- Pressing a like or dislike shortcut while that button is already active does nothing
- Auto-like by subscription also covers artists in your YouTube Music library
- The watched percentage is shown next to the like button while auto-like is active
- YouTube Music has global shortcuts too, to like, dislike or un-rate the playing song from any tab
  or window. Set them in `chrome://extensions/shortcuts` (there are no defaults). They work when there
  is a single YouTube Music tab and it isn't focused; in the focused tab, use the popup's shortcuts

## Development

### Setup

Install [Node.js](https://nodejs.org), [Bun](https://bun.com) 1.4.5 and, for the dev server,
[Rust](https://rustup.rs), then run `bun install`

### Dev server

| Browser          | Command               |
| ---------------- | --------------------- |
| Chrome (default) | `bun run dev`         |
| Edge             | `bun run dev:edge`    |
| Opera            | `bun run dev:opera`   |
| Firefox          | `bun run dev:firefox` |
| Edge, in Hebrew  | `bun run dev:rtl`     |

The dev server is [ext-dev-server](https://github.com/avi12/ext-dev-server), pinned in `package.json`
and configured in `devserver.toml`. It builds the extension into `build/<browser>-mv3-development`,
launches the browser with it in a muted copy of your own browser profile (under `user-profiles/`), and
on every save hot swaps the rebuild in: content scripts, styles and the background change in place, the
popup swaps its Svelte components keeping their state, and YouTube tabs never reload. Chromium serves
remote debugging on port 9225 (Firefox: Marionette on 2829); each session logs to
`.dev-logs/<browser>.log`

### Build

| Browser | Command                 |
| ------- | ----------------------- |
| Chrome  | `bun run build`         |
| Opera   | `bun run build:opera`   |
| Firefox | `bun run build:firefox` |

### Package

Packaging builds first, so there is no separate build step to run

| Browser | Command                   |
| ------- | ------------------------- |
| Chrome  | `bun run package`         |
| Opera   | `bun run package:opera`   |
| Firefox | `bun run package:firefox` |
| All     | `bun run package:all`     |

`bun run crx` packages Chrome and signs it into a `.crx` for GitHub releases. The signing key is created
in the gitignored `keys/` folder on the first run - keep it, since it fixes the extension ID

### Claude Code

The repo includes `.mcp.json` with two MCP servers for browser automation:

- [chrome-devtools-mcp](https://npm.im/chrome-devtools-mcp) - connects to any Chromium-based browser via remote debugging on port 9225
- [firefox-devtools-mcp](https://npm.im/firefox-devtools-mcp) - connects to Firefox via Marionette on port 2829

## Contribution

Feel free to contribute! Keep in mind that the license I chose
is [GPL v3](https://github.com/avi12/youtube-like-dislike-shortcut/blob/main/LICENSE)  
If you want to fork, make sure to credit [Avi](https://avi12.com) and link to this repository

Made by [Avi](https://avi12.com)
