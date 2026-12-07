---
'@microeinhundert/harness-kit': patch
---

`self-protection` no longer refuses a write whose target an expansion builds (`rm -rf "$W/projects/harness-kit/…"`, `> "$L/harness-kit-fix/lint.log"`) merely because the text holds `harness-kit`; the text must now also name a git dir (`.git`, `git rev-parse --git-dir`) to count as pointing at the kit's session state. Such a target still asks, as any write to an unresolved path does. A script or command that names a guarded file is still refused, since it cannot be told from one that writes it.
