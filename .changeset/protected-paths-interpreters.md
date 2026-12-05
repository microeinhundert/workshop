---
'@microeinhundert/harness-kit': minor
---

`protected-paths` refuses a Bash call that runs a language interpreter (`python3`, `node`, `ruby`, `perl`, `php`, `bun`, `tsx`) on code that names a protected path, as `self-protection` does for its files: inline code, a script file (also one the same command writes, copies, moves or links into place) or code fed to its input (a heredoc, a here-string, `echo` or `printf` into it, a `<` redirection or a `cat` before it). A glob is matched by its literal text (`config/master.key` and `master.key`, `.env` for `.env*`, `secrets/` for `secrets/**`). It is refused even when the code only reads the path; a person's override loosens it like any refusal of the Policy, and the refusal carries the configured `hint`.
