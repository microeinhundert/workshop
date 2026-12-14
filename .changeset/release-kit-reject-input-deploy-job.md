---
'@microeinhundert/release-kit': patch
---

A manual run's `reject` input is now recorded: the plan job starts the deploy job of the rejected version's target and lane, which records the rejection and deletes the draft GitHub Release. Before, only the release job recorded it, and a run that only rejects never started that job, so the run ended green with nothing recorded. Each deploy job now writes its own summary (`Deployments of <project>`: approved, superseded and rejected versions, deployments, sign-offs awaited, drift, followers to come), since the release job's summary is missing from a run that releases nothing; the release job's summary keeps the releases. The publish and release jobs find every npm artifact they need before their first write, so a missing or mismatched one fails the job with nothing staged or tagged. The workflow file is unchanged.
