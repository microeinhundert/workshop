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
\* the generation that stands is ready (`Settle`, `storeOperation`). A save the storage fails (`SaveFails`) is no
\* statement that wrote: the check reads the record that stands (`Reread`, `purgeAfterFailure`), a read that may fail
\* too (its answer is then "unknown"), and removes its original only when the read confirms that no record or only a
\* deletion tombstone stands (`RemoveUnconfirmed`); any other record, and a read that failed, keeps it. A deletion is
\* a tombstone and then the removal of
\* the files (`generation-deletion.ts`), a removal that times out leaves the tombstone and is repeated by the next
\* deletion (`RemoveFails`); the erasure deletes the row and then the files (`eraseUserData`; its guard against recent
\* work is the subject of Erasure.tla, and this generation is older than that guard).
\*
\* The file is the generation's original only. Its previews follow the same confirmation that the original does:
\* `storeOperation` writes a preview and confirms that the generation stands in one uninterruptible region, so an
\* interrupted request cannot leave a preview behind, and a preview adds no state of its own.
\*
\* Three knobs switch the design to the discarded ones:
\*   Purge = "reread":   a check whose save failed removes its original only when the record that stands, read again,
\*                       is gone: no record or a tombstone (the design);
\*           "notReady": it removes it unless the record that stands is ready, so a check whose read answers a
\*                       pending record removes the file a concurrent check saves its result for a moment later;
\*           "always":   it removes it whatever stands, so a result another check made ready loses its file.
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
\* Kept on purpose: an original whose save failed and whose record cannot be read, or reads as a record that does not
\* become ready, stays until the deletion of its generation or the erasure removes it (`FileHasRecord` holds only for
\* runs without a failed save). A deletion or erasure that completes before such a check writes leaves that original
\* behind when the read fails too.
\*
\* Narrowed: a check runs once per process and there are two of them (three or more are not modelled), so a kept
\* original is never stored again by a later check (the next poll of the code does, `Read` allows it for a ready
\* record without an original), the provider's job ends once (a provider that reports a failure for a job it reported
\* ready before is not modelled), a submission in flight and the group summary (GroupSummary.tla) are left out, and a
\* save of a tombstone is the deletion's one step. The record read after a failed save and the removal of the original
\* are two steps (`Reread`, `RemoveUnconfirmed`).
EXTENDS Naturals

CONSTANTS Checks, Insert, Guard, Purge

VARIABLES row, file, job, pc, obs, next, wrote, ans, del, era, past, erased, failed

vars == <<row, file, job, pc, obs, next, wrote, ans, del, era, past, erased, failed>>

Init == /\ row = "Pending" /\ file = FALSE /\ job = "running"
        /\ pc = [p \in Checks |-> "idle"] /\ obs = [p \in Checks |-> "none"] /\ next = [p \in Checks |-> "none"]
        /\ wrote = [p \in Checks |-> FALSE] /\ ans = [p \in Checks |-> "none"]
        /\ del = "idle" /\ era = "idle" /\ past = {"Pending"} /\ erased = FALSE /\ failed = FALSE

\* The provider's job ends, ready or failed.
JobEnds == /\ job = "running" /\ job' \in {"ready", "failed"}
           /\ UNCHANGED <<row, file, pc, obs, next, wrote, ans, del, era, past, erased, failed>>

\* A check starts on a generation without a stored result that has not ended: `StoredResult.lookup` and the guard of
\* `refreshFromProvider`; a ready record whose original is gone starts a check too, which stores it again.
Read(p) == /\ pc[p] = "idle" /\ (row = "Pending" \/ (row = "Ready" /\ ~file)) /\ pc' = [pc EXCEPT ![p] = "read"]
           /\ UNCHANGED <<row, file, job, obs, next, wrote, ans, del, era, past, erased, failed>>

Ask(p) == /\ pc[p] = "read" /\ pc' = [pc EXCEPT ![p] = "asked"]
          /\ obs' = [obs EXCEPT ![p] = IF job = "running" THEN "Pending" ELSE IF job = "ready" THEN "Ready" ELSE "Failed"]
          /\ UNCHANGED <<row, file, job, next, wrote, ans, del, era, past, erased, failed>>

\* Progress or a provider failure is saved as observed.
Observe(p) == /\ pc[p] = "asked" /\ obs[p] # "Ready"
              /\ next' = [next EXCEPT ![p] = obs[p]] /\ pc' = [pc EXCEPT ![p] = "saving"]
              /\ UNCHANGED <<row, file, job, obs, wrote, ans, del, era, past, erased, failed>>

\* The finished image is downloaded and written before the record that points at it is saved.
Download(p) == /\ pc[p] = "asked" /\ obs[p] = "Ready"
               /\ file' = TRUE /\ wrote' = [wrote EXCEPT ![p] = TRUE]
               /\ next' = [next EXCEPT ![p] = "Ready"] /\ pc' = [pc EXCEPT ![p] = "saving"]
               /\ UNCHANGED <<row, job, obs, ans, del, era, past, erased, failed>>

\* The delivery expired before the image was fetched: the generation is saved as rejected.
Expire(p) == /\ pc[p] = "asked" /\ obs[p] = "Ready"
             /\ next' = [next EXCEPT ![p] = "Failed"] /\ pc' = [pc EXCEPT ![p] = "saving"]
             /\ UNCHANGED <<row, file, job, obs, wrote, ans, del, era, past, erased, failed>>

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
           /\ UNCHANGED <<file, job, obs, next, wrote, del, era, erased, failed>>

