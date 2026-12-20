---
'@microeinhundert/harness-kit': patch
---

A defect in the worktree check's gate is no longer swallowed silently: it reaches the dispatcher, which logs it as `policy_failed_open` and lets the call through. The codegraph build's log removal, listing and close now log a defect they drop (`codegraph_build_log_removal_died`, `codegraph_build_log_listing_died`, and the problem on `codegraph_build_log_close_failed`).
