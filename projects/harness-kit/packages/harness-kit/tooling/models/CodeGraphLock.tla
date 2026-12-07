---------------------------- MODULE CodeGraphLock ----------------------------
(***************************************************************************)
(* Clearing a stale CodeGraph lock (`syncClearingStaleLock`,               *)
(* src/features/codegraph/api/codegraph-sync.ts; issue #1498).             *)
(*                                                                         *)
(* A sync that CodeGraph turned away because of its lock file leads to a   *)
(* look at the lock (`lockLook`): the lock names a holder whose process is *)
(* gone (`Gone`), lives (`Held`) or no process (`Unknown`). Only `Gone`    *)
(* goes on: `codegraph unlock` removes the lock file WITHOUT asking        *)
(* whether its holder lives, then the sync runs once more and takes the    *)
(* lock for its duration.                                                  *)
(*                                                                         *)
(* Two hook runs (Procs) may do this at once, beside a CodeGraph MCP       *)
(* server (Server, which also takes the lock and lets it go).              *)
(*                                                                         *)
(* Promise: NoLiveLockRemoved - no unlock removes a lock whose holder      *)
(* lives.                                                                  *)
(*                                                                         *)
(* `Design` names how a run decides to unlock:                             *)
(*   "plain"  - the kit's design: unlock right after the look;             *)
(*   "reread" - read the lock file again right before the unlock and       *)
(*              unlock only where it still names the holder the look saw   *)
(*              (the unlock is another process, a step of its own);        *)
(*   "mutex"  - the hook runs of the kit hold a mutex from the look to the *)
(*              end of their sync, so only one is in the sequence at once. *)
(*                                                                         *)
(* `ServerTakes` says whether the MCP server may take the lock.            *)
(***************************************************************************)
EXTENDS Naturals

CONSTANTS
  Procs,        \* the hook runs of the kit
  Dead,         \* the holder of the stale lock: its process is gone
  Server,       \* the CodeGraph MCP server: its process lives while it holds the lock
  None,         \* no lock file / no mutex holder
  Design,       \* "plain", "reread" or "mutex"
  ServerTakes   \* may the server take the lock (once)?

Holders == Procs \cup {Dead, Server}

VARIABLES
  lock,           \* the holder the lock file names, or None
  pc,             \* [Procs -> step the run is at]
  seen,           \* [Procs -> the holder its look saw]
  mutex,          \* the run holding the mutex ("mutex" design), or None
  serverTurns,    \* how often the server took the lock
  removedLive     \* some unlock removed the lock of a live holder

vars == <<lock, pc, seen, mutex, serverTurns, removedLive>>

Steps == {"start", "look", "reread", "unlock", "sync", "finish", "done"}

TypeOK ==
  /\ lock \in Holders \cup {None}
  /\ pc \in [Procs -> Steps]
  /\ seen \in [Procs -> Holders \cup {None}]
  /\ mutex \in Procs \cup {None}
  /\ serverTurns \in 0..1
  /\ removedLive \in BOOLEAN

\* A holder's process lives: a run until it is done, the server while it holds the lock.
Alive(h) ==
  CASE h = Dead -> FALSE
    [] h = Server -> TRUE
    [] OTHER -> pc[h] # "done"

Init ==
  /\ lock = Dead
  /\ pc = [p \in Procs |-> "start"]
  /\ seen = [p \in Procs |-> None]
  /\ mutex = None
  /\ serverTurns = 0
  /\ removedLive = FALSE

\* The first sync was turned away by the lock; the run starts its look (taking the mutex first, where there is one).
Start(p) ==
  /\ pc[p] = "start"
  /\ IF Design = "mutex"
       THEN /\ mutex = None
            /\ mutex' = p
       ELSE mutex' = mutex
  /\ pc' = [pc EXCEPT ![p] = "look"]
  /\ UNCHANGED <<lock, seen, serverTurns, removedLive>>

\* The look: a lock of a gone process goes on; a live holder or no lock ends the run.
Look(p) ==
  /\ pc[p] = "look"
  /\ seen' = [seen EXCEPT ![p] = lock]
  /\ IF lock # None /\ ~Alive(lock)
       THEN pc' = [pc EXCEPT ![p] = IF Design = "reread" THEN "reread" ELSE "unlock"]
       ELSE pc' = [pc EXCEPT ![p] = "done"]
  /\ mutex' = IF lock # None /\ ~Alive(lock) THEN mutex ELSE IF mutex = p THEN None ELSE mutex
  /\ UNCHANGED <<lock, serverTurns, removedLive>>

\* "reread": the lock file again; unchanged goes on to the unlock, anything else ends the run.
Reread(p) ==
  /\ pc[p] = "reread"
  /\ pc' = [pc EXCEPT ![p] = IF lock = seen[p] THEN "unlock" ELSE "done"]
  /\ UNCHANGED <<lock, seen, mutex, serverTurns, removedLive>>

\* `codegraph unlock`: removes the lock file whoever holds it.
Unlock(p) ==
  /\ pc[p] = "unlock"
  /\ removedLive' = (removedLive \/ (lock # None /\ Alive(lock)))
  /\ lock' = None
  /\ pc' = [pc EXCEPT ![p] = "sync"]
  /\ UNCHANGED <<seen, mutex, serverTurns>>

\* The second sync: takes the lock where there is none, is turned away otherwise.
Sync(p) ==
  /\ pc[p] = "sync"
  /\ IF lock = None
       THEN /\ lock' = p
            /\ pc' = [pc EXCEPT ![p] = "finish"]
            /\ mutex' = mutex
       ELSE /\ lock' = lock
            /\ pc' = [pc EXCEPT ![p] = "done"]
            /\ mutex' = IF mutex = p THEN None ELSE mutex
  /\ UNCHANGED <<seen, serverTurns, removedLive>>

\* The sync ends and lets its lock go.
Finish(p) ==
  /\ pc[p] = "finish"
  /\ lock' = IF lock = p THEN None ELSE lock
  /\ pc' = [pc EXCEPT ![p] = "done"]
  /\ mutex' = IF mutex = p THEN None ELSE mutex
  /\ UNCHANGED <<seen, serverTurns, removedLive>>

ServerTake ==
  /\ ServerTakes
  /\ serverTurns = 0
  /\ lock = None
  /\ lock' = Server
  /\ serverTurns' = 1
  /\ UNCHANGED <<pc, seen, mutex, removedLive>>

ServerRelease ==
  /\ lock = Server
  /\ lock' = None
  /\ UNCHANGED <<pc, seen, mutex, serverTurns, removedLive>>

Next ==
  \/ \E p \in Procs : Start(p) \/ Look(p) \/ Reread(p) \/ Unlock(p) \/ Sync(p) \/ Finish(p)
  \/ ServerTake
  \/ ServerRelease

Spec == Init /\ [][Next]_vars

NoLiveLockRemoved == ~removedLive
=============================================================================
