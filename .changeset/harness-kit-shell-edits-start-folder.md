---
'@microeinhundert/harness-kit': patch
---

`shell-edits` names a tracked file that a line writes by a relative path after it moved the shell: `cd src && printf … > a.ts` was read from the folder the shell ended in, so nothing was named.
