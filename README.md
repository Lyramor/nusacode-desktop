<h1 align="center">NusaCode Desktop</h1>

<p align="center">A coding agent for your desktop that shows what every prompt costs, in rupiah.</p>

<p align="center">
  <a href="https://github.com/Lyramor/nusacode-desktop/releases/latest"><img src="https://img.shields.io/github/v/release/Lyramor/nusacode-desktop?label=release&color=0a5a3d" alt="Latest release" /></a>
  <img src="https://img.shields.io/badge/macOS%20%7C%20Windows%20%7C%20Linux-0a5a3d" alt="Runs on macOS, Windows and Linux" />
  <a href="./LICENSE"><img src="https://img.shields.io/badge/license-MIT-0a5a3d" alt="MIT license" /></a>
</p>

<p align="center">
  <a href="https://github.com/Lyramor/nusacode-desktop/releases/latest"><strong>Download</strong></a> ·
  <a href="#install">Install from the terminal</a> ·
  <a href="https://github.com/Lyramor/nusacode-desktop/issues">Issues</a> ·
  <a href="https://nusagate.com">NusaGate</a>
</p>

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="./.github/readme/splash-dark.webp" />
    <img src="./.github/readme/splash-light.webp" alt="NusaCode opening: the 3D mark lights up on a planet under an aurora, then the app opens" width="820" />
  </picture>
</p>

NusaCode Desktop puts the NusaCode coding agent in a desktop window for macOS, Windows, and Linux. Start a thread in a project, watch the agent work, review every change, and see the price of each reply. One NusaGate balance pays for every model NusaCode uses.

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="./.github/readme/hero-dark.webp" />
    <img src="./.github/readme/hero-light.webp" alt="A thread that fixed a receipt bug, with the changed lines beside it" width="100%" />
  </picture>
</p>

<table>
  <tr>
    <td width="50%" valign="top">
      <picture>
        <source media="(prefers-color-scheme: dark)" srcset="./.github/readme/chat-dark.webp" />
        <img src="./.github/readme/chat-light.webp" alt="A reply with its price, Rp 154, and how long it took" width="100%" />
      </picture>
      <h3>A price on every reply</h3>
      <p>Each reply ends with what it cost and how long it took.</p>
    </td>
    <td width="50%" valign="top">
      <picture>
        <source media="(prefers-color-scheme: dark)" srcset="./.github/readme/spending-dark.webp" />
        <img src="./.github/readme/spending-light.webp" alt="Balance and spending per day and per model" width="100%" />
      </picture>
      <h3>See where the rupiah goes</h3>
      <p>Your balance, and spending by day and by model, under <strong>Settings → Account &amp; balance</strong>.</p>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <picture>
        <source media="(prefers-color-scheme: dark)" srcset="./.github/readme/models-dark.webp" />
        <img src="./.github/readme/models-light.webp" alt="The model picker with DeepSeek, Gemini and GLM models" width="100%" />
      </picture>
      <h3>Many models, one account</h3>
      <p>DeepSeek, Kimi, GLM, GPT, Gemini, Qwen and more. Switch in the middle of a thread.</p>
    </td>
    <td width="50%" valign="top">
      <picture>
        <source media="(prefers-color-scheme: dark)" srcset="./.github/readme/plan-dark.webp" />
        <img src="./.github/readme/plan-light.webp" alt="A proposed plan with four steps" width="100%" />
      </picture>
      <h3>Plan before you build</h3>
      <p><strong>Plan</strong> writes the steps first. <strong>Ask</strong> answers questions. <strong>Normal</strong> does the work.</p>
    </td>
  </tr>
</table>

<p align="center"><sub>Pictures show a demo project with sample replies and spending.</sub></p>

You can also turn on other coding agents in **Settings → Providers**. They keep using their own accounts and billing.

> **Unofficial fork.** NusaCode Desktop is an unofficial fork of [T3 Code](https://github.com/pingdotgg/t3code). It is not affiliated with, endorsed by, or maintained by T3 Tools, Inc. The T3 Code name, logos, and icons belong to T3 Tools, Inc. and are not used here.

## Install

### From the terminal

**macOS and Linux**

```bash
curl -fsSL https://raw.githubusercontent.com/Lyramor/nusacode-desktop/main/install.sh | sh
```

**Windows** (PowerShell)

```powershell
irm https://raw.githubusercontent.com/Lyramor/nusacode-desktop/main/install.ps1 | iex
```

The script downloads the latest release for your system, checks it against the release's `SHA256SUMS`, and installs it:

- **macOS:** copies `NusaCode.app` into `/Applications`. Quit NusaCode first if it is running.
- **Linux:** puts the AppImage in `~/.local/share/nusacode-desktop`, adds it to your app menu, and links it as `nusacode-desktop` in `~/.local/bin`.
- **Windows:** runs the installer silently for your user account and adds NusaCode to the Start menu.

Run the same command again to update. Nothing needs `sudo` or an administrator. To install a specific version instead of the latest:

```bash
curl -fsSL https://raw.githubusercontent.com/Lyramor/nusacode-desktop/main/install.sh | NUSACODE_VERSION=0.1.20 sh
```

```powershell
$env:NUSACODE_VERSION = "0.1.20"; irm https://raw.githubusercontent.com/Lyramor/nusacode-desktop/main/install.ps1 | iex
```

A build installed this way opens straight away. The unsigned-app warnings below only apply to files downloaded in a browser.

### Download the installer

Or download the file for your system from [Releases](https://github.com/Lyramor/nusacode-desktop/releases):

| System  | File                                          |
| ------- | --------------------------------------------- |
| macOS   | `.dmg` (Apple Silicon `arm64` or Intel `x64`) |
| Windows | `.exe` installer                              |
| Linux   | `.AppImage` or `.deb`                         |

NusaCode Desktop installs next to T3 Code without touching it. It keeps its data in `~/.nusacode-desktop` and does not add a `t3` command to your terminal.

### The builds are not signed yet

macOS and Windows warn the first time you open an unsigned app you downloaded in a browser.

- **macOS:** open the app once, then go to System Settings > Privacy & Security and click **Open Anyway**. Or run this after copying the app to Applications:

  ```bash
  xattr -dr com.apple.quarantine /Applications/NusaCode.app
  ```

- **Windows:** when SmartScreen shows "Windows protected your PC", click **More info**, then **Run anyway**.

## Sign in

On first launch, sign in to NusaGate in the browser or paste a NusaGate API key. Usage is billed to your NusaGate balance.

## Build from source

The build follows upstream's [development runbook](./docs/operations/00_development.md#first-checkout). Most of the docs in [`docs/`](./docs/README.md) still describe T3 Code and apply to the shared code.

## License

The source code is licensed under the [MIT License](./LICENSE), the same as upstream. Credit for the original work goes to T3 Tools, Inc. and the [T3 Code contributors](https://github.com/pingdotgg/t3code/graphs/contributors).

## Trademarks

The MIT license covers only the source code. It grants no rights to T3 Tools, Inc.'s trademarks, including the **T3 Code** name, wordmark, logos, and application icons, which this fork replaces with its own. See [TRADEMARK.md](./TRADEMARK.md) for upstream's policy.