\* The storage fails the save: nothing is written.
SaveFails(p) == /\ pc[p] = "saving" /\ pc' = [pc EXCEPT ![p] = "failed"]
                /\ failed' = TRUE
                /\ UNCHANGED <<row, file, job, obs, next, wrote, ans, del, era, past, erased>>

\* The check whose save failed reads the record that stands; the read may fail too.
Reread(p) == /\ pc[p] = "failed"
             /\ ans' \in {[ans EXCEPT ![p] = row], [ans EXCEPT ![p] = "unknown"]}
             /\ pc' = [pc EXCEPT ![p] = "purge"]
             /\ UNCHANGED <<row, file, job, obs, next, wrote, del, era, past, erased, failed>>

\* Whether the check whose save failed removes its original, given what its read answered.
Removes(a) == IF Purge = "reread" THEN a \in {"none", "Deleted"}
              ELSE IF Purge = "notReady" THEN a \notin {"Ready", "unknown"}
              ELSE TRUE

\* The removal of the original after a failed save (`purgeAfterFailure`).
RemoveUnconfirmed(p) == /\ pc[p] = "purge" /\ pc' = [pc EXCEPT ![p] = "done"]
                        /\ file' = IF wrote[p] /\ Removes(ans[p]) THEN FALSE ELSE file
                        /\ UNCHANGED <<row, job, obs, next, wrote, ans, del, era, past, erased, failed>>

\* A refused save reads the record that stands, in a second statement.
Refusal(p) == /\ pc[p] = "refused" /\ ans' = [ans EXCEPT ![p] = row] /\ pc' = [pc EXCEPT ![p] = "settle"]
              /\ UNCHANGED <<row, file, job, obs, next, wrote, del, era, past, erased, failed>>

\* A check whose save did not fail and that wrote an original removes it unless the generation that stands is ready
\* (`ans`).
Settle(p) == /\ pc[p] = "settle" /\ pc' = [pc EXCEPT ![p] = "done"]
             /\ file' = IF wrote[p] /\ ans[p] # "Ready" THEN FALSE ELSE file
             /\ UNCHANGED <<row, job, obs, next, wrote, ans, del, era, past, erased, failed>>

\* The user deletes the generation in another tab: the tombstone, then the files. A deletion whose removal timed out
\* is repeated: its tombstone is saved again on the row that is already one (`loadGroup` and the tombstone save read
\* a tombstoned generation), which writes nothing new.
Tombstone == \/ /\ del = "idle" /\ row \in {"Pending", "Ready", "Failed"}
                /\ row' = "Deleted" /\ past' = past \cup {"Deleted"} /\ del' = "tombstoned"
                /\ UNCHANGED <<file, job, pc, obs, next, wrote, ans, era, erased, failed>>
             \/ /\ del = "timedOut" /\ row = "Deleted" /\ del' = "tombstoned"
                /\ UNCHANGED <<row, file, job, pc, obs, next, wrote, ans, era, past, erased, failed>>

RemoveFiles == /\ del = "tombstoned" /\ file' = FALSE /\ del' = "done"
               /\ UNCHANGED <<row, job, pc, obs, next, wrote, ans, era, past, erased, failed>>

\* The removal times out (`DELETION_TIMEOUT`) or the storage fails it: the original stays, the tombstone stands, and
\* the deletion is answered as failed until it is repeated.
RemoveFails == /\ del = "tombstoned" /\ del' = "timedOut"
               /\ UNCHANGED <<row, file, job, pc, obs, next, wrote, ans, era, past, erased, failed>>

\* "Delete all my data": the rows, then the files.
EraseRecords == /\ era = "idle" /\ row' = "none" /\ erased' = TRUE /\ era' = "records"
                /\ UNCHANGED <<file, job, pc, obs, next, wrote, ans, del, past, failed>>

EraseFiles == /\ era = "records" /\ file' = FALSE /\ era' = "done"
              /\ UNCHANGED <<row, job, pc, obs, next, wrote, ans, del, past, erased, failed>>

Next == \/ JobEnds \/ Tombstone \/ RemoveFiles \/ RemoveFails \/ EraseRecords \/ EraseFiles
        \/ \E p \in Checks : Read(p) \/ Ask(p) \/ Observe(p) \/ Download(p) \/ Expire(p) \/ Save(p) \/ SaveFails(p) \/ Reread(p) \/ RemoveUnconfirmed(p) \/ Refusal(p) \/ Settle(p)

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
\* generation whose original a check wrote is finished, unless a save the storage failed removed it (`failed`).
ResultKept == (Quiet /\ ~failed /\ del = "idle" /\ era = "idle" /\ \E p \in Checks : wrote[p]) => row = "Ready"

\* A late save never revives a deleted generation.
DeletedIsFinal == "Deleted" \in past => row \in {"Deleted", "none"}

\* A late save never writes a record again after the erasure.
ErasedStaysGone == erased => row = "none"

\* Once nothing is in flight and no save failed, an original is stored only for a finished generation.
FileHasRecord == (Quiet /\ ~failed) => (file => row = "Ready")

\* A finished generation keeps its original once nothing is in flight and nothing deleted or erased it, also when a
\* save failed: a check never removes an original that a concurrent check saves its result for.
ReadyHasFile == (Quiet /\ del = "idle" /\ era = "idle" /\ row = "Ready") => file

\* A check whose save failed removes its original only after its read confirmed that no record or a tombstone stood.
PurgeNeedsGoneRecord ==
  [][\A p \in Checks : (pc[p] = "purge" /\ pc'[p] = "done" /\ file /\ ~file') => ans[p] \in {"none", "Deleted"}]_vars
====
