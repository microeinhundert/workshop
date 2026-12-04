---
'@microeinhundert/harness-kit': minor
---

Add the `plugin-freshness` Policy: at a session start it names each installed Claude Code plugin that is older than the newest version folder beside it in the plugin cache (orphan-marked folders ignored) or than the marketplace checkout, with both versions and the `claude plugin update` command. It reads only local files, never blocks, and adds nothing when the cache cannot be read.
