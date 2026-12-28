---
'@microeinhundert/harness-kit': patch
---

`shell-edits` no longer blames an editor that runs on another host for files changed here: `ssh host 'sed -i …' && npx vp fmt src` gives no note on what the formatter wrote.
