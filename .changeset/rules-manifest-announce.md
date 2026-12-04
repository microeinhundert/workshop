---
'@microeinhundert/harness-kit': minor
---

`rules` now removes only the files it wrote before (tracked in a manifest in its target), so two plugins writing into one rules folder no longer delete each other's files. The new options `announceChanged` and `announceBudget` add the text of each new or changed rule to the session's context, listing file names past the budget.
