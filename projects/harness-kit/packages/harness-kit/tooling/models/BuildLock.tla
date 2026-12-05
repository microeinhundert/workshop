------------------------------ MODULE BuildLock ------------------------------
(***************************************************************************)
(* The build lock of `dist/` after the fix of the audit of commit          *)
(* 5034ca6d0 (tooling/pack/build-lock.ts, build-lock-guard.ts,             *)
(* build-lock-owner.ts, staged-build.ts); BuildLockCurrent.tla is the      *)
(* protocol before it.                                                     *)
(*                                                                         *)
(* The lock is the folder `dist.lock`, created atomically: the owner       *)
(* record is written into a folder of its own beside it, which is then     *)
(* renamed to `dist.lock` (`tryLock`). A rename onto a folder that has     *)
(* files in it fails; so a lock folder is never seen without its record.   *)
(* A folder with a record that cannot be read or judged (an unreadable     *)
(* file, a record of another host or boot) is the `Orphan`: stale only by  *)
(* age, never otherwise.                                                    *)
(*                                                                         *)
(* No one removes or rewrites `dist.lock` in place (a rename onto a folder *)
(* that is being emptied would replace it): the folder is moved aside, and  *)
(* only while its remover holds the guard `dist.lock.takeover` (a folder,   *)
(* `guard`; `takeGuard` in build-lock-guard.ts). A take-over (`takeOver`), *)
(* a release (`releaseLock`) and the build's adoption of the record        *)
(* (`adoptLock`) run under the guard, so while one of them looks at the    *)
(* lock no other can change it, and the lock it judged is the lock it     *)
(* moves. A take-over first looks without the guard (`TkLook`), so that a  *)
(* run waiting on a live lock never touches it; without that look, runs    *)
(* that poll starve a release of the guard (the liveness check found it). A *)
(* guard older than GUARD_STALE_AGE was left by a killed run: the model     *)
(* takes that as its holder being gone (`BreakGuard`, one step: it assumes  *)
(* that no run is stopped between looking at a guard and removing it for   *)
(* longer than a guard may live).                                          *)
(*                                                                         *)
(* A lock names a run by its token (`by`) and the process that holds it   *)
(* (`who`: the run itself, "p", or the build it spawned, "c"). The build    *)
(* checks the token and rewrites `who` to itself, under the guard, as its  *)
(* first step; the run that spawned it may be killed at any time after.    *)
(* A lock is stale when the process it names is gone; an `Orphan` when it   *)
(* has aged (the model lets `Age` happen at any time, which allows more     *)
(* orders than the clock does; it never ages the lock of a live run, as a   *)
(* build takes less than ten minutes). With `AgeLive` it does. Age is the  *)
(* only judge of a lock that names no process; a heartbeat that kept a live *)
(* lock fresh would judge a stopped run (SIGSTOP, a laptop asleep) dead, so *)
(* the design has none.                                                     *)
(*                                                                         *)
(* Every holder checks its token again just before the swap (`recheck`).   *)
(* Any process is killed (SIGKILL) at any step, up to `MaxKills` of them.  *)
(*                                                                         *)
(* Promises:                                                               *)
(*   - Mutex: at most one live process in the swap of `dist/`;             *)
(*   - SwapperOwnsLock: the process in the swap is the one the lock names; *)
(*   - Progress: every live run ends (releases, or fails) - no lock leaks  *)
(*     for ever; checked in BuildLockLive.cfg.                             *)
(*                                                                         *)
(* Configurations (each of three runs, the first two of which may spawn a *)
(* build):                                                                 *)
(*   BuildLock.cfg           keeps Mutex and SwapperOwnsLock;              *)
(*   BuildLockLive.cfg       adds Progress under weak fairness;            *)
(*   BuildLockNoGuard.cfg    `UseGuard` FALSE: take-over, release and      *)
(*                           adoption without the guard break Mutex: a     *)
(*                           take-over judges the lock of a killed parent  *)
(*                           stale, the build adopts it, the take-over     *)
(*                           moves it all the same (finding A's family);   *)
(*   BuildLockNoAdopt.cfg    `ChildAdopts` FALSE: the build keeps its      *)
(*                           parent's record; the parent is killed, the    *)
(*                           lock reads stale and is taken over under the  *)
(*                           running build (finding E);                    *)
(*   BuildLockAgeLive.cfg    `AgeLive` TRUE: the age rule of the old lock  *)
(*                           takes a live run's lock (finding C).          *)
(*                                                                         *)
(* Run: npx everystate -config "$PWD/BuildLock.cfg" "$PWD/BuildLock.tla"   *)
(* from this folder (tests/tooling/pack/build-lock.model.test.ts runs all  *)
(* configurations). Confirmed against the code at the commit that adds it. *)
(* Left out: the staging folders and the swap's renames (one step), the    *)
(* poll and the 11 minute timeout (a run that gives up is a killed run to  *)
(* the others), a lock whose owner record is unreadable or of another host *)
(* but whose owner builds on for ten minutes (the age rule would take it), *)
(* pid reuse (a lock whose number another process took reads as held until *)
(* it is removed by hand or the timeout), a process whose probe is refused *)
(* for want of permission (counted as alive), a guard break that races,    *)
(* and a lock folder that holds nothing (an older version's: the rename    *)
(* replaces it).                                                           *)
(***************************************************************************)
EXTENDS Naturals, FiniteSets, TLC

CONSTANTS
  Runners,       \* the runs that want the lock
  Spawners,      \* the runs that build in a process they spawn (`runBuild`)
  Ghost,         \* a killed run that left a lock or a guard behind
  None,          \* nothing at the path
  Orphan,        \* a lock folder whose record says nothing about a process
  UseGuard,      \* whether take-over, release and adoption run under the guard
  ChildAdopts,   \* whether the spawned build rewrites the record to its own process
  AgeLive,       \* whether the age rule takes the lock of a live process too
  MaxKills       \* how many processes may be killed

VARIABLES
  lock,    \* None, Orphan, or [by, who]: the folder at `dist.lock`
  guard,   \* None, Ghost, or the process holding `dist.lock.takeover`
  aged,    \* whether the Orphan is ten minutes old
  alive,   \* per process: whether it lives
  pc,      \* per process: where it is
  kills

Roles == {"p", "c"}
Procs == Runners \X Roles

vars == <<lock, guard, aged, alive, pc, kills>>

Rec(by, who) == [by |-> by, who |-> who]

IsRec(l) == l # None /\ l # Orphan

Alive(by, who) == IF by = Ghost THEN FALSE ELSE alive[<<by, who>>]

GuardGone(g) == IF g = Ghost THEN TRUE ELSE ~alive[g]

\* `inspect`: stale where the process the record names is gone, or an Orphan that has aged.
Stale(l) ==
  IF l = Orphan THEN aged
  ELSE ~Alive(l.by, l.who) \/ (AgeLive /\ aged)

CanGuard == IF UseGuard THEN guard = None ELSE TRUE
SetGuard(p) == IF UseGuard THEN guard' = p ELSE UNCHANGED guard
ClearGuard == IF UseGuard THEN guard' = None ELSE UNCHANGED guard

Init ==
  /\ lock \in {None, Orphan, Rec(Ghost, "p")}
  /\ guard \in {None, Ghost}
  /\ aged = FALSE
  /\ alive = [p \in Procs |-> TRUE]
  /\ pc = [p \in Procs |-> IF p[2] = "p" THEN "new" ELSE "off"]
  /\ kills = 0

(* The run (role "p"; the build it runs in itself when it does not spawn one). *)

\* tryLock: the rename of the folder with the record onto `dist.lock`; fails while it holds one.
Create(p) ==
  /\ pc[p] = "new"
  /\ IF lock = None
       THEN /\ lock' = Rec(p[1], "p")
            /\ pc' = [pc EXCEPT ![p] = "held"]
       ELSE /\ pc' = [pc EXCEPT ![p] = "tkLook"]
            /\ UNCHANGED lock
  /\ UNCHANGED <<guard, aged, alive, kills>>

\* takeOver: a first look at the lock, with no guard, so that a run waiting on a live lock never touches the guard.
TkLook(p) ==
  /\ pc[p] = "tkLook"
  /\ pc' = [pc EXCEPT ![p] = IF lock # None /\ Stale(lock) THEN "tkGuard" ELSE "new"]
  /\ UNCHANGED <<lock, guard, aged, alive, kills>>

\* takeOver: creates the guard; fails while another holds it.
TkGuard(p) ==
  /\ pc[p] = "tkGuard"
  /\ IF CanGuard
       THEN /\ SetGuard(p)
            /\ pc' = [pc EXCEPT ![p] = "tkJudge"]
       ELSE /\ pc' = [pc EXCEPT ![p] = "new"]
            /\ UNCHANGED guard
  /\ UNCHANGED <<lock, aged, alive, kills>>

\* takeOver: `inspect`.
TkJudge(p) ==
  /\ pc[p] = "tkJudge"
  /\ pc' = [pc EXCEPT ![p] = IF lock # None /\ Stale(lock) THEN "tkMove" ELSE "tkUnguard"]
  /\ UNCHANGED <<lock, guard, aged, alive, kills>>

\* takeOver: `moveAside` (a rename of whatever is at the path), then the removal of the folder moved.
TkMove(p) ==
  /\ pc[p] = "tkMove"
  /\ lock' = None
  /\ aged' = FALSE
  /\ pc' = [pc EXCEPT ![p] = "tkUnguard"]
  /\ UNCHANGED <<guard, alive, kills>>

\* takeOver: removes the guard.
TkUnguard(p) ==
  /\ pc[p] = "tkUnguard"
  /\ ClearGuard
  /\ pc' = [pc EXCEPT ![p] = "new"]
  /\ UNCHANGED <<lock, aged, alive, kills>>

\* The run holds the lock: it builds in itself, or spawns the build (`runBuild`).
Direct(p) ==
  /\ pc[p] = "held"
  /\ pc' = [pc EXCEPT ![p] = "recheck"]
  /\ UNCHANGED <<lock, guard, aged, alive, kills>>

Spawn(p) ==
  /\ pc[p] = "held"
  /\ p[1] \in Spawners
  /\ pc' = [pc EXCEPT ![p] = "waitChild", ![<<p[1], "c">>] = "adGuard"]
  /\ UNCHANGED <<lock, guard, aged, alive, kills>>

\* The check of the token just before the swap; a run that lost its lock fails and swaps nothing.
Recheck(p) ==
  /\ pc[p] = "recheck"
  /\ pc' = [pc EXCEPT ![p] = IF IsRec(lock) /\ lock.by = p[1] THEN "swap" ELSE "failed"]
  /\ UNCHANGED <<lock, guard, aged, alive, kills>>

\* `swapIn` ends.
EndSwap(p) ==
  /\ pc[p] = "swap"
  /\ pc' = [pc EXCEPT ![p] = IF p[2] = "p" THEN "relGuard" ELSE "exited"]
  /\ alive' = IF p[2] = "p" THEN alive ELSE [alive EXCEPT ![p] = FALSE]  \* the build's process ends
  /\ UNCHANGED <<lock, guard, aged, kills>>

\* The run waits for its build to end (or die), then releases.
WaitChild(p) ==
  /\ pc[p] = "waitChild"
  /\ \/ pc[<<p[1], "c">>] \in {"exited", "failed"}
     \/ ~alive[<<p[1], "c">>]
  /\ pc' = [pc EXCEPT ![p] = "relGuard"]
  /\ UNCHANGED <<lock, guard, aged, alive, kills>>

\* The failed run releases as well (the scope's finalizer).
Fail(p) ==
  /\ pc[p] = "failed"
  /\ p[2] = "p"
  /\ pc' = [pc EXCEPT ![p] = "relGuard"]
  /\ UNCHANGED <<lock, guard, aged, alive, kills>>

\* releaseLock: creates the guard.
RelGuard(p) ==
  /\ pc[p] = "relGuard"
  /\ CanGuard
  /\ SetGuard(p)
  /\ pc' = [pc EXCEPT ![p] = "relRemove"]
  /\ UNCHANGED <<lock, aged, alive, kills>>

\* releaseLock: moves the folder aside while it names the run's token.
RelRemove(p) ==
  /\ pc[p] = "relRemove"
  /\ IF IsRec(lock) /\ lock.by = p[1]
       THEN /\ lock' = None
            /\ aged' = FALSE
       ELSE UNCHANGED <<lock, aged>>
  /\ pc' = [pc EXCEPT ![p] = "relUnguard"]
  /\ UNCHANGED <<guard, alive, kills>>

RelUnguard(p) ==
  /\ pc[p] = "relUnguard"
  /\ ClearGuard
  /\ pc' = [pc EXCEPT ![p] = "done"]
  /\ UNCHANGED <<lock, aged, alive, kills>>

(* The build the run spawned (role "c"). *)

\* adoptLock: the build creates the guard.
AdGuard(p) ==
  /\ pc[p] = "adGuard"
  /\ CanGuard
  /\ SetGuard(p)
  /\ pc' = [pc EXCEPT ![p] = "adWrite"]
  /\ UNCHANGED <<lock, aged, alive, kills>>

\* adoptLock: while the lock names the parent's token, rewrites the record's process to the build's own.
AdWrite(p) ==
  /\ pc[p] = "adWrite"
  /\ IF IsRec(lock) /\ lock.by = p[1]
       THEN /\ lock' = IF ChildAdopts THEN Rec(p[1], "c") ELSE lock
            /\ pc' = [pc EXCEPT ![p] = "adUnguard"]
       ELSE /\ pc' = [pc EXCEPT ![p] = "adUnguardFail"]
            /\ UNCHANGED lock
  /\ UNCHANGED <<guard, aged, alive, kills>>

AdUnguard(p) ==
  /\ pc[p] \in {"adUnguard", "adUnguardFail"}
  /\ ClearGuard
  /\ pc' = [pc EXCEPT ![p] = IF pc[p] = "adUnguard" THEN "recheck" ELSE "failed"]
  /\ UNCHANGED <<lock, aged, alive, kills>>

(* The environment. *)

\* The Orphan turns ten minutes old; with AgeLive, the lock of a live process too.
Age ==
  /\ ~aged
  /\ \/ lock = Orphan
     \/ AgeLive /\ IsRec(lock)
  /\ aged' = TRUE
  /\ UNCHANGED <<lock, guard, alive, pc, kills>>

\* A guard whose process is gone is broken (one step: see the assumption above).
BreakGuard ==
  /\ UseGuard
  /\ guard # None
  /\ GuardGone(guard)
  /\ guard' = None
  /\ UNCHANGED <<lock, aged, alive, pc, kills>>

\* A process is killed at any step.
Kill(p) ==
  /\ alive[p]
  /\ pc[p] \notin {"off", "done", "exited"}
  /\ kills < MaxKills
  /\ alive' = [alive EXCEPT ![p] = FALSE]
  /\ kills' = kills + 1
  /\ UNCHANGED <<lock, guard, aged, pc>>

Step(p) ==
  \/ Create(p) \/ TkLook(p) \/ TkGuard(p) \/ TkJudge(p) \/ TkMove(p) \/ TkUnguard(p)
  \/ Direct(p) \/ Spawn(p) \/ Recheck(p) \/ EndSwap(p) \/ WaitChild(p) \/ Fail(p)
  \/ RelGuard(p) \/ RelRemove(p) \/ RelUnguard(p)
  \/ AdGuard(p) \/ AdWrite(p) \/ AdUnguard(p)

\* A process that is gone takes no step.
Live(p) == alive[p] /\ Step(p)

Next ==
  \/ Age
  \/ BreakGuard
  \/ \E p \in Procs : Live(p) \/ Kill(p)

Fairness ==
  /\ \A p \in Procs : WF_vars(Live(p))
  /\ WF_vars(Age)
  /\ WF_vars(BreakGuard)

Spec == Init /\ [][Next]_vars

LiveSpec == Spec /\ Fairness

TypeOK ==
  /\ alive \in [Procs -> BOOLEAN]
  /\ kills \in 0..MaxKills

Swapping == {p \in Procs : pc[p] = "swap" /\ alive[p]}

Mutex == Cardinality(Swapping) <= 1

SwapperOwnsLock == \A p \in Swapping : lock = Rec(p[1], p[2])

\* A run that lives ends: it releases (or fails); no lock, guard or wait is left to leak for ever.
Progress ==
  \A r \in Runners :
    alive[<<r, "p">>] ~> (~alive[<<r, "p">>] \/ pc[<<r, "p">>] = "done")

=============================================================================
