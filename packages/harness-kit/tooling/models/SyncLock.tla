------------------------------- MODULE SyncLock -------------------------------
(***************************************************************************)
(* The lock a sync of a worktree's CodeGraph index holds before a call of  *)
(* `codegraph_explore` (#950; `syncIndexAlone`,                            *)
(* src/features/codegraph/api/codegraph-sync.ts).                          *)
(*                                                                         *)
(* A call takes the lock by linking a file that holds its own nonce to the *)
(* lock's path (`claimLock`), which fails while the lock exists. A call    *)
(* that finds the lock held reads its nonce; a lock unchanged for longer   *)
(* than `SYNC_LOCK_STALE_AFTER` (a minute, far beyond the Policy's         *)
(* timeout, which bounds how long a live call holds it) counts as left     *)
(* behind by a call that died, and is cleared under a mutex (a folder      *)
(* `<lock>.clearing`) that reads the lock again and removes it only while  *)
(* it still holds the stale nonce; a mutex whose clearer died is broken    *)
(* (older than 10 seconds, where a live clearer holds it for               *)
(* milliseconds). A clearer then tries to take the lock once more. A call  *)
(* that ends removes the lock only while it still holds its own nonce      *)
(* (`releaseLock`), in two steps: read, then remove.                       *)
(*                                                                         *)
(* A call may be killed (SIGKILL) at any step: no finalizer runs. Since a  *)
(* live call holds the lock for less than the stale age, a lock counts as  *)
(* stale here only once its holder is dead; the model lets that happen at  *)
(* once, which allows more orders than the clock does.                     *)
(*                                                                         *)
(* The background build of the index claims its log the same way, and    *)
(* `restartIndexBuild` (src/features/codegraph/api/codegraph-build.ts)     *)
(* clears a stale log through the same helper (`clearUnderMutex`). A log   *)
(* holds no nonce: under the mutex the clearer asks only whether the log   *)
(* is stale now, whoever wrote it.                                         *)
(*                                                                         *)
(* `Design` names how a stale lock is taken over:                          *)
(*   "kit"       - the design above;                                       *)
(*   "staleOnly" - the build log's: the clearer under the mutex removes    *)
(*                 the file while it is stale, whatever nonce it holds;    *)
(*   "rename" - no mutex: the call moves the lock to a name of its own,    *)
(*              reads the moved file and goes on only while it is still    *)
(*              the stale one; otherwise it links it back, which fails     *)
(*              when another call took the lock in between.                *)
(*                                                                         *)
(* Promise: Exclusive (at most one live call holds the lock at a time).    *)
(* "kit" and "staleOnly" keep it (SyncLock.cfg, SyncLockStaleOnly.cfg);    *)
(* "rename" breaks it (SyncLockRename.cfg):                                *)
(* two calls see the same stale lock, the first moves it aside, removes    *)
(* it and takes the lock, the second then moves the first's fresh lock,    *)
(* finds it is not the stale one, and before it links it back a third     *)
(* call takes the lock.                                                    *)
(*                                                                         *)
(* Left out: the sync itself and how long each step takes, a nonce two     *)
(* calls draw alike, and a live call held past the stale age (a hook       *)
(* stopped for a minute), which the stale age is chosen to rule out.       *)
(***************************************************************************)
EXTENDS Naturals, FiniteSets, TLC

CONSTANTS
  Calls,     \* the calls of `codegraph_explore` from one worktree
  MaxKills,  \* how many calls may be killed
  Design     \* "kit", "staleOnly" or "rename"

None == "none"

(* The nonce of a call that died before the model starts, whose lock may   *)
(* be left behind.                                                         *)
Ghost == "ghost"

Holders == Calls \cup {Ghost}

VARIABLES
  lock,      \* the nonce the lock's path holds, or None
  clearing,  \* the call holding the clearing mutex, or None
  moved,     \* for "rename": the nonce each call moved aside, or None
  pc,        \* each call's step
  seen,      \* the nonce a call read from a held lock, or None
  owns,      \* whether a call's release read its own nonce
  alive,     \* whether each call's process lives
  kills      \* how many calls were killed

vars == <<lock, clearing, moved, pc, seen, owns, alive, kills>>

Steps == {"claim", "check", "clear", "recheck", "unmutex", "rename", "verify", "restore", "reclaim",
          "hold", "read", "remove", "done"}

TypeOK ==
  /\ lock \in Holders \cup {None}
  /\ clearing \in Calls \cup {None}
  /\ moved \in [Calls -> Holders \cup {None}]
  /\ pc \in [Calls -> Steps]
  /\ seen \in [Calls -> Holders \cup {None}]
  /\ owns \in [Calls -> BOOLEAN]
  /\ alive \in [Calls -> BOOLEAN]
  /\ kills \in 0..MaxKills

(* Whether the holder of a nonce is dead, and so its lock stale.           *)
Dead(n) == n = Ghost \/ (n \in Calls /\ ~alive[n])

Live(c) == alive[c] /\ pc[c] # "done"

Init ==
  /\ lock \in {None, Ghost}
  /\ clearing = None
  /\ moved = [c \in Calls |-> None]
  /\ pc = [c \in Calls |-> "claim"]
  /\ seen = [c \in Calls |-> None]
  /\ owns = [c \in Calls |-> FALSE]
  /\ alive = [c \in Calls |-> TRUE]
  /\ kills = 0

Goto(c, step) == pc' = [pc EXCEPT ![c] = step]

(* `claimLock`: link the nonce's file to the lock's path; it fails while    *)
(* the lock exists, and the call reads the nonce the lock holds instead.   *)
Claim(c) ==
  /\ Live(c) /\ pc[c] = "claim"
  /\ IF lock = None
       THEN /\ lock' = c /\ Goto(c, "hold") /\ seen' = seen
       ELSE /\ seen' = [seen EXCEPT ![c] = lock] /\ Goto(c, "check") /\ lock' = lock
  /\ UNCHANGED <<clearing, moved, owns, alive, kills>>

(* The lock's age: a call skips the sync behind a lock that is not stale.  *)
Check(c) ==
  /\ Live(c) /\ pc[c] = "check"
  /\ Goto(c, IF Dead(seen[c]) THEN (IF Design = "rename" THEN "rename" ELSE "clear") ELSE "done")
  /\ UNCHANGED <<lock, clearing, moved, seen, owns, alive, kills>>

(* "kit": take the mutex (`mkdir`); a call that cannot skips the sync.     *)
Clear(c) ==
  /\ Live(c) /\ pc[c] = "clear"
  /\ IF clearing = None
       THEN /\ clearing' = c /\ Goto(c, "recheck")
       ELSE /\ Goto(c, "done") /\ clearing' = clearing
  /\ UNCHANGED <<lock, moved, seen, owns, alive, kills>>

(* Under the mutex: remove the lock only while it still holds the stale    *)
(* nonce ("staleOnly": while it is stale). No claim (the lock exists),     *)
(* release (its holder is dead) or other clearer (the mutex) can change it *)
(* between the read and the removal, so the two are one step here.         *)
StillStale(c) ==
  IF Design = "staleOnly" THEN lock # None /\ Dead(lock) ELSE lock = seen[c] /\ Dead(seen[c])

Recheck(c) ==
  /\ Live(c) /\ pc[c] = "recheck"
  /\ lock' = IF StillStale(c) THEN None ELSE lock
  /\ Goto(c, "unmutex")
  /\ UNCHANGED <<clearing, moved, seen, owns, alive, kills>>

Unmutex(c) ==
  /\ Live(c) /\ pc[c] = "unmutex"
  /\ clearing' = None /\ Goto(c, "reclaim")
  /\ UNCHANGED <<lock, moved, seen, owns, alive, kills>>

(* A mutex whose clearer died is broken by a call that finds it.           *)
BreakMutex(c) ==
  /\ Live(c) /\ pc[c] = "clear"
  /\ clearing # None /\ ~alive[clearing]
  /\ clearing' = None
  /\ UNCHANGED <<lock, moved, pc, seen, owns, alive, kills>>

(* "rename": move whatever the lock's path holds to the call's own name.   *)
Rename(c) ==
  /\ Live(c) /\ pc[c] = "rename"
  /\ IF lock = None
       THEN /\ Goto(c, "reclaim") /\ UNCHANGED <<lock, moved>>
       ELSE /\ moved' = [moved EXCEPT ![c] = lock] /\ lock' = None /\ Goto(c, "verify")
  /\ UNCHANGED <<clearing, seen, owns, alive, kills>>

(* Read the moved file: the stale one is removed; another is linked back,  *)
(* which fails when the lock's path is taken again.                        *)
Verify(c) ==
  /\ Live(c) /\ pc[c] = "verify"
  /\ IF moved[c] = seen[c]
       THEN /\ moved' = [moved EXCEPT ![c] = None] /\ Goto(c, "reclaim")
       ELSE /\ Goto(c, "restore") /\ moved' = moved
  /\ UNCHANGED <<lock, clearing, seen, owns, alive, kills>>

Restore(c) ==
  /\ Live(c) /\ pc[c] = "restore"
  /\ lock' = IF lock = None THEN moved[c] ELSE lock
  /\ moved' = [moved EXCEPT ![c] = None]
  /\ Goto(c, "done")
  /\ UNCHANGED <<clearing, seen, owns, alive, kills>>

(* Try to take the lock once more after clearing it.                       *)
Reclaim(c) ==
  /\ Live(c) /\ pc[c] = "reclaim"
  /\ IF lock = None
       THEN /\ lock' = c /\ Goto(c, "hold")
       ELSE /\ Goto(c, "done") /\ lock' = lock
  /\ UNCHANGED <<clearing, moved, seen, owns, alive, kills>>

(* The sync ends, or the deadline stops it; either way the call releases.  *)
Finish(c) ==
  /\ Live(c) /\ pc[c] = "hold"
  /\ Goto(c, "read")
  /\ UNCHANGED <<lock, clearing, moved, seen, owns, alive, kills>>

(* `releaseLock`: read the nonce, then remove the lock if it is the call's. *)
ReleaseRead(c) ==
  /\ Live(c) /\ pc[c] = "read"
  /\ owns' = [owns EXCEPT ![c] = (lock = c)]
  /\ Goto(c, "remove")
  /\ UNCHANGED <<lock, clearing, moved, seen, alive, kills>>

ReleaseRemove(c) ==
  /\ Live(c) /\ pc[c] = "remove"
  /\ lock' = IF owns[c] THEN None ELSE lock
  /\ Goto(c, "done")
  /\ UNCHANGED <<clearing, moved, seen, owns, alive, kills>>

(* A call is killed: no finalizer runs, and what it holds stays.           *)
Kill(c) ==
  /\ Live(c) /\ kills < MaxKills
  /\ alive' = [alive EXCEPT ![c] = FALSE]
  /\ kills' = kills + 1
  /\ UNCHANGED <<lock, clearing, moved, pc, seen, owns>>

Next ==
  \E c \in Calls :
    Claim(c) \/ Check(c) \/ Clear(c) \/ Recheck(c) \/ Unmutex(c) \/ BreakMutex(c)
    \/ Rename(c) \/ Verify(c) \/ Restore(c) \/ Reclaim(c)
    \/ Finish(c) \/ ReleaseRead(c) \/ ReleaseRemove(c) \/ Kill(c)

Spec == Init /\ [][Next]_vars

(* A call holds the lock from taking it until its release removes it.      *)
Holding(c) == alive[c] /\ pc[c] \in {"hold", "read", "remove"}

(* At most one live call holds the lock at a time.                         *)
Exclusive ==
  \A c1, c2 \in Calls : (c1 # c2 /\ Holding(c1)) => ~Holding(c2)

=============================================================================
