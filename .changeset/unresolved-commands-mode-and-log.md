---
'@microeinhundert/harness-kit': minor
---

Add the configuration key `unresolvedCommands`. Its `mode` sets what a Bash call that `self-protection` or `protected-paths` cannot read gets: `'ask'` (the default) stops it on Claude Code's permission prompt as before, `'allow'` leaves it to Claude Code's own permission rules, while a resolved write into a guarded file is still refused. Its `log.file` writes one JSON line for every such call and every call a Policy refused, in either mode; `self-protection` guards the file. An extending configuration may only tighten both, and `harness-kit explain` shows the questions the mode let through.
