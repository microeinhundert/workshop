---
'@microeinhundert/harness-kit': patch
---

`shell-edits` no longer blames a program that wrote none of the files a formatter on the same line did. After `npx vp fmt src && git diff | sed -n 1,20p` the agent was told that it had changed files through `sed`.

- `sed` and `awk` count only with an in-place option.
- `perl` and `ruby` run as a line filter (`-n`, `-p`) count only with `-i`; a script of theirs counts as before.
- Such a filter still counts where the line also writes into a file and moves or copies one (`sed … a.ts > tmp && mv tmp a.ts`).
- `tee` is blamed only for the files it is given, so `npx vp fmt src | tee fmt.log` names nothing, and `sponge` is an editor by default in the same way.
- A file the line only reads through a redirection (`< a.ts`) is not named.

`new-file` reads the same options, so it no longer takes the `i` of `perl -MList::Util` for an edit in place, and sees what `sed -I` of BSD and `sed -i -es/a/b/` edit.
