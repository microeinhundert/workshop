---
'@microeinhundert/harness-kit': patch
---

`forge-guard` and `readonly-agents` classify `gh api` approvals through `pulls/<n>/reviews/<id>/events` as approvals, and read a pull request number or review id given by a shell variable (`pulls/$PR/reviews`, `pulls/$PR/merge`) as the review and merge endpoints; an event the kit cannot read counts as an approval.
