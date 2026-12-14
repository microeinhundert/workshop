---- MODULE Erasure ----
\* Models: src/shared/lib/erase-user-data.ts, src/shared/api/sql-user-erasure.ts, src/shared/model/erasure-rule.ts,
\*         src/shared/model/submission-windows.ts, src/shared/api/database/unrecorded-claim.ts
\*
\* A user's erasure ("Delete my data", `eraseUserData`) against the work they have at the same time.
\*
\* The records are a draft, a generation row and the saved key (`creds`). A draft is created, claimed by an individual
\* submission or by a group (both claims carry the time they were made in the design), and a claim is recorded once its
\* generation row exists. Time moves: a generation and an unrecorded claim become older than the grace period (`old`,
\* `stale`), and the user can delete a generation in another tab (`tomb`, the tombstone that stays). The saved key can
\* be saved again after the batch (`SaveKey`), as any record written after it can.
\*
\* The erasure is `eraseRecords` (one atomic batch, guarded by "no recent work", whose first statement reads whether
\* there was recent work), then the decision whether it went through, then `eraseFiles` once it did. Two knobs switch
\* the design to the discarded ones:
\*   Decision = "batch":   the decision is what the batch's own first statement read (the design);
\*            "recent":   it asks again whether recent work exists (the first fix);
\*            "records":  it asks whether any record is left (the second fix).
\*   GroupClaim = "timed":           a group's claim carries its time, like an individual's (the design);
\*                "untimed-ignored": it carries none and the guard does not count it (the first SQL);
\*                "untimed-counted": it carries none and the guard counts it, however old it gets (`groupOld`, the
\*                                   second fix).
\* A claim that never gets its record is a claim that `Record` does not take: `Age` makes it `stale` once it is old.
EXTENDS Naturals

CONSTANTS Decision, GroupClaim

VARIABLES draft, gen, creds, pc, reported, files, lost, blocked, rewritten

vars == <<draft, gen, creds, pc, reported, files, lost, blocked, rewritten>>

Init == /\ draft = "none" /\ gen = "none" /\ creds = TRUE
        /\ pc = "idle" /\ reported = "none" /\ files = "present" /\ lost = FALSE /\ blocked = FALSE /\ rewritten = FALSE

\* A recent generation, or a claim whose generation row does not exist yet and that is younger than the grace period
\* (or carries no time, as a group claim).
Recent == \/ gen = "young"
          \/ draft = "claimed" /\ gen = "none"
          \/ GroupClaim = "untimed-counted" /\ draft \in {"group", "groupOld"} /\ gen = "none"

HasRecords == draft # "none" \/ gen # "none" \/ creds

Create == draft = "none" /\ draft' = "open" /\ UNCHANGED <<gen, creds, pc, reported, files, lost, blocked, rewritten>>

Claim == draft = "open" /\ draft' = "claimed" /\ UNCHANGED <<gen, creds, pc, reported, files, lost, blocked, rewritten>>

ClaimGroup == draft = "open" /\ draft' = (IF GroupClaim = "timed" THEN "claimed" ELSE "group") /\ UNCHANGED <<gen, creds, pc, reported, files, lost, blocked, rewritten>>

\* The claim is recorded: a generation row exists.
Record == draft \in {"claimed", "group"} /\ gen = "none" /\ gen' = "young" /\ UNCHANGED <<draft, creds, pc, reported, files, lost, blocked, rewritten>>

Age == \/ draft = "group" /\ gen = "none" /\ draft' = "groupOld" /\ UNCHANGED <<gen, creds, pc, reported, files, lost, blocked, rewritten>>
       \/ gen = "young" /\ gen' = "old" /\ UNCHANGED <<draft, creds, pc, reported, files, lost, blocked, rewritten>>
       \/ draft = "claimed" /\ gen = "none" /\ draft' = "stale" /\ UNCHANGED <<gen, creds, pc, reported, files, lost, blocked, rewritten>>

Tombstone == gen \in {"young", "old"} /\ gen' = "tomb" /\ UNCHANGED <<draft, creds, pc, reported, files, lost, blocked, rewritten>>

\* The key is saved again after the batch.
SaveKey == pc # "idle" /\ ~creds /\ creds' = TRUE /\ rewritten' = TRUE /\ UNCHANGED <<draft, gen, pc, reported, files, lost, blocked>>

\* The batch: every deletion is guarded by the same condition, in one atomic step. Work that was claimed or recorded
\* and is deleted anyway is lost.
EraseRecords == /\ pc = "idle" /\ pc' = "batched"
                /\ blocked' = Recent
                /\ IF Recent
                   THEN UNCHANGED <<draft, gen, creds, lost>>
                   ELSE /\ lost' = (lost \/ (draft \in {"claimed", "group"} /\ gen = "none") \/ gen = "young")
                        /\ draft' = "none" /\ gen' = "none" /\ creds' = FALSE
                /\ UNCHANGED <<reported, files, rewritten>>

\* The decision, read from the rows as they are by then.
Decide == /\ pc = "batched" /\ pc' = "decided"
          /\ reported' = IF (CASE Decision = "batch" -> blocked [] Decision = "recent" -> Recent [] Decision = "records" -> HasRecords) THEN "refused" ELSE "erased"
          /\ UNCHANGED <<draft, gen, creds, files, lost, blocked, rewritten>>

EraseFiles == pc = "decided" /\ reported = "erased" /\ files' = "gone" /\ pc' = "done" /\ UNCHANGED <<draft, gen, creds, reported, lost, blocked, rewritten>>

Next == Create \/ Claim \/ ClaimGroup \/ Record \/ Age \/ Tombstone \/ SaveKey \/ EraseRecords \/ Decide \/ EraseFiles

Spec == Init /\ [][Next]_vars

\* An erasure reported as done leaves no saved key, unless one was saved again since, and files are cleared only once the
\* records went.
ErasedMeansRecordsGone == (reported = "erased" \/ files = "gone") /\ ~rewritten => ~creds

\* Any record written after the batch survives an "erased" answer: the accepted trace of `SaveKey`.
KeyStaysGone == reported = "erased" => ~creds

\* A refusal deletes nothing.
RefusedMeansKept == reported = "refused" => creds

\* A claim that never got its record stops blocking the guard once it is old.
AgedClaimNotBlocking == (draft \in {"stale", "groupOld"} /\ gen = "none") => ~Recent

\* A draft made after the decision loses its uploads when the files go: the accepted trace (see ARCHITECTURE.md).
FilesGoneMeansNoDraft == files = "gone" => draft = "none"

\* The batch never deletes a claim without a generation row or a recent generation.
NothingPaidLost == ~lost
====
