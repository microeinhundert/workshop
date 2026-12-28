---
'@microeinhundert/harness-kit': patch
---

`shell-edits` names a `sed` or `awk` that only filters just where the line moves or copies what it wrote onto a changed file. A line that kept a formatter's log and moved it, or copied some other file, blamed the filter that read beside it: `npx vp fmt src > fmt.log; sed -n 1,5p fmt.log; mv fmt.log old.log`.

An editor that may write any file, such as `python3`, is named beside `tee` or a redirection only for a changed file that no write on the line accounts for.
