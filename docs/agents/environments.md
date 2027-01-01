# Environments

The repository is built, run and tested in three environments of equal standing: **local macOS**, **local Linux** and **cloud sessions**. Every rule, script and command holds in all three unless this file, or the section of a project's document that it points to, says otherwise. So write a new instruction without naming a system, and put what does differ here, in the part it belongs to.

Two questions tell them apart, and they are not the same one:

- **Which operating system is it?** `uname -s` prints `Darwin` or `Linux`. It decides programs, paths and the shell.
- **Where does the session run?** On one of the owner's machines (a **local session**), or in a clone of its own in the cloud (a **cloud session**, where `CLAUDE_CODE_REMOTE` is `true`). It decides what the session may reach, what outlives it and which tools start and watch other sessions.

A cloud session runs on Linux too, so it follows [Linux](#linux) and [Cloud sessions](#cloud-sessions), and nothing of [Local sessions](#local-sessions). Never take the one answer for the other: a screen, a GPU or Unreal Engine is a fact of the machine, so look for the thing itself where a task needs it.

**In code**, a difference between systems is data behind one module that asks which system it is (`process.platform`, once), and every caller reads the answer. A test names the system it is about, so it proves both wherever it runs. Ask for the capability instead of the system where one can be asked for (a program on the path, a display).

## Operating systems

| What                                     | macOS                                           | Linux                                                                                 |
| ---------------------------------------- | ----------------------------------------------- | ------------------------------------------------------------------------------------- |
| The shell of the Bash tool               | zsh                                             | bash                                                                                  |
| Command-line tools                       | BSD's                                           | GNU's, or their rewrite in Rust (`uutils`)                                            |
| Letters of a file's name                 | `agents.md` and `AGENTS.md` are one file        | two files                                                                             |
| A program's log                          | `/usr/bin/log`, since `log` is a builtin of zsh | `journalctl --user`                                                                   |
| Free space, load                         | `df -g /System/Volumes/Data`, `uptime`          | `df -h`, `uptime`                                                                     |
| Pictures of stories in `tests/pictures/` | Drawn and compared                              | Not compared, since text is drawn with other edges; every other check of a story runs |

Write a script for both: POSIX `sh`, the long form of a flag only where both know it, and a tool's form asked for by a flag. The CI runs on Linux, so what only macOS does is proven by a local session there.

### macOS

- **Xcode's license.** Until it is accepted, as after an update of Xcode, every `/usr/bin` developer tool fails, `git` included. Open a `ready-for-human` issue with the command (`sudo xcodebuild -license accept`), assigned to the owner, and end.
- **zsh** passes an unquoted `$FILES` as one argument, and reads an unquoted `?` as a glob.

### Linux

- **Electron's sandbox.** Ubuntu lets a program make the user namespace its sandbox needs only where an AppArmor profile allows it. Where Electron ends with `The SUID sandbox helper binary was found, but is not configured correctly`, the machine has none for it: that step takes root and is the owner's, as the README of the project with the Electron app says. Never start it with `--no-sandbox` instead.
- **A window needs a display**: `DISPLAY` or `WAYLAND_DISPLAY`. Tests that open one are skipped where neither is set, as in the CI and in a cloud session.
- **Chromium's libraries.** Where a browser does not start for a missing library, `npx playwright install-deps chromium` installs them, with root.

## Where a session runs

### Local sessions

A ticket's session works in a [worktree](worktree-agents.md) of its own, under the owner's login, with the tools of the desktop app (`mcp__ccd_…`). It shares the machine with every other local session.

- **A saturating step** takes every core by itself: a root `npm run check`, a native build, a native lint run. Side by side, each takes as many times longer as there are of them, and a native compiler or linter takes up to 1.8 GiB a core, so two may get one of them killed without a message.
- **How many at once.** At most three sessions and agents that build or test, whoever started them: add one while the one-minute load average of `uptime` is under twice the number of cores, and none above it. An agent that only reads does not count. Seven at once on 12 cores spent most of a night waiting for each other (#2521).
- **Side by side in one session.** Lint and type checks run beside tests under that same load, but no two saturating steps. What measures time (a benchmark, a test that holds a duration) runs while the machine is quiet: on a busy one it fails or misleads.
- **Disk.** Read what is free before a new worktree, and remove a finished one first ([Working in one](worktree-agents.md#working-in-one)). A project's build products come on top of its install (its `AGENTS.md` says how much).
- **What takes a password or root** is the owner's: it gets an issue ([What is refused](commands-and-permissions.md#what-is-refused)).

The owner's machines:

| Machine                                        | Cores           | Memory | Has beside the repository's own tools                                  |
| ---------------------------------------------- | --------------- | ------ | ---------------------------------------------------------------------- |
| Mac Studio, M2 Max, macOS                      | 12              | 32 GiB | Unreal Engine 5.9 from the Epic Games Launcher, Xcode, Homebrew's LLVM |
| PC, Ryzen with a Radeon RX 7900, Ubuntu, GNOME | 16 (32 threads) | 60 GiB | Unreal Engine 5.9, Epic's build for Linux                              |

### Cloud sessions

A cloud session has a clone of its own and needs no worktree. Nothing outlives it but what is pushed, so push before you end a turn.

- **What it has not**: Unreal Engine, a GPU, a display, and the programs of the owner's machines.
- **GitHub** answers through a proxy that refuses GraphQL ([Issue tracker](issue-tracker.md)).
- **The network** reaches the hosts its policy names; [Research sources](research-sources.md) says what to do for the others.

## Which one a ticket needs

A ticket runs in the cloud unless it needs what only a local machine has; its body then says what that is, and it carries the narrowest of these labels:

| Label           | The ticket needs                               | Example                                                  |
| --------------- | ---------------------------------------------- | -------------------------------------------------------- |
| None            | Nothing but the repository                     | A change to a package, the docs, the Launcher            |
| `runs-locally`  | One of the owner's machines, whichever is free | A change to the C++ of a project that builds with Unreal |
| `runs-on-mac`   | macOS                                          | A picture of a story, an app that is signed for the Mac  |
| `runs-on-linux` | The Linux machine                              | What only Vulkan or the Linux build of a program shows   |
