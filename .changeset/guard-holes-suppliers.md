---
'@microeinhundert/harness-kit': patch
---

The interpreter guard of `self-protection` and `protected-paths` closes more ways to hide code from it. An interpreter that `xargs`, `parallel` or `find -exec` gives a script path (`xargs -a list.txt python3`, `… | xargs -I{} python3 {}`, `find . -exec python3 {} \;`) now asks the user, and the code that `parallel`, `find -exec`, `npx -c` and `npm exec -c` run is read. `uv run x.py` and `pipx run x.py` run as Python, `uv run --directory` resolves scripts from its folder, and an option the launcher table does not know no longer hides the interpreter. `strace -o` and `time -o` files count as writes. A transforming stage inside a substitution that feeds an interpreter asks (`X=$(base64 -d p); echo "$X" | python3`) while a substitution that only gives an argument still passes, and `rg`, a recursive `grep`, a `printf` that formats and a folder among the files that feed an interpreter ask too.
