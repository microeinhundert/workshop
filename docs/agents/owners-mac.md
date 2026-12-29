# The owner's Mac

The planning sessions, and the tickets that need what only this machine has, run on the owner's Mac (a Mac Studio with an M2 Max) and share it.

- **Cores: 12.** A **saturating step** takes all of them by itself: a root `npm run check`, a native build, a native lint run. Side by side, each takes as many times longer as there are of them.
- **Memory: 32 GiB.** A native compiler or linter takes up to 1.8 GiB, so one saturating step can hold two thirds of it, and two get one of them killed without a message.
- **Disk: 460 GiB.** Read what is free with `df -g /System/Volumes/Data` before a new worktree, and remove a finished one first ([Worktree agents](worktree-agents.md#working-in-one)). A project's build products come on top of its install (its `AGENTS.md` says how much).
- **Xcode's license.** Until it is accepted, as after an update of Xcode, every `/usr/bin` developer tool fails, `git` included. Open a `ready-for-human` issue with the command (`sudo xcodebuild -license accept`), assigned to the owner ([The loop](loop.md#the-states-of-an-issue)), and end.
- **How many at once.** At most three sessions and agents that build or test, whoever started them: add one while the one-minute load average of `uptime` is under 24, and none above it. An agent that only reads does not count. Seven at once spent most of a night waiting for each other (#2521).
