------------------------------ MODULE BuildLock ------------------------------
(***************************************************************************)
(* The build lock of `dist/` (src/shared/lib/build-lock.ts,                *)
(* build-lock-guard.ts, build-lock-owner.ts, staged-build.ts,              *)
(* ensure-built.ts).                                                       *)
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
(* only while its remover holds the guard `dist.lock.takeover`. A take-over *)
(* (`takeOver`), a release (`releaseLock`) and the build's adoption of the  *)
(* record (`adoptLock`) run under the guard, so while one of them looks at  *)
(* the lock no other can change it, and the lock it judged is the lock it   *)
(* moves. A take-over first looks without the guard (`TkLook`), so that a   *)
(* run waiting on a live lock never touches it; without that look, runs     *)
(* that poll starve a release of the guard (the liveness check found it).   *)
(*                                                                         *)
(* The guard is a folder created like the lock: its owner record (host,     *)
(* process id, token) is written into a folder of its own, which is renamed *)
(* to `dist.lock.takeover` (`takeGuard`), and only the run whose token it   *)
(* names lets go of it (`dropGuard`). A run that finds it held breaks it    *)
(* only where its holder is gone (`breakGuard`: the process its record      *)
(* names does not live; a record that cannot be read or is of another host  *)
(* by age alone, ten seconds): a holder that stalls keeps its guard, however *)
(* old (`BreakByAge` is the mutant that breaks a guard by age alone,       *)
(* BuildLockStall.cfg). The break is steps, as the code is: the look that   *)
(* judges the holder (`BkLook`), a second look at the guard (`BkRelook`),   *)
(* the move of whatever is there aside (`BkMove`) and the check of what was *)
(* moved (`BkSettle`), which moves a guard that was not the one judged back *)
(* where its path is free (`VerifyBreak` FALSE, the mutant without it:      *)
(* BuildLockBreakRace.cfg, removes what a look found, however late).        *)
(*                                                                         *)
(* A lock names a run by its token (`by`) and the process that holds it    *)
(* (`who`: the run itself, "p", or the build it spawned, "c"). The build    *)
(* checks the token and rewrites `who` to itself, under the guard, as its   *)
(* first step; the run that spawned it may be killed at any time after.     *)
(* Where the lock names another token (or none) the build takes a lock of   *)
(* its own, with a token of its own and its own release (`tok`, `Releases`);*)
(* where the guard is never free (twenty seconds) it fails at once          *)
(* (`AdoptFails`; FALSE takes a lock of its own, which its parent, waiting  *)
(* for it, holds: BuildLockFallbackLive.cfg, a deadlock Progress finds).    *)
(* A release that never gets the guard gives up and logs a warning: the     *)
(* lock stays, named by the process, which ends soon (`GiveUp` ends it).    *)
(* The model keeps no clock for that wait: a run may give up as soon as it  *)
(* finds the guard held, which allows more orders than any clock does, so   *)
(* the promises hold whatever clock measures the wait, as long as it ends.  *)
(* That it is not cut short (`forAtMost` counts the time that goes by, not  *)
(* the time of day) is a test's to hold (build-lock.guard.test.ts).         *)
(* A lock is stale when the process it names is gone; an `Orphan` when it   *)
(* has aged (the model lets `Age` happen at any time, which allows more     *)
(* orders than the clock does; it never ages the lock of a live run, as a   *)
(* build takes less than ten minutes). With `AgeLive` it does. Age is the   *)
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
(*   - Progress: every live run ends (releases, gives up, or fails) - no    *)
(*     lock leaks for ever; checked in BuildLockLive.cfg.                  *)
(*                                                                         *)
(* Configurations (each of three runs, the first two of which may spawn a *)
(* build):                                                                 *)
(*   BuildLock.cfg           keeps Mutex and SwapperOwnsLock;              *)
(*   BuildLockLive.cfg       adds Progress under weak fairness;            *)
(*   BuildLockNoGuard.cfg    `UseGuard` FALSE: take-over, release and      *)
(*                           adoption without the guard break Mutex: a     *)
(*                           take-over judges the lock of a killed parent  *)
(*                           stale, the build adopts it, the take-over     *)
(*                           moves it all the same;                         *)
(*   BuildLockNoAdopt.cfg    `ChildAdopts` FALSE: the build keeps its      *)
(*                           parent's record; the parent is killed, the    *)
(*                           lock reads stale and is taken over under the  *)
(*                           running build;                                *)
(*   BuildLockAgeLive.cfg    `AgeLive` TRUE: an age rule on the lock      *)
(*                           takes a live run's lock;                      *)
(*   BuildLockStall.cfg      `BreakByAge` TRUE: a guard is broken by age   *)
(*                           whoever holds it; a stalled holder is         *)
(*                           displaced and two swaps run;                  *)
(*   BuildLockBreakRace.cfg  `VerifyBreak` FALSE: a break removes the guard *)
(*                           it looked at, though another run took it in   *)
(*                           between;                                      *)
(*   BuildLockFallbackLive.cfg `AdoptFails` FALSE: a build that never got   *)
(*                           the guard waits for its parent's lock, which  *)
(*                           its parent holds while it waits.              *)
(*   BuildLock.cfg, BuildLockLive.cfg: `SockMutex` TRUE, `AtomicMove`       *)
(*                           FALSE: the protocol as built where the socket  *)
(*                           mutex is available, the break in steps;        *)
(*   BuildLockNoSocket.cfg   `SockMutex` FALSE, `AtomicMove` TRUE: the      *)
(*                           fallback where it is not, with the residual    *)
(*                           assumption below;                              *)
(*   BuildLockBreakGap.cfg   `SockMutex` and `AtomicMove` FALSE: the residual *)
(*                           below, open: a breaker stopped between its     *)
(*                           second look and its move displaces a live      *)
(*                           holder;                                        *)
(*   BuildLockMixedSocket.cfg `SockMutex` TRUE, `AtomicMove` FALSE, `Bare`  *)
(*                           {r3}: one run that never binds the socket      *)
(*                           beside runs that do: the residual again, as    *)
(*                           the bare run's break is not excluded by the    *)
(*                           others' socket.                                *)
(*                                                                          *)
(* Run: npx everystate path/to/BuildLock.tla (from the repository root or   *)
(* the package; the path needs a folder in it, and the configuration is the *)
(* `.cfg` beside it; any other configuration needs `-config` with an        *)
(* absolute path). tests/shared/lib/build-lock.model.test.ts runs all       *)
(* configurations.                                                          *)
(*                                                                          *)
(* Left out: the staging folders and the swap's renames (one step), the    *)
(* poll and the 11 minute timeout (a run that gives up is a killed run to  *)
(* the others), a lock whose owner record is unreadable or of another host *)
(* but whose owner builds on for ten minutes (the age rule would take it), *)
(* pid reuse (a lock or a guard whose number another process took reads as *)
(* held until it is removed by hand or the timeout), a process whose probe  *)
(* is refused for want of permission (counted as alive), a lock folder that *)
(* holds nothing (an older version's: the rename replaces it; the same goes *)
(* for a guard folder that holds nothing), and the holder's own removal of  *)
(* its guard (`dropGuard`, one step: only a break that displaced it can     *)
(* race with it).                                                          *)
(*                                                                         *)
(* The socket mutex (`SockMutex`, build-lock-socket.ts): a run              *)
(* takes the guard, or breaks one, only while it holds an abstract unix-    *)
(* domain socket it bound by a name of the checkout (Linux). The system     *)
(* releases the socket the moment its holder dies, so the mutex is never    *)
(* judged by inspection. A breaker holds it from its first look to the end  *)
(* of its break, so no run takes the path of the guard in the window        *)
(* between its second look and its move: the model checks the break as      *)
(* separate steps (`AtomicMove` FALSE) with Mutex and SwapperOwnsLock       *)
(* holding. A holder of the guard itself holds the socket only while it     *)
(* takes the guard, not while it holds it; a guard whose holder lives is    *)
(* never broken.                                                            *)
(*                                                                          *)
(* The residual assumption, where the socket mutex is not available (a      *)
(* system with no abstract sockets, a refused bind): a break looks at the   *)
(* guard a second time and then moves it aside, two calls, and mkdir and    *)
(* rename give no compare-and-remove. A run stopped between them for as     *)
(* long as it takes another run to take the guard it judged gone displaces  *)
(* that run guard: the guard is moved back where its path is free           *)
(* (`BkSettle`), but a third run may take the path in between, and then two *)
(* runs hold a guard (BuildLockBreakGap.cfg). BuildLockNoSocket.cfg checks  *)
(* the protocol with the second look and the move as one step               *)
(* (`AtomicMove`): the assumption there is that no run is stopped between   *)
(* those two calls for that long (a window of one system call). Where       *)
(* processes of several network namespaces share a checkout (a              *)
(* devcontainer), the socket excludes only those of one namespace, so the   *)
(* assumption holds across them. The mix is the same residual: a run that   *)
(* never binds the socket (a refused bind, a run of an older version)       *)
(* beside runs that do is excluded by none of them, nor does it exclude     *)
(* them, so the socket protects only among the runs that bind it            *)
(* (BuildLockMixedSocket.cfg: `Bare` names the runs without it).            *)
(*                                                                          *)
(* The steps follow build-lock-guard.ts: `takeGuard`,                       *)
(* `breakGuard`, `removeGuardNaming` and `dropGuard`.                      *)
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
  BreakByAge,    \* whether a guard is broken by its age alone, its holder alive or not
  VerifyBreak,   \* whether a break looks again before it moves a guard, and checks what it moved
  AtomicMove,    \* whether a break's second look and its move are one step (the assumption of the header)
  SockMutex,     \* whether a run takes or breaks the guard only while it holds the socket mutex
  Bare,          \* the runs that never bind the socket (a refused bind, an older version), beside those that do
  AdoptFails,    \* whether a build that never got the guard fails (else it takes a lock of its own)
  MaxKills       \* how many processes may be killed

VARIABLES
  lock,    \* None, Orphan, or [by, who]: the folder at `dist.lock`; `by` is a token, `who` a process
  guard,   \* None, Ghost, or the process holding `dist.lock.takeover`
  aged,    \* whether the Orphan is ten minutes old
  alive,   \* per process: whether it lives
  pc,      \* per process: where it is
  kills,
  tok,     \* per process: the token it takes the lock by (the run's, or its own after a fallback)
  bk       \* per process: where it is in the break of a guard it found held

Roles == {"p", "c"}
Procs == Runners \X Roles

vars == <<lock, guard, aged, alive, pc, kills, tok, bk>>

Rec(by, who) == [by |-> by, who |-> who]

IsRec(l) == l # None /\ l # Orphan

Alive(l) == IF l.who = Ghost THEN FALSE ELSE alive[l.who]

\* A guard whose holder is gone: with BreakByAge, a guard that has aged, whoever holds it (a mutant).
GuardGone(g) == IF BreakByAge THEN TRUE ELSE IF g = Ghost THEN TRUE ELSE ~alive[g]

\* `inspect`: stale where the process the record names is gone, or an Orphan that has aged.
Stale(l) ==
  IF l = Orphan THEN aged
  ELSE ~Alive(l) \/ (AgeLive /\ aged)

\* The socket mutex (an abstract unix-domain socket bound by name, `build-lock-socket.ts`): a run that breaks a guard holds it
\* from its first look to the end of the break; a run that takes a free guard holds it for that one step. The system
\* releases it where its holder is killed, so a killed breaker blocks no one: nothing is judged by inspection.
UsesSock(p) == SockMutex /\ p[1] \notin Bare
SockFree(p) == ~UsesSock(p) \/ \A q \in Procs : ~(UsesSock(q) /\ alive[q] /\ bk[q].ph # "none")

CanGuard == IF UseGuard THEN guard = None ELSE TRUE
SetGuard(p) == IF UseGuard THEN guard' = p ELSE UNCHANGED guard

\* `dropGuard`: removes the guard only while it names the run's token.
ClearGuard(p) == IF UseGuard /\ guard = p THEN guard' = None ELSE UNCHANGED guard

\* A process that releases what it took: the run itself, and a build that fell back to a lock of its own.
Releases(p) == p[2] = "p" \/ tok[p] = p

Idle == [ph |-> "none", seen |-> None, held |-> None]

Init ==
  /\ lock \in {None, Orphan, Rec(Ghost, Ghost)}
  /\ guard \in {None, Ghost}
  /\ aged = FALSE
  /\ alive = [p \in Procs |-> TRUE]
  /\ pc = [p \in Procs |-> IF p[2] = "p" THEN "new" ELSE "off"]
  /\ kills = 0
  /\ tok = [p \in Procs |-> p[1]]
  /\ bk = [p \in Procs |-> Idle]

(* The run (role "p"; the build it runs in itself when it does not spawn one). *)

\* tryLock: the rename of the folder with the record onto `dist.lock`; fails while it holds one.
Create(p) ==
  /\ pc[p] = "new"
  /\ IF lock = None
       THEN /\ lock' = Rec(tok[p], p)
            /\ pc' = [pc EXCEPT ![p] = "held"]
       ELSE /\ pc' = [pc EXCEPT ![p] = "tkLook"]
            /\ UNCHANGED lock
  /\ UNCHANGED <<guard, aged, alive, kills, tok, bk>>

\* takeOver: a first look at the lock, with no guard, so that a run waiting on a live lock never touches the guard.
TkLook(p) ==
  /\ pc[p] = "tkLook"
  /\ pc' = [pc EXCEPT ![p] = IF lock # None /\ Stale(lock) THEN "tkGuard" ELSE "new"]
  /\ UNCHANGED <<lock, guard, aged, alive, kills, tok, bk>>

(* The guard is taken by `takeGuard` at the three places that need it       *)
(* (`tkGuard`, `relGuard`, `adGuard`). Where it is held the run breaks it   *)
(* if its holder is gone, in steps (`breakGuard`).                          *)

GuardPlaces == {"tkGuard", "relGuard", "adGuard"}

\* The step after the guard was taken.
Taken(pcValue) ==
  CASE pcValue = "tkGuard" -> "tkJudge"
    [] pcValue = "relGuard" -> "relRemove"
    [] pcValue = "adGuard" -> "adWrite"

\* Takes the guard where it is free; where it is held, starts the break.
GuardTry(p) ==
  /\ pc[p] \in GuardPlaces
  /\ bk[p].ph = "none"
  /\ SockFree(p)
  /\ IF CanGuard
       THEN /\ SetGuard(p)
            /\ pc' = [pc EXCEPT ![p] = Taken(pc[p])]
            /\ UNCHANGED bk
       ELSE /\ bk' = [bk EXCEPT ![p] = [Idle EXCEPT !.ph = "look"]]
            /\ UNCHANGED <<guard, pc>>
  /\ UNCHANGED <<lock, aged, alive, kills, tok>>

\* The break ends, or the guard was not worth breaking: the run goes on (`takeOver` goes back to waiting, the others try again).
Finish(p) ==
  /\ bk' = [bk EXCEPT ![p] = Idle]
  /\ pc' = [pc EXCEPT ![p] = IF pc[p] = "tkGuard" THEN "new" ELSE pc[p]]

\* `breakGuard`: the look that judges the holder gone.
BkLook(p) ==
  /\ pc[p] \in GuardPlaces
  /\ bk[p].ph = "look"
  /\ IF guard # None /\ GuardGone(guard)
       THEN /\ bk' = [bk EXCEPT ![p] = [Idle EXCEPT !.ph = "relook", !.seen = guard]]
            /\ UNCHANGED pc
       ELSE Finish(p)
  /\ UNCHANGED <<lock, guard, aged, alive, kills, tok>>

\* `removeGuardNaming`: the guard is read again; it goes on only while it is the one judged. With `AtomicMove` the second
\* look and the move are one step (the assumption the header states); without it a run may stop between them.
BkRelook(p) ==
  /\ pc[p] \in GuardPlaces
  /\ bk[p].ph = "relook"
  /\ IF AtomicMove /\ VerifyBreak
       THEN IF guard = bk[p].seen
              THEN /\ bk' = [bk EXCEPT ![p] = [@ EXCEPT !.ph = "settle", !.held = guard]]
                   /\ guard' = None
                   /\ UNCHANGED pc
              ELSE /\ Finish(p)
                   /\ UNCHANGED guard
       ELSE /\ IF ~VerifyBreak \/ guard = bk[p].seen
                 THEN /\ bk' = [bk EXCEPT ![p].ph = "move"]
                      /\ UNCHANGED pc
                 ELSE Finish(p)
            /\ UNCHANGED guard
  /\ UNCHANGED <<lock, aged, alive, kills, tok>>

\* The move aside (a rename of whatever is at the path).
BkMove(p) ==
  /\ pc[p] \in GuardPlaces
  /\ bk[p].ph = "move"
  /\ bk' = [bk EXCEPT ![p] = [@ EXCEPT !.ph = "settle", !.held = guard]]
  /\ guard' = None
  /\ UNCHANGED <<lock, aged, alive, pc, kills, tok>>

\* What was moved is removed where it is the guard judged, and moved back where it is not (a rename onto a path that is
\* free again; it fails where a run took the path in between, and the guard of the displaced holder is lost).
BkSettle(p) ==
  /\ pc[p] \in GuardPlaces
  /\ bk[p].ph = "settle"
  /\ IF VerifyBreak /\ bk[p].held # None /\ bk[p].held # bk[p].seen /\ guard = None
       THEN guard' = bk[p].held
       ELSE UNCHANGED guard
  /\ Finish(p)
  /\ UNCHANGED <<lock, aged, alive, kills, tok>>

\* takeOver: `inspect`.
TkJudge(p) ==
  /\ pc[p] = "tkJudge"
  /\ pc' = [pc EXCEPT ![p] = IF lock # None /\ Stale(lock) THEN "tkMove" ELSE "tkUnguard"]
  /\ UNCHANGED <<lock, guard, aged, alive, kills, tok, bk>>

\* takeOver: `moveAside` (a rename of whatever is at the path), then the removal of the folder moved.
TkMove(p) ==
  /\ pc[p] = "tkMove"
  /\ lock' = None
  /\ aged' = FALSE
  /\ pc' = [pc EXCEPT ![p] = "tkUnguard"]
  /\ UNCHANGED <<guard, alive, kills, tok, bk>>

\* takeOver: removes the guard.
TkUnguard(p) ==
  /\ pc[p] = "tkUnguard"
  /\ ClearGuard(p)
  /\ pc' = [pc EXCEPT ![p] = "new"]
  /\ UNCHANGED <<lock, aged, alive, kills, tok, bk>>

\* The run holds the lock: it builds in itself, or spawns the build (`runBuild`).
Direct(p) ==
  /\ pc[p] = "held"
  /\ pc' = [pc EXCEPT ![p] = "recheck"]
  /\ UNCHANGED <<lock, guard, aged, alive, kills, tok, bk>>

Spawn(p) ==
  /\ pc[p] = "held"
  /\ p[1] \in Spawners
  /\ pc' = [pc EXCEPT ![p] = "waitChild", ![<<p[1], "c">>] = "adGuard"]
  /\ UNCHANGED <<lock, guard, aged, alive, kills, tok, bk>>

\* The check of the token just before the swap; a run that lost its lock fails and swaps nothing.
Recheck(p) ==
  /\ pc[p] = "recheck"
  /\ pc' = [pc EXCEPT ![p] = IF IsRec(lock) /\ lock.by = tok[p] THEN "swap" ELSE "failed"]
  /\ UNCHANGED <<lock, guard, aged, alive, kills, tok, bk>>

\* `swapIn` ends.
EndSwap(p) ==
  /\ pc[p] = "swap"
  /\ pc' = [pc EXCEPT ![p] = IF Releases(p) THEN "relGuard" ELSE "exited"]
  /\ alive' = IF Releases(p) THEN alive ELSE [alive EXCEPT ![p] = FALSE]  \* the build's process ends
  /\ UNCHANGED <<lock, guard, aged, kills, tok, bk>>

\* The run waits for its build to end (or die), then releases.
WaitChild(p) ==
  /\ pc[p] = "waitChild"
  /\ \/ pc[<<p[1], "c">>] \in {"exited", "failed", "done"}
     \/ ~alive[<<p[1], "c">>]
  /\ pc' = [pc EXCEPT ![p] = "relGuard"]
  /\ UNCHANGED <<lock, guard, aged, alive, kills, tok, bk>>

\* The failed run releases as well (the scope's finalizer); a build that has no lock of its own has nothing to release.
Fail(p) ==
  /\ pc[p] = "failed"
  /\ Releases(p)
  /\ pc' = [pc EXCEPT ![p] = "relGuard"]
  /\ UNCHANGED <<lock, guard, aged, alive, kills, tok, bk>>

\* releaseLock, adoptLock: the wait for the guard ends after twenty seconds. A release gives up (it logs a warning, and the
\* lock stays, named by the process, which ends soon: the lock is stale then); a build fails (`PackFailed`), or, in the
\* mutant, takes a lock of its own.
GiveUp(p) ==
  /\ UseGuard
  /\ pc[p] \in {"relGuard", "adGuard"}
  /\ bk[p].ph = "none"
  /\ guard # None
  /\ IF pc[p] = "relGuard"
       THEN /\ pc' = [pc EXCEPT ![p] = "done"]
            /\ alive' = [alive EXCEPT ![p] = FALSE]
            /\ UNCHANGED tok
       ELSE /\ pc' = [pc EXCEPT ![p] = IF AdoptFails THEN "failed" ELSE "new"]
            /\ tok' = [tok EXCEPT ![p] = IF AdoptFails THEN tok[p] ELSE p]
            /\ UNCHANGED alive
  /\ UNCHANGED <<lock, guard, aged, kills, bk>>

\* releaseLock: moves the folder aside while it names the run's token.
RelRemove(p) ==
  /\ pc[p] = "relRemove"
  /\ IF IsRec(lock) /\ lock.by = tok[p]
       THEN /\ lock' = None
            /\ aged' = FALSE
       ELSE UNCHANGED <<lock, aged>>
  /\ pc' = [pc EXCEPT ![p] = "relUnguard"]
  /\ UNCHANGED <<guard, alive, kills, tok, bk>>

RelUnguard(p) ==
  /\ pc[p] = "relUnguard"
  /\ ClearGuard(p)
  /\ pc' = [pc EXCEPT ![p] = "done"]
  /\ UNCHANGED <<lock, aged, alive, kills, tok, bk>>

(* The build the run spawned (role "c"). *)

\* adoptLock: while the lock names the parent's token, rewrites the record's process to the build's own. Where it names
\* another token the build takes a lock of its own (`buildLock`, with its own token and its own release).
AdWrite(p) ==
  /\ pc[p] = "adWrite"
  /\ IF IsRec(lock) /\ lock.by = tok[p]
       THEN /\ lock' = IF ChildAdopts THEN Rec(tok[p], p) ELSE lock
            /\ pc' = [pc EXCEPT ![p] = "adUnguard"]
       ELSE /\ pc' = [pc EXCEPT ![p] = "adUnguardFail"]
            /\ UNCHANGED lock
  /\ UNCHANGED <<guard, aged, alive, kills, tok, bk>>

AdUnguard(p) ==
  /\ pc[p] \in {"adUnguard", "adUnguardFail"}
  /\ ClearGuard(p)
  /\ pc' = [pc EXCEPT ![p] = IF pc[p] = "adUnguard" THEN "recheck" ELSE "new"]
  /\ tok' = [tok EXCEPT ![p] = IF pc[p] = "adUnguard" THEN tok[p] ELSE p]
  /\ UNCHANGED <<lock, aged, alive, kills, bk>>

(* The environment. *)

\* The Orphan turns ten minutes old; with AgeLive, the lock of a live process too.
Age ==
  /\ ~aged
  /\ \/ lock = Orphan
     \/ AgeLive /\ IsRec(lock)
  /\ aged' = TRUE
  /\ UNCHANGED <<lock, guard, alive, pc, kills, tok, bk>>

\* A process is killed at any step.
Kill(p) ==
  /\ alive[p]
  /\ pc[p] \notin {"off", "done", "exited"}
  /\ kills < MaxKills
  /\ alive' = [alive EXCEPT ![p] = FALSE]
  /\ kills' = kills + 1
  /\ UNCHANGED <<lock, guard, aged, pc, tok, bk>>

Step(p) ==
  \/ Create(p) \/ TkLook(p) \/ GuardTry(p) \/ BkLook(p) \/ BkRelook(p) \/ BkMove(p) \/ BkSettle(p) \/ GiveUp(p)
  \/ TkJudge(p) \/ TkMove(p) \/ TkUnguard(p)
  \/ Direct(p) \/ Spawn(p) \/ Recheck(p) \/ EndSwap(p) \/ WaitChild(p) \/ Fail(p)
  \/ RelRemove(p) \/ RelUnguard(p)
  \/ AdWrite(p) \/ AdUnguard(p)

\* A process that is gone takes no step.
Live(p) == alive[p] /\ Step(p)

Next ==
  \/ Age
  \/ \E p \in Procs : Live(p) \/ Kill(p)

Fairness ==
  /\ \A p \in Procs : WF_vars(Live(p))
  /\ WF_vars(Age)

Spec == Init /\ [][Next]_vars

LiveSpec == Spec /\ Fairness

TypeOK ==
  /\ alive \in [Procs -> BOOLEAN]
  /\ kills \in 0..MaxKills

Swapping == {p \in Procs : pc[p] = "swap" /\ alive[p]}

Mutex == Cardinality(Swapping) <= 1

SwapperOwnsLock == \A p \in Swapping : lock = Rec(tok[p], p)

\* A run that lives ends: it releases (or fails); no lock, guard or wait is left to leak for ever.
Progress ==
  \A r \in Runners :
    alive[<<r, "p">>] ~> (~alive[<<r, "p">>] \/ pc[<<r, "p">>] = "done")

=============================================================================
