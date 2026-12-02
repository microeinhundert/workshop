# Groups grow through a group column, and a multi-row write is one atomic batch

- Status: accepted
- Date: 2026-11-22
- Issue: #73 (part of #68)

## Context

A group record kept a fixed, ordered list of its members, fixed when the group was requested. A repeat (#73) adds one
member to an existing group, or turns a standalone generation and its repeat into a new group of two, and the group
page adds more images to a group. Growing the stored list would rewrite the group record on every addition, and two
concurrent additions would overwrite each other's list.

Starting a group for a standalone generation changes two rows: the original joins the group, and the group record is
stored. ADR 0001 allows only single atomic statements, and one SQL statement cannot write two rows of
`generations` with different bodies.

## Decision

- **A member names its group; the group lists none.** `generations.group_id` holds the request ID of the group a
  generation belongs to. Members are the rows with that `group_id`, ordered by `created` and then `rowid` (migration
  `0003-groups`). Each member's record also stores `origin` (`bulk` or `repeat`) and, for a repeat, `repeatOf`.
- **The group column is owned by the row (ADR 0002 pattern).** A claim writes `group_id` from the record. Saves never
  change it, and reads merge it into the record with `json_patch`. `Generation.groupId` decodes from the column and is
  omitted on encode. A generation in a group is never listed on its own: the save upsert keeps `is_listed = 0` while
  `group_id` is set.
- **A write that changes several rows is one atomic batch.** `RecordDatabase.atomically` runs statements as one
  `D1Client.batch` on D1, or one transaction on SQLite in tests. `SqlGenerationGroups.start` runs two statements in one
  batch. First, an `UPDATE` moves the original into the group, only while it is live and in no group. Then an
  `INSERT … SELECT … WHERE EXISTS` stores the group record, only if the original is now in it. After the batch, it reads
  the original's group back, so concurrent repeats of one standalone generation share one group. Single-row writes stay
  single statements.
- **Request IDs make paid work idempotent.** A repeat is a claim under the caller's repeat request ID, so calling
  again with the same ID returns the same repeat. Images added by a group request get IDs derived from the group and
  the request ID: `grp_<sha256("{group}/{request}")>_<NN>`. Calling again with the same request ID claims the same IDs
  and pays for none twice. A larger count with the same request ID submits only the extra images.

## Consequences

- ADR 0001's "Writes are single atomic statements" now reads: single-row writes are single statements, and a
  multi-row write is one atomic batch.
- A group's count and status are projected from its member rows; the group record keeps the last projection only for
  listings.
- Deleting a group tombstones its record and each member it lists from the column; repeats are deleted with it.
- Migration `0003-groups` copies rows as they are and converts no record. No D1 database holds bulk groups in the
  0001–0002 shape: none was deployed before this change, and the project adds no data migrations (`projects/studio/apps/site/AGENTS.md`).
  The one-time copy from R2 (#70) wrote the records it copied directly in this shape.
