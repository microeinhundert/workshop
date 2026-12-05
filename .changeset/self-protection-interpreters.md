---
'@microeinhundert/harness-kit': minor
---

`self-protection` refuses a Bash call that runs a language interpreter (`python3`, `node`, `ruby`, `perl`, `php`, `bun`, `tsx`) on inline code (`-c`, `-e`, `-p`, by an option table per interpreter family), a script file (also one the same command writes) or code fed to its input (a heredoc, a here-string, `echo` or `printf` into it) that names a protected file, since the kit cannot see what such code writes: it is refused even when it only reads, while reading through `Read`, `cat` or `grep` stays free. A module run (`python3 -m`) is not read. A person's override loosens it like any refusal of the Policy. A script that builds the path at run time, imports another module or downloads code is still not seen.
