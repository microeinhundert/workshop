---- MODULE GenerationSaves ----
\* Models: src/features/generations/model/generation-transitions.ts, src/features/generations/api/sql-generations.ts,
\*         src/features/generations/lib/generation-observation.ts, src/features/generations/lib/stored-result.ts,
\*         src/features/generations/lib/live-records.ts, src/features/generations/lib/generation-deletion.ts,
\*         src/shared/lib/erase-user-data.ts, src/shared/api/sql-user-erasure.ts
\*
\* Concurrent checks of one submitted generation (`observeOperation`: two tabs, a group poll beside a progress stream,
\* `compose_poll` beside the page) against a deletion in another tab and "Delete all my data".
\*
\* The record is one row of `generations` (`row`): "Pending" stands for every status of a running job, "Failed" for
\* every end without an image (a provider failure, or the rejection of a result that expired before it was fetched),
\* "none" for no row. `file` is the stored original in R2. The provider's job (`job`) runs and then ends ready or
\* failed, once.
\*
\* A check reads the row (`Read`), asks the provider (`Ask`, up to 15 s), downloads and writes the original when the
\* job is ready (`Download`, up to 20 s) or finds the delivery expired (`Expire`), and saves (`Save`). The save is one
\* statement, `SqlGenerations.save`, so it is one step; when it wrote nothing the record that stands is read by a
\* second statement (`Refusal`, `SqlGenerations.refusal`), and a check that wrote an original removes it again unless
\* the generation that stands is ready (`Settle`, `storeOperation`). A deletion is a tombstone and then the removal of
\* the files (`generation-deletion.ts`); the erasure deletes the row and then the files (`eraseUserData`; its guard
\* against recent work is the subject of Erasure.tla, and this generation is older than that guard).
\*
\* Two knobs switch the design to the discarded ones:
\*   Insert = FALSE: a save only updates a row that exists (the design);
\*            TRUE:  a save is an upsert, which inserts where no row exists.
\*   Guard = "table":     a save replaces a stored status only where the transition table lets its status follow
\*                        (`predecessorsOf`): a running job's by every status, a failed generation's by the result
\*                        of a download that was in flight, never a finished or deleted generation's (the design);
\*           "final":     a save replaces only a running job's status, so a failure another check recorded discards
\*                        the result a download in flight brought;
\*           "tombstone": a save replaces every stored status but a tombstone, and only the save of an expiry also
\*                        keeps a finished generation. It isolates one defect, the missing transition table: no
\*                        version of the code had this guard together with a save that only updates.
\*
\* Narrowed: a check runs once per process and there are two of them (three or more are not modelled), the provider's
\* job ends once (a provider that reports a failure for a job it reported ready before is not modelled), a submission
\* in flight and the group summary (GroupSummary.tla) are left out, a save the storage fails is left out, and a save
\* of a tombstone is the deletion's one step.
EXTENDS Naturals

CONSTANTS Checks, Insert, Guard

VARIABLES row, file, job, pc, obs, next, wrote, ans, del, era, past, erased

vars == <<row, file, job, pc, obs, next, wrote, ans, del, era, past, erased>>

Init == /\ row = "Pending" /\ file = FALSE /\ job = "running"
        /\ pc = [p \in Checks |-> "idle"] /\ obs = [p \in Checks |-> "none"] /\ next = [p \in Checks |-> "none"]
        /\ wrote = [p \in Checks |-> FALSE] /\ ans = [p \in Checks |-> "none"]
        /\ del = "idle" /\ era = "idle" /\ past = {"Pending"} /\ erased = FALSE

\* The provider's job ends, ready or failed.
JobEnds == /\ job = "running" /\ job' \in {"ready", "failed"}
           /\ UNCHANGED <<row, file, pc, obs, next, wrote, ans, del, era, past, erased>>

\* A check starts on a generation without a stored result that has not ended: `StoredResult.lookup` and the guard of
\* `refreshFromProvider`.
Read(p) == /\ pc[p] = "idle" /\ row = "Pending" /\ pc' = [pc EXCEPT ![p] = "read"]
           /\ UNCHANGED <<row, file, job, obs, next, wrote, ans, del, era, past, erased>>

Ask(p) == /\ pc[p] = "read" /\ pc' = [pc EXCEPT ![p] = "asked"]
          /\ obs' = [obs EXCEPT ![p] = IF job = "running" THEN "Pending" ELSE IF job = "ready" THEN "Ready" ELSE "Failed"]
          /\ UNCHANGED <<row, file, job, next, wrote, ans, del, era, past, erased>>

\* Progress or a provider failure is saved as observed.
Observe(p) == /\ pc[p] = "asked" /\ obs[p] # "Ready"
              /\ next' = [next EXCEPT ![p] = obs[p]] /\ pc' = [pc EXCEPT ![p] = "saving"]
              /\ UNCHANGED <<row, file, job, obs, wrote, ans, del, era, past, erased>>

\* The finished image is downloaded and written before the record that points at it is saved.
Download(p) == /\ pc[p] = "asked" /\ obs[p] = "Ready"
               /\ file' = TRUE /\ wrote' = [wrote EXCEPT ![p] = TRUE]
               /\ next' = [next EXCEPT ![p] = "Ready"] /\ pc' = [pc EXCEPT ![p] = "saving"]
               /\ UNCHANGED <<row, job, obs, ans, del, era, past, erased>>

