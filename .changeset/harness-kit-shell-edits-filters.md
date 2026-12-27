---
'@microeinhundert/harness-kit': patch
---

`shell-edits` no longer blames a stream editor that only filters. After `npx vp fmt src && git diff | sed -n 1,20p` the agent was told that it had changed files through `sed`, which the formatter had written. `sed` and `awk` now count only with an in-place option, and `perl` and `ruby` with `-n` or `-p` only with `-i`; a filter still counts where the line redirects into a file and also moves or copies one (`sed … a.ts > tmp && mv tmp a.ts`). `sponge` is an editor by default, as `tee` is, and a file the line only reads through a redirection (`< a.ts`) is not named.

`new-file` reads the same options, so it no longer takes the `i` of `perl -MList::Util` for an edit in place, and sees what `sed -I` of BSD and `sed -i -es/a/b/` edit.
