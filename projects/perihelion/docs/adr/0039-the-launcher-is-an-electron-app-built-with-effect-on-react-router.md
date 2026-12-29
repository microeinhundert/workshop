# The Launcher is an Electron app, built with Effect on React Router

- Status: accepted, revised on 2026-12-27 (#3098: the Launcher updates itself, with an updater of its own)
- Date: 2026-12-25
- Issue: #2663

## Context

The Director was planned as a page in the browser. The owner now wants a program people download: it fetches the Unreal app, takes a Track, has its Score programmed, offers an editor to change it by hand, and drives the Stage. It runs on Apple silicon first and on Linux later. An early thought was Tauri.

## Decision

- **One desktop app, the Launcher.** It replaces the browser's Director, and there is no second client and no Spotify login. It owns the Tracks, the Grids, the Scores and every setting; the Stage keeps none of them.
- **Electron.** Every platform gets the same Chromium, and the main process is Node.
- **Effect on React Router.** The interface is React on React Router; everything behind it is Effect. A slim framework of our own joins the two, so that a route's loader, action and middleware are Effects with typed failures, run on one runtime with the app's layers. It is a package of its own that knows nothing of the Launcher.
- **The main process talks to the Stage.** The page never calls Remote Control itself.
- **The Unreal app is downloaded, not shipped inside.** The Launcher checks a download against the Stage's signed Version list and against the API version it speaks, and keeps the last Working Version.
- **An updater of our own.** The Launcher replaces itself with a newer Version from a signed Version list of its own, and goes back to the one before where the new one does not start.

## Considered options

- **Tauri.** Rejected: it draws with each system's own web view, WebKitGTK on Linux, so the editor's timeline would have to be right in two engines, and its native side is Rust, which the repository has none of. Its small download saves little beside the Unreal app's.
- **Effect UI (`@effect/ui`)**, which the repository's playbook and lint rules describe. Not chosen: the owner wants React Router, whose routes, loaders and actions the framework builds on. The playbook stays for programs that use Effect UI and does not apply to the Launcher.
- **The browser, as planned.** Rejected: a page can neither install nor start the Unreal app.
- **Electron's own updater.** Rejected. It installs only a build that meets the running app's designated requirement. That of an ad hoc signature is the hash of the one build, so no later build meets it. A requirement that names only the identifier would pass, but anybody can meet it, and that updater does not go back from a build that does not start ([how the Launcher can replace itself](../research/launcher-self-update.md#1-why-electrons-updater-is-out)).

## Consequences

- ADR 0037 holds on the Mac: Remote Control listens on the loopback address only. A request from the main process carries no `Origin`, so no page needs to be allowed any more, and `AllowedOrigin` is closed when the Launcher first drives the Stage.
- For now the builds are signed ad hoc, without an Apple Developer account. Whoever else receives the Launcher has to allow it once in the system's settings, and no Update asks for that again.
- Without Apple's signature the keys built into the Launcher alone vouch for a newer Version. To macOS each Version is a new program, so it asks again for what a person allowed the one before, such as the keychain.
- Nothing specific to the Mac goes into the Score's format, the protocol or the Launcher's core. Linux builds of the Unreal app need a Linux machine, since the engine does not build for Linux on a Mac.
