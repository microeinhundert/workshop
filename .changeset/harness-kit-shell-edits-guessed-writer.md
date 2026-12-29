---
'@microeinhundert/harness-kit': minor
---

`shell-edits` says when it only guesses which program changed a file. After `npx vp fmt src && node check.mjs` the agent was told that it had changed `src/a.ts` through `node`; now the note says that the file changed and that `node` may have changed it. A file the line gives a program to write (`sed -i … src/a.ts`, `tee src/a.ts`) or a redirection writes is still said to be changed through it, and comes first where a call has both.

A `hint` replaces the step in both notes, so word it to fit a file the program may not have changed.
