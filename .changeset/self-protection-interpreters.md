---
'@microeinhundert/harness-kit': minor
---

`self-protection` refuses a Bash call that runs a language interpreter (`python3`, `node`, `ruby`, `perl`, `php`, `bun`, `tsx`) on inline code (`-c`, `-e`, `-p`), a readable script file or code read from its input (a heredoc, a pipe) that names a protected file, since the kit cannot see what such code writes. A person's override loosens it like any refusal of the Policy. A script that builds the path at run time, imports another module or downloads code is still not seen.
