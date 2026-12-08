# Uploads are kept while anything names them

- Status: accepted
- Date: 2026-12-08
- Issue: #1541

## Context

An upload (`images/<id>` in R2, with its previews) was written once under a fresh id and never removed, so a user could not
delete a photo they had put on a draft, and no one could delete their data. Removing it is dangerous in a paid flow: a
generation points at its references by id, a follow-up draft copies ids from a generation's input, and a submission
prepares its references before it claims the draft, so removing an upload another request still names breaks a paid
generation or a later repeat.

## Decision

An upload is removed by the operation that dropped its last name, and only then.

- **Named** means that a draft body or a live generation body of the user holds the id, or that a draft's claim has no
  generation record yet. One SQL statement judges it (`SqlImageNames.isNamed`); a tombstone purges its input, so a deleted
  generation names nothing.
- **Keep when unsure.** A check or a removal that fails is logged and the upload stays: an orphan costs storage, a wrongly
  removed reference costs a paid generation.
- **Race-safe.** An edit releases only the ids its committed compare-and-swap dropped, and a submission re-checks inside the
  claim's swap that its prepared references are still held, so a submission prepared from a replaced upload is refused before
  it pays.
- **Draft deletion** is refused while a live generation names the draft or a claim without a record is younger than the
  claim grace (the bound a new submission applies), since generation access needs the draft; it otherwise releases its
  uploads.
- **Erasure** ("Delete my data") deletes the records in one atomic batch whose every statement is guarded by "no recent
  work" (a generation or an unrecorded claim within the grace period), drafts first, so a draft created or claimed while
  it runs is either deleted with the rest or keeps everything in place, and none can be claimed afterwards without a new
  draft. The batch's own first statement says whether recent work blocked it, so a refusal means that nothing was deleted and a draft created afterwards does not make a finished erasure refuse; a group's claim records its time like an individual's, so one that never got its record stops blocking after the grace; the user's storage prefix is cleared last. Every
  step succeeds when repeated. The model is `tooling/models/Erasure.tla`.

## Consequences

- A draft created while an erasure runs loses its uploads with the rest.
- A new place that stores an image id in a record must be counted by `isNamed`, or its upload may be removed.
- An orphaned upload (a failed release) stays until the user erases their data.
- An erasure may be refused for up to five minutes after a generation starts; it never cancels or refunds a BFL job.
