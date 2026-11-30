# harness-kit keeps session state in the git dir

- Status: accepted
- Date: 2026-11-30
- Issue: #644 (part of #643)

## Context

Hooks keep per-session state between calls: the Touches a session made, the fingerprint each stop check last blocked on, a toolchain skew record, a keep-awake PID. The reference harness keeps them in `$TMPDIR`, named by session id.

## Decision

State lives in `.git/harness-kit/<session>/` of the working copy, which is each worktree's own git dir. Without a git dir it falls back to `$TMPDIR/harness-kit/<hash of the root>/<session>/`. The reference rules hold in both: session ids sanitised to `[A-Za-z0-9_-]` and 64 characters (`shared` when empty), atomic writes through a temporary file, and a symlink or a file owned by another user refused.

## Considered options

- **`$TMPDIR` only, as the reference does.** Rejected: a tmp cleanup mid-session forgets what a stop check already blocked on, and two clones of one repository share nothing that tells them apart but a hash.

## Consequences

- State never shows in `git status` and leaves with the clone.
- Self-protection (#653) denies agent writes to the state dir.
