# A favorite's time lives only in its column, never in the record body

- Status: accepted
- Date: 2026-11-21
- Issue: #72 (part of #68)

## Context

ADR 0001 keeps each generation as a Schema-encoded record in `body` and derives every other column from that record
when it is written. A favorite is set by its owner while the generation may still be pending, and a pending
generation is saved again by every poll that reads its record first. A favorite stored in `body` would be overwritten
by a poll that read the record before the owner starred it.

## Decision

- **`generations.favorited_at` is the only place a favorite lives.** Favoriting and unfavoriting are single
  `UPDATE … RETURNING` statements on that column, guarded by `kind = 'generation' AND status <> 'Deleted'`; saves of
  the record never write it, and saving a tombstone clears it in the same upsert.
- **Reads merge the column into the record.** Every read selects
  `json_patch(body, json_object('favoritedAt', favorited_at)) AS body`, so the record decodes with its favorite time;
  the record Schema decodes `favoritedAt` and its encoder omits it, so it never reaches `body`.

## Consequences

- `favorited_at` is the first column not derived from the record; a column that its owner changes apart from the
  record follows the same pattern.
- A save and a favorite never overwrite each other, whatever order they run in.
