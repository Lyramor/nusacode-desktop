# Privacy

NusaCode Desktop runs on your computer. This page says what leaves it.

## No usage data by default

The app sends no product usage events or connection traces. Nothing is collected unless you point it at your own collector yourself (see [Product usage data and diagnostics](./telemetry.md)). Agent feedback reports are turned off in this build.

## Your prompts go to NusaGate

The NusaCode agent sends your prompts, the files and command output it reads for a task, and its replies through [NusaGate](https://nusagate.com), which runs the language models and bills your NusaGate balance in rupiah. NusaGate's own terms and privacy policy cover what it does with that traffic.

Your projects, threads and settings stay in the app's data folder on your computer (`~/.nusacode-desktop` by default). Your NusaGate sign-in is stored on this computer and only sent to NusaGate.

## Other connections

- **Updates**: the app checks this project's [GitHub releases](https://github.com/Lyramor/nusacode-desktop/releases) for new versions.
- **Links you open**: pull requests, docs and websites open in your browser or in the in-app browser, and those sites see the visit as usual.
- **Git hosts**: source control features talk to GitHub or your other git host with the sign-in you already have on this computer.

## Who makes this app

NusaCode Desktop is an unofficial fork of T3 Code. It is not affiliated with or endorsed by T3 Tools, Inc., and T3 does not receive data from this app. Questions about this page go to the [issue tracker](https://github.com/Lyramor/nusacode-desktop/issues).
