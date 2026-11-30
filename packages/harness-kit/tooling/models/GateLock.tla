------------------------------- MODULE GateLock -------------------------------
(***************************************************************************)
(* The exclusive lock of `harness-kit gate run --exclusive` and the answer *)
(* of `harness-kit gate await` (spec #643, P18 of                          *)
(* docs/reference-harness/spec.md; ticket #663).                           *)
(*                                                                         *)
(* A run takes the lock of its repository root by creating a symbolic     *)
(* link that names it (`tryLock`, src/features/gate/api/gate-store.ts),    *)
(* which fails while another run holds it. A run that finds the lock held *)
(* reads its holder and waits while the holder lives; a holder counts as  *)
(* stale only when both its runner (the `harness-kit` process) and its     *)
(* command's process group are dead (`isRunAlive`,                        *)
(* src/features/gate/lib/gate-lock.ts). A stale lock is                   *)
(* cleared under a mutex (a folder `<lock>.clearing`) that re-reads the    *)
(* holder before removing the link, and a mutex whose clearer died is      *)
(* broken (`breakDeadMutex`: older than 10 seconds, where a live clearer  *)
(* holds it for milliseconds). A run that ends removes the lock only      *)
(* while the link still names it and its command's process group is gone; *)
(* the runner stops a child its command left running in that group, and  *)
(* a group it could not stop keeps the lock until the next run finds the  *)
(* runner and the group dead.                                              *)
(*                                                                         *)
(* `gate await` reads a run's record; while there is none it checks the   *)
(* runner, and once the runner is dead it reads the record once more      *)
(* before it answers "ended without a record" (exit 125)                   *)
(* (`awaitRun`, src/features/gate/lib/gate-await.ts).                      *)
(*                                                                         *)
(* Around the runs the world goes on: a runner may be killed (SIGKILL) at *)
(* any step, its command's process group living on; a command ends by    *)
(* itself, leaving its group running (a child the runner could not stop)  *)
(* or not; a queued run gives up at its time limit.                       *)
(*                                                                         *)
(* `Design` names how the kit decides:                                     *)
(*   "kit"            - the design above;                                  *)
(*   "pidOnly"        - a holder whose runner died counts as stale, its    *)
(*                      command's process group not checked;               *)
(*   "noMutex"        - a waiter that found the holder dead removes the    *)
(*                      lock in a later step, with no mutex and no         *)
(*                      re-read;                                           *)
(*   "awaitNoRecheck" - await answers "ended without a record" once the    *)
(*                      runner is dead, without reading the record again.  *)
(*                                                                         *)
(* Promises: Exclusive (at most one run's command group lives at a time)   *)
(* and SoundAwait (await says "ended without a record" only when the run   *)
(* has no record and never will). "kit" keeps both; "pidOnly" and          *)
(* "noMutex" break Exclusive (GateLockPidOnly.cfg, GateLockNoMutex.cfg),   *)
(* "awaitNoRecheck" breaks SoundAwait (GateLockAwait.cfg).                 *)
(*                                                                         *)
(* Left out: a runner killed between spawning its command and the command *)
(* writing its process group id (the shell writes it before `exec`); a     *)
(* PID reused by another process of the same user, which only keeps a     *)
(* lock longer; and liveness: a run waits at most its time limit.          *)
(***************************************************************************)
EXTENDS Naturals, FiniteSets, TLC

CONSTANTS
  Runs,      \* the gate runs of one repository root, all exclusive
  MaxKills,  \* how many runners may be killed
  Design     \* "kit", "pidOnly", "noMutex" or "awaitNoRecheck"

None == "none"

(* The run whose answer `gate await` is asked for.                        *)
Awaited == CHOOSE r \in Runs : TRUE

VARIABLES
  lock,      \* the run the lock's link names, or None
  clearing,  \* the run holding the clearing mutex, or None
  pc,        \* each run's step
  seen,      \* the holder a waiting run read, or None
  runner,    \* whether each run's runner process lives
  group,     \* each run's command process group: "none", "live" or "dead"
  record,    \* whether each run's finish record is written
  kills,     \* how many runners were killed
  apc        \* the await call's step

vars == <<lock, clearing, pc, seen, runner, group, record, kills, apc>>

Steps == {"acquire", "check", "clear", "recheck", "unmutex", "start", "run", "release", "done"}

AwaitSteps == {"read", "pid", "reread", "running", "done", "lost"}

TypeOK ==
  /\ lock \in Runs \cup {None}
  /\ clearing \in Runs \cup {None}
  /\ pc \in [Runs -> Steps]
  /\ seen \in [Runs -> Runs \cup {None}]
  /\ runner \in [Runs -> BOOLEAN]
  /\ group \in [Runs -> {"none", "live", "dead"}]
  /\ record \in [Runs -> BOOLEAN]
  /\ kills \in 0..MaxKills
  /\ apc \in AwaitSteps

(* `isRunAlive`: a holder lives while its runner or its command's process  *)
(* group does; "pidOnly" asks the runner alone.                           *)
Alive(r) ==
  IF Design = "pidOnly" THEN runner[r] ELSE runner[r] \/ group[r] = "live"

(* A runner takes a step only while it lives.                              *)
Live(r) == runner[r] /\ pc[r] # "done"

Init ==
  /\ lock = None
  /\ clearing = None
  /\ pc = [r \in Runs |-> "acquire"]
  /\ seen = [r \in Runs |-> None]
  /\ runner = [r \in Runs |-> TRUE]
  /\ group = [r \in Runs |-> "none"]
  /\ record = [r \in Runs |-> FALSE]
  /\ kills = 0
  /\ apc = "read"

Unchanged(r) == UNCHANGED <<runner, group, record, kills, apc>>

(* `tryLock`: create the link; it fails while it exists, and the run reads *)
(* the holder instead.                                                     *)
TryLock(r) ==
  /\ Live(r) /\ pc[r] = "acquire"
  /\ IF lock = None
       THEN /\ lock' = r /\ pc' = [pc EXCEPT ![r] = "start"] /\ seen' = seen
       ELSE /\ seen' = [seen EXCEPT ![r] = lock] /\ pc' = [pc EXCEPT ![r] = "check"]
            /\ lock' = lock
  /\ UNCHANGED clearing /\ Unchanged(r)

(* `acquireLock`: wait behind a live holder, else clear the stale lock.    *)
Check(r) ==
  /\ Live(r) /\ pc[r] = "check"
  /\ pc' = [pc EXCEPT ![r] = IF Alive(seen[r]) THEN "acquire" ELSE "clear"]
  /\ UNCHANGED <<lock, clearing, seen>> /\ Unchanged(r)

(* `clearStale`: take the mutex (`mkdir`); "noMutex" removes the link at   *)
(* once, whatever it names by now.                                         *)
Clear(r) ==
  /\ Live(r) /\ pc[r] = "clear"
  /\ IF Design = "noMutex"
       THEN /\ lock' = None /\ pc' = [pc EXCEPT ![r] = "acquire"] /\ clearing' = clearing
       ELSE IF clearing = None
              THEN /\ clearing' = r /\ pc' = [pc EXCEPT ![r] = "recheck"] /\ lock' = lock
              ELSE /\ pc' = [pc EXCEPT ![r] = "acquire"] /\ UNCHANGED <<lock, clearing>>
  /\ UNCHANGED seen /\ Unchanged(r)

(* Under the mutex: remove the link only while it names the same dead      *)
(* holder. No acquire (the link exists), release (the holder is dead) or   *)
(* other clearer (the mutex) can change it between the read and the        *)
(* removal, so the two are one step here.                                  *)
Recheck(r) ==
  /\ Live(r) /\ pc[r] = "recheck"
  /\ lock' = IF lock = seen[r] /\ ~Alive(seen[r]) THEN None ELSE lock
  /\ pc' = [pc EXCEPT ![r] = "unmutex"]
  /\ UNCHANGED <<clearing, seen>> /\ Unchanged(r)

(* Release the mutex.                                                      *)
Unmutex(r) ==
  /\ Live(r) /\ pc[r] = "unmutex"
  /\ clearing' = None /\ pc' = [pc EXCEPT ![r] = "acquire"]
  /\ UNCHANGED <<lock, seen>> /\ Unchanged(r)

(* A mutex whose clearer died is broken (`breakDeadMutex`); a live         *)
(* clearer holds it for milliseconds, far below the age the code waits.    *)
BreakMutex(r) ==
  /\ Live(r) /\ pc[r] = "clear"
  /\ clearing # None /\ ~runner[clearing]
  /\ clearing' = None
  /\ UNCHANGED <<lock, pc, seen>> /\ Unchanged(r)

(* A queued run gives up at its time limit: `timeout (queued)`.            *)
GiveUp(r) ==
  /\ Live(r) /\ pc[r] \in {"acquire", "check", "clear"}
  /\ pc' = [pc EXCEPT ![r] = "done"]
  /\ record' = [record EXCEPT ![r] = TRUE]
  /\ UNCHANGED <<lock, clearing, seen, runner, group, kills, apc>>

(* `runGate`: start the command in its own process group, which writes     *)
(* its id before it runs.                                                  *)
Start(r) ==
  /\ Live(r) /\ pc[r] = "start"
  /\ group' = [group EXCEPT ![r] = "live"]
  /\ pc' = [pc EXCEPT ![r] = "run"]
  /\ UNCHANGED <<lock, clearing, seen, runner, record, kills, apc>>

(* The command ends, or its time limit stops its whole group; either way   *)
(* the record is written. A command may leave a child running in its       *)
(* group.                                                                  *)
Finish(r) ==
  /\ Live(r) /\ pc[r] = "run"
  /\ \E left \in BOOLEAN : group' = [group EXCEPT ![r] = IF left THEN "live" ELSE "dead"]
  /\ record' = [record EXCEPT ![r] = TRUE]
  /\ pc' = [pc EXCEPT ![r] = "release"]
  /\ UNCHANGED <<lock, clearing, seen, runner, kills, apc>>

(* `releaseLock`: remove the link while it names this run and the group    *)
(* is gone.                                                                *)
Release(r) ==
  /\ Live(r) /\ pc[r] = "release"
  /\ lock' = IF lock = r /\ group[r] # "live" THEN None ELSE lock
  /\ pc' = [pc EXCEPT ![r] = "done"]
  /\ UNCHANGED <<clearing, seen>> /\ Unchanged(r)

(* A command's group ends by itself once its leader has exited or its      *)
(* runner died.                                                            *)
GroupEnds(r) ==
  /\ group[r] = "live" /\ (pc[r] # "run" \/ ~runner[r])
  /\ group' = [group EXCEPT ![r] = "dead"]
  /\ UNCHANGED <<lock, clearing, pc, seen, runner, record, kills, apc>>

(* A runner is killed: no finalizer runs, its group lives on.              *)
Kill(r) ==
  /\ Live(r) /\ kills < MaxKills
  /\ runner' = [runner EXCEPT ![r] = FALSE]
  /\ kills' = kills + 1
  /\ UNCHANGED <<lock, clearing, pc, seen, group, record, apc>>

(* `awaitRun`: read the record; without one, check the runner; once it is  *)
(* dead, read the record once more ("awaitNoRecheck" does not).            *)
AwaitRead ==
  /\ apc = "read"
  /\ apc' = IF record[Awaited] THEN "done" ELSE "pid"
  /\ UNCHANGED <<lock, clearing, pc, seen, runner, group, record, kills>>

AwaitPid ==
  /\ apc = "pid"
  /\ apc' = IF runner[Awaited] THEN "running"
            ELSE IF Design = "awaitNoRecheck" THEN "lost" ELSE "reread"
  /\ UNCHANGED <<lock, clearing, pc, seen, runner, group, record, kills>>

AwaitReread ==
  /\ apc = "reread"
  /\ apc' = IF record[Awaited] THEN "done" ELSE "lost"
  /\ UNCHANGED <<lock, clearing, pc, seen, runner, group, record, kills>>

(* An await that found the run going polls again, until its own limit.     *)
AwaitPoll ==
  /\ apc = "running"
  /\ apc' = "read"
  /\ UNCHANGED <<lock, clearing, pc, seen, runner, group, record, kills>>

Next ==
  \/ \E r \in Runs :
       TryLock(r) \/ Check(r) \/ Clear(r) \/ Recheck(r) \/ Unmutex(r) \/ BreakMutex(r)
       \/ GiveUp(r) \/ Start(r) \/ Finish(r) \/ Release(r) \/ GroupEnds(r) \/ Kill(r)
  \/ AwaitRead \/ AwaitPid \/ AwaitReread \/ AwaitPoll

Spec == Init /\ [][Next]_vars

(* At most one run's command process group lives at a time.               *)
Exclusive ==
  \A r1, r2 \in Runs : (r1 # r2 /\ group[r1] = "live") => group[r2] # "live"

(* "Ended without a record" only for a run that has none and never will:   *)
(* its runner is dead.                                                     *)
SoundAwait ==
  apc = "lost" => (~record[Awaited] /\ ~runner[Awaited])

=============================================================================
