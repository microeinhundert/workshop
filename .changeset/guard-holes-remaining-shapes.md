---
'@microeinhundert/harness-kit': patch
---

The interpreter guard of `self-protection` and `protected-paths` reads the last shapes that hid code from it. `parallel` given its command as one quoted word (`parallel 'python3 {}' ::: x.py`) has that word read as the script it runs; a `printf` format or an `echo -e` argument with an escape that names a character by its number (`printf '\x70rint' | python3`) asks; a transforming substitution reached through a chain of variables (`A=$(base64 -d p); B=$A; echo "$B" | python3`) asks; and every `-exec` clause of one `find` is checked for a command that writes, whatever its terminator. A prefix wrapper's `-C` or `-D` is read as the command's folder only for `env -C` and `sudo -D`, so `sudo -C 3`, `doas -C` and `chrt -D` no longer move where a script is read from.