\* The delivery expired before the image was fetched: the generation is saved as rejected.
Expire(p) == /\ pc[p] = "asked" /\ obs[p] = "Ready"
             /\ next' = [next EXCEPT ![p] = "Failed"] /\ pc' = [pc EXCEPT ![p] = "saving"]
             /\ UNCHANGED <<row, file, job, obs, wrote, ans, del, era, past, erased>>

\* Whether the save of check p replaces the stored row.
Replaces(p) == IF row = "none" THEN Insert
               ELSE IF Guard = "table" THEN (IF row = "Pending" THEN TRUE ELSE row = "Failed" /\ next[p] = "Ready")
               ELSE IF Guard = "final" THEN row = "Pending"
               ELSE IF row = "Deleted" THEN FALSE
               ELSE IF obs[p] = "Ready" /\ next[p] = "Failed" THEN row # "Ready"
               ELSE TRUE

\* The save: one statement that writes or does not.
Save(p) == /\ pc[p] = "saving"
           /\ IF Replaces(p)
              THEN /\ row' = next[p] /\ past' = past \cup {next[p]}
                   /\ ans' = [ans EXCEPT ![p] = next[p]] /\ pc' = [pc EXCEPT ![p] = "settle"]
              ELSE /\ pc' = [pc EXCEPT ![p] = "refused"] /\ UNCHANGED <<row, past, ans>>
           /\ UNCHANGED <<file, job, obs, next, wrote, del, era, erased>>

\* A refused save reads the record that stands, in a second statement.
Refusal(p) == /\ pc[p] = "refused" /\ ans' = [ans EXCEPT ![p] = row] /\ pc' = [pc EXCEPT ![p] = "settle"]
              /\ UNCHANGED <<row, file, job, obs, next, wrote, del, era, past, erased>>

\* A check that wrote an original removes it unless the generation that stands is ready.
Settle(p) == /\ pc[p] = "settle" /\ pc' = [pc EXCEPT ![p] = "done"]
             /\ file' = IF wrote[p] /\ ans[p] # "Ready" THEN FALSE ELSE file
             /\ UNCHANGED <<row, job, obs, next, wrote, ans, del, era, past, erased>>

\* The user deletes the generation in another tab: the tombstone, then the files.
Tombstone == /\ del = "idle" /\ row \in {"Pending", "Ready", "Failed"}
             /\ row' = "Deleted" /\ past' = past \cup {"Deleted"} /\ del' = "tombstoned"
             /\ UNCHANGED <<file, job, pc, obs, next, wrote, ans, era, erased>>

RemoveFiles == /\ del = "tombstoned" /\ file' = FALSE /\ del' = "done"
               /\ UNCHANGED <<row, job, pc, obs, next, wrote, ans, era, past, erased>>

\* "Delete all my data": the rows, then the files.
EraseRecords == /\ era = "idle" /\ row' = "none" /\ erased' = TRUE /\ era' = "records"
                /\ UNCHANGED <<file, job, pc, obs, next, wrote, ans, del, past>>

EraseFiles == /\ era = "records" /\ file' = FALSE /\ era' = "done"
              /\ UNCHANGED <<row, job, pc, obs, next, wrote, ans, del, past, erased>>

Next == \/ JobEnds \/ Tombstone \/ RemoveFiles \/ EraseRecords \/ EraseFiles
        \/ \E p \in Checks : Read(p) \/ Ask(p) \/ Observe(p) \/ Download(p) \/ Expire(p) \/ Save(p) \/ Refusal(p) \/ Settle(p)

Spec == Init /\ [][Next]_vars

\* Nothing is in flight.
Quiet == /\ \A p \in Checks : pc[p] \in {"idle", "done"}
         /\ del \in {"idle", "done"} /\ era \in {"idle", "done"}

\* A finished generation leaves `Ready` only by its deletion or the erasure.
ReadyIsFinal == "Ready" \in past => row \in {"Ready", "Deleted", "none"}

\* A generation that ended without an image changes only by its deletion, by the erasure, or to the result of a
\* download that was in flight when the failure was recorded: a check that wrote the original and is about to save
\* the record that points at it. No check starts on a failed generation (`Read`).
FailedGivesWayOnlyToAResult ==
  [][row = "Failed" =>
       \/ row' \in {"Failed", "Deleted", "none"}
       \/ row' = "Ready" /\ \E p \in Checks : pc[p] = "saving" /\ wrote[p] /\ next[p] = "Ready"]_vars

\* An image a check downloaded is kept: once nothing is in flight and nothing deleted or erased the generation, a
\* generation whose original a check wrote is finished.
ResultKept == (Quiet /\ del = "idle" /\ era = "idle" /\ \E p \in Checks : wrote[p]) => row = "Ready"

\* A late save never revives a deleted generation.
DeletedIsFinal == "Deleted" \in past => row \in {"Deleted", "none"}

\* A late save never writes a record again after the erasure.
ErasedStaysGone == erased => row = "none"

\* Once nothing is in flight, an original is stored exactly for a finished generation.
FileMatchesRecord == Quiet => (file <=> row = "Ready")
====
