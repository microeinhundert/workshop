---------------------------- MODULE BuildLockCurrent ----------------------------
(***************************************************************************)
(* The build lock of commit 5034ca6d0, as it was before the fix (#1297,    *)
(* #1298, #1323; tooling/pack/build-lock.ts): `tryLock` (mkdir `dist.lock`, *)
(* then write its owner record), `takeOver` (inspect, `moveAside`,          *)
(* `isSameLock`, `settle`), `releaseLock`. Kept to show that the checker    *)
(* finds the races the audit named; BuildLock.tla is the fixed protocol.    *)
(*                                                                         *)
(* A run is killed (SIGKILL) at any step. A lock folder is a record of      *)
(* its creator (`by`, which stands for its token and inode) and whether its *)
(* owner record is written yet (`full`). `Ghost` left a lock behind, its    *)
(* process gone.                                                            *)
(*                                                                         *)
(* A lock is stale when its owner process is gone, or (the age rule, :68-74)*)
(* with `AgeLive` also when it has been held for ten minutes, owner alive   *)
(* or not; a lock with no record is stale only by age. The model lets `Age` *)
(* happen at any time, which allows more orders than the clock does.        *)
(*                                                                         *)
(* Promise: Mutex (at most one run in the swap of `dist/`).                 *)
(*   - BuildLockCurrent.cfg (`AgeLive` FALSE) breaks it, finding A: two     *)
(*     runs inspect the stale lock L1 left by a killed run; B moves it aside*)
(*     and removes it, takes L2 and swaps; A, which inspected L1, moves the *)
(*     folder now at the path (L2) aside; C takes L3 and swaps beside B;    *)
(*     A's move back fails (ENOTEMPTY) and is only logged.                  *)
(*   - BuildLockCurrentAge.cfg (`AgeLive` TRUE) finds C: the lock of a run  *)
(*     that is building is judged stale after ten minutes and taken over.   *)
(*                                                                         *)
(* Run: npx everystate BuildLockCurrent.tla (exit 12 for the first).        *)
(***************************************************************************)
EXTENDS Naturals, FiniteSets, TLC

CONSTANTS
  Runners,   \* the runs that want the lock
  Ghost,     \* the killed run whose lock is left behind
  None,      \* no lock folder at the path
  AgeLive,   \* whether a lock ten minutes old is stale whatever its owner
  MaxKills   \* how many runs may be killed

VARIABLES
  lock,      \* None, or [by, full] : the folder at `dist.lock`
  aged,      \* whether the folder at the path is ten minutes old
  aside,     \* per run: the folder it moved aside (`taken`), or None
  seen,      \* per run: the folder it inspected, or None
  alive,     \* per run: whether it lives
  pc,        \* per run: where it is
  kills

vars == <<lock, aged, aside, seen, alive, pc, kills>>

Lock(by, full) == [by |-> by, full |-> full]

IsLock(l) == l # None

OwnerGone(l) == IF l.by = Ghost THEN TRUE ELSE ~alive[l.by]

\* inspect: stale by owner (`isOwnerGone`) or by age.
Stale(l) == IF l.full THEN OwnerGone(l) \/ (AgeLive /\ aged) ELSE aged

Init ==
  /\ lock \in {None, Lock(Ghost, TRUE)}
  /\ aged = FALSE
  /\ aside = [r \in Runners |-> None]
  /\ seen = [r \in Runners |-> None]
  /\ alive = [r \in Runners |-> TRUE]
  /\ pc = [r \in Runners |-> "start"]
  /\ kills = 0

\* tryLock, first step: `makeDirectory(lock)`.
Mkdir(r) ==
  /\ pc[r] = "start"
  /\ IF lock = None
       THEN /\ lock' = Lock(r, FALSE)
            /\ aged' = FALSE
            /\ pc' = [pc EXCEPT ![r] = "write"]
       ELSE /\ pc' = [pc EXCEPT ![r] = "inspect"]
            /\ UNCHANGED <<lock, aged>>
  /\ UNCHANGED <<aside, seen, alive, kills>>

\* tryLock, second step: `writeOwner`; fails where the folder at the path is not this run's.
Write(r) ==
  /\ pc[r] = "write"
  /\ IF lock # None /\ lock.by = r
       THEN /\ lock' = Lock(r, TRUE)
            /\ pc' = [pc EXCEPT ![r] = "swap"]
       ELSE /\ pc' = [pc EXCEPT ![r] = "start"]
            /\ UNCHANGED lock
  /\ UNCHANGED <<aged, aside, seen, alive, kills>>

\* takeOver: `inspect(lock)`.
Inspect(r) ==
  /\ pc[r] = "inspect"
  /\ IF lock # None /\ Stale(lock)
       THEN /\ seen' = [seen EXCEPT ![r] = lock]
            /\ pc' = [pc EXCEPT ![r] = "move"]
       ELSE /\ pc' = [pc EXCEPT ![r] = "start"]
            /\ UNCHANGED seen
  /\ UNCHANGED <<lock, aged, aside, alive, kills>>

\* takeOver: `moveAside`, a rename of whatever is at the path.
Move(r) ==
  /\ pc[r] = "move"
  /\ IF lock # None
       THEN /\ aside' = [aside EXCEPT ![r] = lock]
            /\ lock' = None
            /\ aged' = FALSE
            /\ pc' = [pc EXCEPT ![r] = "same"]
       ELSE /\ pc' = [pc EXCEPT ![r] = "start"]
            /\ UNCHANGED <<aside, lock, aged>>
  /\ UNCHANGED <<seen, alive, kills>>

\* takeOver: `isSameLock` (same token and inode as inspected), then `settle`'s remove.
Same(r) ==
  /\ pc[r] = "same"
  /\ IF aside[r].by = seen[r].by
       THEN /\ aside' = [aside EXCEPT ![r] = None]
            /\ pc' = [pc EXCEPT ![r] = "start"]
       ELSE pc' = [pc EXCEPT ![r] = "back"]
  /\ UNCHANGED <<lock, aged, seen, alive, kills>>
  /\ IF aside[r].by = seen[r].by THEN TRUE ELSE UNCHANGED aside

\* settle: the move back; a rename onto a folder with a record fails and is logged.
Back(r) ==
  /\ pc[r] = "back"
  /\ IF lock = None \/ ~lock.full
       THEN lock' = aside[r]
       ELSE UNCHANGED lock
  /\ aside' = [aside EXCEPT ![r] = None]
  /\ pc' = [pc EXCEPT ![r] = "start"]
  /\ UNCHANGED <<aged, seen, alive, kills>>

\* The swap of `dist/` (`swapIn`); `EndSwap` is its end.
EndSwap(r) ==
  /\ pc[r] = "swap"
  /\ pc' = [pc EXCEPT ![r] = "release"]
  /\ UNCHANGED <<lock, aged, aside, seen, alive, kills>>

\* releaseLock: removes the folder at the path while it names this run's token.
Release(r) ==
  /\ pc[r] = "release"
  /\ IF lock # None /\ lock.full /\ lock.by = r
       THEN lock' = None
       ELSE UNCHANGED lock
  /\ pc' = [pc EXCEPT ![r] = "done"]
  /\ UNCHANGED <<aged, aside, seen, alive, kills>>

\* The folder at the path turns ten minutes old; one whose creator lives and has written no record yet is a run
\* between two syscalls, which ten minutes never separate.
Age ==
  /\ lock # None
  /\ (lock.full \/ OwnerGone(lock))
  /\ ~aged
  /\ aged' = TRUE
  /\ UNCHANGED <<lock, aside, seen, alive, pc, kills>>

\* A run is killed at any step.
Kill(r) ==
  /\ alive[r]
  /\ pc[r] # "done"
  /\ kills < MaxKills
  /\ alive' = [alive EXCEPT ![r] = FALSE]
  /\ pc' = [pc EXCEPT ![r] = "done"]
  /\ kills' = kills + 1
  /\ UNCHANGED <<lock, aged, aside, seen>>

Next ==
  \/ Age
  \/ \E r \in Runners :
       \/ Mkdir(r) \/ Write(r) \/ Inspect(r) \/ Move(r) \/ Same(r) \/ Back(r)
       \/ EndSwap(r) \/ Release(r) \/ Kill(r)

Spec == Init /\ [][Next]_vars

TypeOK ==
  /\ pc \in [Runners -> {"start", "write", "inspect", "move", "same", "back", "swap", "release", "done"}]
  /\ alive \in [Runners -> BOOLEAN]

\* A run killed in the swap is not building any more.
Swapping == {r \in Runners : pc[r] = "swap" /\ alive[r]}

Mutex == Cardinality(Swapping) <= 1

=============================================================================
