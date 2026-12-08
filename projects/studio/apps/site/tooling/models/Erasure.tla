---- MODULE Erasure ----
\* A user's erasure ("Delete my data", `eraseUserData`) against the work they have at the same time.
\*
\* The records are a draft, a generation row and the saved key (`creds`). A draft is created, claimed by an individual
\* submission (its claim carries the time it was made) or by a group (its claim carries none), and a claim is recorded
\* once its generation row exists. Time moves: a generation and an unrecorded individual claim become older than the
\* grace period (`old`, `stale`), and the user can delete a generation in another tab (`tomb`, the tombstone that stays).
\*
\* The erasure is `eraseRecords` (one atomic batch, guarded by "no recent work"), then the decision whether it went
\* through, then `eraseFiles` once it did. Two knobs switch the design to the earlier ones:
\*   CheckByRecords = FALSE: the decision asks again whether recent work exists, as the first fix did, instead of
\*                           whether any record is left.
\*   GuardCountsGroup = FALSE: the guard ignores a claim that carries no time, as the first SQL did.
EXTENDS Naturals

CONSTANTS CheckByRecords, GuardCountsGroup

VARIABLES draft, gen, creds, pc, reported, files, lost

vars == <<draft, gen, creds, pc, reported, files, lost>>

Init == /\ draft = "none" /\ gen = "none" /\ creds = TRUE
        /\ pc = "idle" /\ reported = "none" /\ files = "present" /\ lost = FALSE

\* A recent generation, or a claim whose generation row does not exist yet and that is younger than the grace period
\* (or carries no time, as a group claim).
Recent == \/ gen = "young"
          \/ draft = "claimed" /\ gen = "none"
          \/ GuardCountsGroup /\ draft = "group" /\ gen = "none"

HasRecords == draft # "none" \/ gen # "none" \/ creds

Create == draft = "none" /\ draft' = "open" /\ UNCHANGED <<gen, creds, pc, reported, files, lost>>

Claim == draft = "open" /\ draft' = "claimed" /\ UNCHANGED <<gen, creds, pc, reported, files, lost>>

ClaimGroup == draft = "open" /\ draft' = "group" /\ UNCHANGED <<gen, creds, pc, reported, files, lost>>

\* The claim is recorded: a generation row exists.
Record == draft \in {"claimed", "group"} /\ gen = "none" /\ gen' = "young" /\ UNCHANGED <<draft, creds, pc, reported, files, lost>>

Age == \/ gen = "young" /\ gen' = "old" /\ UNCHANGED <<draft, creds, pc, reported, files, lost>>
       \/ draft = "claimed" /\ gen = "none" /\ draft' = "stale" /\ UNCHANGED <<gen, creds, pc, reported, files, lost>>

Tombstone == gen \in {"young", "old"} /\ gen' = "tomb" /\ UNCHANGED <<draft, creds, pc, reported, files, lost>>

\* The batch: every deletion is guarded by the same condition, in one atomic step. Work that was claimed or recorded
\* and is deleted anyway is lost.
EraseRecords == /\ pc = "idle" /\ pc' = "batched"
                /\ IF Recent
                   THEN UNCHANGED <<draft, gen, creds, lost>>
                   ELSE /\ lost' = (lost \/ (draft \in {"claimed", "group"} /\ gen = "none") \/ gen = "young")
                        /\ draft' = "none" /\ gen' = "none" /\ creds' = FALSE
                /\ UNCHANGED <<reported, files>>

\* The decision, read from the rows as they are by then.
Decide == /\ pc = "batched" /\ pc' = "decided"
          /\ reported' = IF (IF CheckByRecords THEN HasRecords ELSE Recent) THEN "refused" ELSE "erased"
          /\ UNCHANGED <<draft, gen, creds, files, lost>>

EraseFiles == pc = "decided" /\ reported = "erased" /\ files' = "gone" /\ pc' = "done" /\ UNCHANGED <<draft, gen, creds, reported, lost>>

Next == Create \/ Claim \/ ClaimGroup \/ Record \/ Age \/ Tombstone \/ EraseRecords \/ Decide \/ EraseFiles

Spec == Init /\ [][Next]_vars

\* An erasure reported as done leaves no saved key, and files are cleared only once the records went.
ErasedMeansRecordsGone == (reported = "erased" \/ files = "gone") => ~creds

\* The batch never deletes a claim without a generation row or a recent generation.
NothingPaidLost == ~lost
====
