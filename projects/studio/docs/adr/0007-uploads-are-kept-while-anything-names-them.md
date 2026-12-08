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
- **Draft deletion** is refused while a live generation or a pending claim names the draft, since generation access needs the
  draft, and otherwise releases its uploads.
- **Erasure** ("Delete my data") fences first with one guarded `DELETE FROM drafts` that runs only while no generation or
  unrecorded claim started in the last five minutes, so no paid submission can start once it passes and one that may still be
  paid for refuses the erasure; then it clears the records in one atomic batch and the user's storage prefix. Every step
  succeeds when repeated.

## Consequences

- A new place that stores an image id in a record must be counted by `isNamed`, or its upload may be removed.
- An orphaned upload (a failed release) stays until the user erases their data.
- An erasure may be refused for up to five minutes after a generation starts; it never cancels or refunds a BFL job.
