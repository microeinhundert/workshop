---------------------------- MODULE CodeGraphLock ----------------------------
(***************************************************************************)
(* Clearing a stale CodeGraph lock (`syncClearingStaleLock`,               *)
(* src/features/codegraph/api/codegraph-sync.ts; issue #1498).             *)
(*                                                                         *)
(* A run's first sync takes the lock where there is none, outside any      *)
(* mutex, and lets it go at its end. A sync that CodeGraph turned away     *)
(* because of its lock file leads to a look at the lock (`lockLook`): the  *)
(* lock file is read (`Read`), then the process it names is checked        *)
(* (`Check`): a holder whose process is gone (`Gone`), lives (`Held`) or   *)
(* no process (`Unknown`). Only `Gone` goes on: `codegraph unlock` removes *)
(* the lock file WITHOUT asking whether its holder lives, then the sync    *)
(* runs once more and takes the lock for its duration.                     *)
(*                                                                         *)
(* Hook runs (Procs) may do this at once, beside a CodeGraph MCP server    *)
(* (Server, which also takes the lock and lets it go).                     *)
(*                                                                         *)
(* Promises: NoLiveLockRemoved - no unlock removes a lock whose holder     *)
(* lives; ServerLockKept - no unlock removes the lock of the server.       *)
(*                                                                         *)
(* `Design` names how a run decides to unlock:                             *)
(*   "plain"  - the kit's design: unlock right after the check;            *)
(*   "reread" - read the lock file again right before the unlock and       *)
(*              unlock only where it still names the holder the read saw   *)
(*              (the unlock is another process, a step of its own);        *)
(*   "mutex"  - the hook runs of the kit hold a mutex from the read to the *)
(*              end of their sync, so only one is in the sequence at once; *)
(*              their first sync, and the server, are outside it.          *)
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
  seen,           \* [Procs -> the holder its read saw]
  mutex,          \* the run holding the mutex ("mutex" design), or None
  serverTurns,    \* how often the server took the lock
  removedLive,    \* some unlock removed the lock of a live holder
  removedServer   \* some unlock removed the lock of the server

vars == <<lock, pc, seen, mutex, serverTurns, removedLive, removedServer>>

Steps == {"start", "enter", "read", "check", "reread", "unlock", "sync", "finish", "done"}

TypeOK ==
  /\ lock \in Holders \cup {None}
  /\ pc \in [Procs -> Steps]
  /\ seen \in [Procs -> Holders \cup {None}]
  /\ mutex \in Procs \cup {None}
  /\ serverTurns \in 0..1
  /\ removedLive \in BOOLEAN
  /\ removedServer \in BOOLEAN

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
  /\ removedServer = FALSE

\* The first sync, outside the mutex: takes the lock where there is none, else is turned away by it.
Start(p) ==
  /\ pc[p] = "start"
  /\ IF lock = None
       THEN /\ lock' = p
            /\ pc' = [pc EXCEPT ![p] = "finish"]
       ELSE /\ lock' = lock
            /\ pc' = [pc EXCEPT ![p] = "enter"]
  /\ UNCHANGED <<seen, mutex, serverTurns, removedLive, removedServer>>

\* The run starts its look, taking the mutex first where there is one.
Enter(p) ==
  /\ pc[p] = "enter"
  /\ IF Design = "mutex"
       THEN /\ mutex = None
            /\ mutex' = p
       ELSE mutex' = mutex
  /\ pc' = [pc EXCEPT ![p] = "read"]
  /\ UNCHANGED <<lock, seen, serverTurns, removedLive, removedServer>>

\* The look, first half: the lock file is read.
Read(p) ==
  /\ pc[p] = "read"
  /\ seen' = [seen EXCEPT ![p] = lock]
  /\ pc' = [pc EXCEPT ![p] = "check"]
  /\ UNCHANGED <<lock, mutex, serverTurns, removedLive, removedServer>>

\* The look, second half: the holder's process is checked. The lock of a gone process goes on; a live holder or no lock ends the run.
Check(p) ==
  /\ pc[p] = "check"
  /\ IF seen[p] # None /\ ~Alive(seen[p])
       THEN /\ pc' = [pc EXCEPT ![p] = IF Design = "reread" THEN "reread" ELSE "unlock"]
            /\ mutex' = mutex
       ELSE /\ pc' = [pc EXCEPT ![p] = "done"]
            /\ mutex' = IF mutex = p THEN None ELSE mutex
  /\ UNCHANGED <<lock, seen, serverTurns, removedLive, removedServer>>

\* "reread": the lock file again; unchanged goes on to the unlock, anything else ends the run.
Reread(p) ==
  /\ pc[p] = "reread"
  /\ IF lock = seen[p]
       THEN /\ pc' = [pc EXCEPT ![p] = "unlock"]
            /\ mutex' = mutex
       ELSE /\ pc' = [pc EXCEPT ![p] = "done"]
            /\ mutex' = IF mutex = p THEN None ELSE mutex
  /\ UNCHANGED <<lock, seen, serverTurns, removedLive, removedServer>>

\* `codegraph unlock`: removes the lock file whoever holds it.
Unlock(p) ==
  /\ pc[p] = "unlock"
  /\ removedLive' = (removedLive \/ (lock # None /\ Alive(lock)))
  /\ removedServer' = (removedServer \/ lock = Server)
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
  /\ UNCHANGED <<seen, serverTurns, removedLive, removedServer>>

\* The sync ends and lets its lock go.
Finish(p) ==
  /\ pc[p] = "finish"
  /\ lock' = IF lock = p THEN None ELSE lock
  /\ pc' = [pc EXCEPT ![p] = "done"]
  /\ mutex' = IF mutex = p THEN None ELSE mutex
  /\ UNCHANGED <<seen, serverTurns, removedLive, removedServer>>

ServerTake ==
  /\ ServerTakes
  /\ serverTurns = 0
  /\ lock = None
  /\ lock' = Server
  /\ serverTurns' = 1
  /\ UNCHANGED <<pc, seen, mutex, removedLive, removedServer>>

ServerRelease ==
  /\ lock = Server
  /\ lock' = None
  /\ UNCHANGED <<pc, seen, mutex, serverTurns, removedLive, removedServer>>

Next ==
  \/ \E p \in Procs : Start(p) \/ Enter(p) \/ Read(p) \/ Check(p) \/ Reread(p) \/ Unlock(p) \/ Sync(p) \/ Finish(p)
  \/ ServerTake
  \/ ServerRelease

Spec == Init /\ [][Next]_vars

NoLiveLockRemoved == ~removedLive

ServerLockKept == ~removedServer
=============================================================================
