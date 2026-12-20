<p align="center">
  <img src="./assets/prod/t3-black-web-icon-192x192.png" width="80" height="80" alt="NusaCode logo" />
</p>

<h1 align="center">NusaCode Desktop</h1>

<p align="center">A desktop app for the NusaCode coding agent, billed through NusaGate.</p>

<p align="center">
  <a href="https://github.com/Lyramor/nusacode-desktop/releases"><strong>Download</strong></a> ·
  <a href="https://github.com/Lyramor/nusacode-desktop/issues">Issues</a> ·
  <a href="https://nusagate.com">NusaGate</a>
</p>

NusaCode Desktop puts the NusaCode coding agent in a desktop window for macOS, Windows, and Linux. Start a thread in a project, watch the agent work, review the diff, and see what every prompt costs in rupiah.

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
curl -fsSL https://raw.githubusercontent.com/Lyramor/nusacode-desktop/main/install.sh | NUSACODE_VERSION=0.1.19 sh
```

```powershell
$env:NUSACODE_VERSION = "0.1.19"; irm https://raw.githubusercontent.com/Lyramor/nusacode-desktop/main/install.ps1 | iex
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
