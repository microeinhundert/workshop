---
'@microeinhundert/harness-kit': patch
---

`shell-edits` and the Policies that judge what a `Bash` call writes read more spellings of a stream editor's options:

- `perl -0xFF fix.pl`, `perl -dt:Trace fix.pl`, `perl -wd:Trace fix.pl` and `ruby -Kn fix.rb` run a script that may edit any file, so `shell-edits` names what the call changed.
- `sed -i -nes/a/b/p file` edits `file`: its script stands at the end of a group of options.
- A backup suffix such as the one of `sed -i.before` is no longer read as further options.
