------------------------------- MODULE KeepAwake -------------------------------
(***************************************************************************)
(* Keep the machine awake during an agent turn (spec #643, P20 of         *)
(* docs/reference-harness/spec.md; ticket #664).                           *)
(*                                                                         *)
(* A prompt arms the keep-awake process of its session: it releases the    *)
(* one the session's PID file names, starts a new one and records it. A    *)
(* stop releases it, or re-arms it when a stop check blocked the stop, so  *)
(* the turn that goes on is held awake too. Release kills the recorded     *)
(* process only when it is still the process the kit started: the same    *)
(* PID with the same start time (`isRecordedProcess`,                      *)
(* src/features/power/model/keep-awake.ts), here the same `gen`.           *)
(*                                                                         *)
(* Around the hooks the world goes on: a keep-awake process ends by its    *)
(* own time limit (`-t 3600`), and a freed PID is handed to another        *)
(* program or to the keep-awake process of another session.               *)
(*                                                                         *)
(* `Design` names how the kit arms and releases:                           *)
(*   "kit"      - the design (`keepAwakePolicy`,                           *)
(*                src/features/power/lib/keep-awake.ts): one hook thread   *)
(*                per call; a prompt releases before it starts; a stop     *)
(*                decides between release and re-arm after every stop      *)
(*                check has decided (the Policy's `afterVerdict`); release *)
(*                kills only the recorded process instance;                *)
(*   "command"  - release kills any keep-awake process with the recorded   *)
(*                PID, as the reference harness's `ps … | caffeinate`      *)
(*                check does;                                              *)
(*   "stack"    - arming starts a new process without releasing the old;   *)
(*   "parallel" - a blocking stop check re-arms while the release runs     *)
(*                beside it, as the reference harness's run-lint does.     *)
(*                                                                         *)
(* Promises: SafeRelease (no hook kills a process that is not its own      *)
(* session's keep-awake process), NoStacking (a session holds at most one  *)
(* keep-awake process), AwakeWhileWorking (a turn that goes on is held     *)
(* awake unless its process ran out of time) and ReleasedWhenIdle (a       *)
(* session whose turn ended holds none). "kit" keeps all four; "command"   *)
(* breaks SafeRelease (KeepAwakeCommand.cfg), "stack" NoStacking           *)
(* (KeepAwakeStack.cfg) and "parallel" AwakeWhileWorking                   *)
(* (KeepAwakeParallel.cfg).                                                *)
(*                                                                         *)
(* Left out: a hook killed between starting a process and recording it    *)
(* leaves an orphan, which the command's own time limit ends; and the      *)
(* check and the kill of a release are one step, since a PID freed and     *)
(* handed out again between them would need the same start second.         *)
(***************************************************************************)
EXTENDS Naturals, FiniteSets, TLC

CONSTANTS
  Sessions,   \* the Claude Code sessions on the machine
  Pids,       \* the process ids the machine hands out
  MaxHooks,   \* how many hook calls (prompts and stops) each session makes
  MaxReuses,  \* how many times another program takes a freed PID
  Design      \* "kit", "command", "stack" or "parallel"

None == "none"

(* An empty PID file entry: no record.                                    *)
NoRecord == <<>>

(* A hook call's threads: the Policy's own, and in "parallel" the stop    *)
(* check that re-arms beside it.                                          *)
Threads == Sessions \X {"main", "rearm"}

MaxGen == Cardinality(Sessions) * MaxHooks + MaxReuses

Free == [kind |-> "free", owner |-> None, gen |-> 0]

VARIABLES
  proc,         \* [Pids -> process]: what runs under each PID, `gen` its instance
  pidFile,      \* [Sessions -> <<pid, gen>>, or NoRecord]: the session's PID file
  pc,           \* [Threads -> step]: where each hook thread is
  seen,         \* [Threads -> record]: the PID file as a thread read it
  started,      \* [Threads -> record]: the process a thread started
  blockedStop,  \* [Sessions -> BOOLEAN]: a stop check blocked the last stop
  hooks,        \* [Sessions -> Nat]: hook calls so far
  gen,          \* the last process instance handed out
  reuses,       \* PIDs taken by other programs so far
  wrongKill,    \* a hook killed a process that was not its own keep-awake one
  lapsed        \* [Sessions -> BOOLEAN]: its process ended by its time limit

vars == <<proc, pidFile, pc, seen, started, blockedStop, hooks, gen, reuses, wrongKill, lapsed>>

Records == (Pids \X (0..MaxGen)) \cup {NoRecord}

Steps == {"idle", "working", "off", "a_read", "a_kill", "a_start", "a_write", "r_read", "r_kill", "r_remove", "r_done"}

TypeOK ==
  /\ proc \in [Pids -> [kind : {"free", "awake", "other"}, owner : Sessions \cup {None}, gen : 0..MaxGen]]
  /\ pidFile \in [Sessions -> Records]
  /\ pc \in [Threads -> Steps]
  /\ seen \in [Threads -> Records]
  /\ started \in [Threads -> Records]
  /\ blockedStop \in [Sessions -> BOOLEAN]
  /\ hooks \in [Sessions -> 0..MaxHooks]
  /\ gen \in 0..MaxGen
  /\ reuses \in 0..MaxReuses
  /\ wrongKill \in BOOLEAN
  /\ lapsed \in [Sessions -> BOOLEAN]

Init ==
  /\ proc = [p \in Pids |-> Free]
  /\ pidFile = [s \in Sessions |-> NoRecord]
  /\ pc = [t \in Threads |-> IF t[2] = "main" THEN "idle" ELSE "off"]
  /\ seen = [t \in Threads |-> NoRecord]
  /\ started = [t \in Threads |-> NoRecord]
  /\ blockedStop = [s \in Sessions |-> FALSE]
  /\ hooks = [s \in Sessions |-> 0]
  /\ gen = 0
  /\ reuses = 0
  /\ wrongKill = FALSE
  /\ lapsed = [s \in Sessions |-> FALSE]

Main(s) == <<s, "main">>
Rearm(s) == <<s, "rearm">>

(* Where arming starts: "stack" skips the release of the old process.     *)
ArmEntry == IF Design = "stack" THEN "a_start" ELSE "a_read"

(* The keep-awake processes a session holds.                              *)
Held(s) == {p \in Pids : proc[p].kind = "awake" /\ proc[p].owner = s}

(* Whether the release kills the recorded process: `isRecordedProcess`.   *)
Recorded(record) ==
  /\ record # NoRecord
  /\ proc[record[1]].kind = "awake"
  /\ Design # "command" => proc[record[1]].gen = record[2]

(* Kills the recorded process if it is still the one recorded: one ps     *)
(* check and one kill (`releaseKeepAwake`).                               *)
KillRecorded(t) ==
  IF Recorded(seen[t])
    THEN LET p == seen[t][1] IN
         /\ proc' = [proc EXCEPT ![p] = Free]
         /\ wrongKill' = (wrongKill \/ proc[p].owner # t[1])
    ELSE UNCHANGED <<proc, wrongKill>>

(* A prompt: UserPromptSubmit, armed once no Policy refused it.           *)
Prompt(s) ==
  /\ pc[Main(s)] = "idle"
  /\ hooks[s] < MaxHooks
  /\ hooks' = [hooks EXCEPT ![s] = @ + 1]
  /\ pc' = [pc EXCEPT ![Main(s)] = ArmEntry]
  /\ blockedStop' = [blockedStop EXCEPT ![s] = FALSE]
  /\ UNCHANGED <<proc, pidFile, seen, started, gen, reuses, wrongKill, lapsed>>

(* A stop: every stop check decides (blocked or not), then the keep-awake *)
(* Policy re-arms or releases (`keepAwakeStep`); in "parallel" a blocking  *)
(* check re-arms while the release runs.                                  *)
StopHook(s) ==
  /\ pc[Main(s)] = "working"
  /\ hooks[s] < MaxHooks
  /\ hooks' = [hooks EXCEPT ![s] = @ + 1]
  /\ \E blocked \in BOOLEAN :
       /\ blockedStop' = [blockedStop EXCEPT ![s] = blocked]
       /\ IF Design = "parallel"
            THEN pc' = [pc EXCEPT ![Main(s)] = "r_read", ![Rearm(s)] = IF blocked THEN ArmEntry ELSE "off"]
            ELSE pc' = [pc EXCEPT ![Main(s)] = IF blocked THEN ArmEntry ELSE "r_read"]
  /\ UNCHANGED <<proc, pidFile, seen, started, gen, reuses, wrongKill, lapsed>>

(* armKeepAwake, step 1: read the session's PID file.                     *)
ArmRead(t) ==
  /\ pc[t] = "a_read"
  /\ seen' = [seen EXCEPT ![t] = pidFile[t[1]]]
  /\ pc' = [pc EXCEPT ![t] = "a_kill"]
  /\ UNCHANGED <<proc, pidFile, started, blockedStop, hooks, gen, reuses, wrongKill, lapsed>>

(* armKeepAwake, step 2: release the recorded process.                    *)
ArmKill(t) ==
  /\ pc[t] = "a_kill"
  /\ KillRecorded(t)
  /\ pc' = [pc EXCEPT ![t] = "a_start"]
  /\ UNCHANGED <<pidFile, seen, started, blockedStop, hooks, gen, reuses, lapsed>>

(* armKeepAwake, step 3: start the keep-awake command (`KeepAwakeProcesses.start`). *)
ArmStart(t) ==
  /\ pc[t] = "a_start"
  /\ gen < MaxGen
  /\ \E p \in Pids :
       /\ proc[p].kind = "free"
       /\ proc' = [proc EXCEPT ![p] = [kind |-> "awake", owner |-> t[1], gen |-> gen + 1]]
       /\ started' = [started EXCEPT ![t] = <<p, gen + 1>>]
  /\ gen' = gen + 1
  /\ lapsed' = [lapsed EXCEPT ![t[1]] = FALSE]
  /\ pc' = [pc EXCEPT ![t] = "a_write"]
  /\ UNCHANGED <<pidFile, seen, blockedStop, hooks, reuses, wrongKill>>

(* armKeepAwake, step 4: record it in the PID file (an atomic write).     *)
ArmWrite(t) ==
  /\ pc[t] = "a_write"
  /\ pidFile' = [pidFile EXCEPT ![t[1]] = started[t]]
  /\ pc' = [pc EXCEPT ![t] = IF t[2] = "rearm" THEN "off" ELSE "working"]
  /\ UNCHANGED <<proc, seen, started, blockedStop, hooks, gen, reuses, wrongKill, lapsed>>

(* releaseKeepAwake, step 1: read the session's PID file.                 *)
ReleaseRead(t) ==
  /\ pc[t] = "r_read"
  /\ seen' = [seen EXCEPT ![t] = pidFile[t[1]]]
  /\ pc' = [pc EXCEPT ![t] = "r_kill"]
  /\ UNCHANGED <<proc, pidFile, started, blockedStop, hooks, gen, reuses, wrongKill, lapsed>>

(* releaseKeepAwake, step 2: kill the recorded process if it still is it. *)
ReleaseKill(t) ==
  /\ pc[t] = "r_kill"
  /\ KillRecorded(t)
  /\ pc' = [pc EXCEPT ![t] = "r_remove"]
  /\ UNCHANGED <<pidFile, seen, started, blockedStop, hooks, gen, reuses, lapsed>>

(* releaseKeepAwake, step 3: remove the PID file.                         *)
ReleaseRemove(t) ==
  /\ pc[t] = "r_remove"
  /\ pidFile' = [pidFile EXCEPT ![t[1]] = NoRecord]
  /\ pc' = [pc EXCEPT ![t] = "r_done"]
  /\ UNCHANGED <<proc, seen, started, blockedStop, hooks, gen, reuses, wrongKill, lapsed>>

(* The hook call ends once all its threads have: the turn goes on after a *)
(* blocked stop and ends otherwise.                                       *)
Finish(s) ==
  /\ pc[Main(s)] = "r_done"
  /\ pc[Rearm(s)] = "off"
  /\ pc' = [pc EXCEPT ![Main(s)] = IF blockedStop[s] THEN "working" ELSE "idle"]
  /\ UNCHANGED <<proc, pidFile, seen, started, blockedStop, hooks, gen, reuses, wrongKill, lapsed>>

(* A keep-awake process ends by its own time limit.                       *)
Expire(p) ==
  /\ proc[p].kind = "awake"
  /\ lapsed' = [lapsed EXCEPT ![proc[p].owner] = TRUE]
  /\ proc' = [proc EXCEPT ![p] = Free]
  /\ UNCHANGED <<pidFile, pc, seen, started, blockedStop, hooks, gen, reuses, wrongKill>>

(* Another program takes a freed PID.                                     *)
Reuse(p) ==
  /\ proc[p].kind = "free"
  /\ reuses < MaxReuses
  /\ gen < MaxGen
  /\ proc' = [proc EXCEPT ![p] = [kind |-> "other", owner |-> None, gen |-> gen + 1]]
  /\ gen' = gen + 1
  /\ reuses' = reuses + 1
  /\ UNCHANGED <<pidFile, pc, seen, started, blockedStop, hooks, wrongKill, lapsed>>

(* Another program ends.                                                  *)
OtherEnds(p) ==
  /\ proc[p].kind = "other"
  /\ proc' = [proc EXCEPT ![p] = Free]
  /\ UNCHANGED <<pidFile, pc, seen, started, blockedStop, hooks, gen, reuses, wrongKill, lapsed>>

Next ==
  \/ \E s \in Sessions : Prompt(s) \/ StopHook(s) \/ Finish(s)
  \/ \E t \in Threads : ArmRead(t) \/ ArmKill(t) \/ ArmStart(t) \/ ArmWrite(t) \/ ReleaseRead(t) \/ ReleaseKill(t) \/ ReleaseRemove(t)
  \/ \E p \in Pids : Expire(p) \/ Reuse(p) \/ OtherEnds(p)

Spec == Init /\ [][Next]_vars

(* Sessions and PIDs are interchangeable; the promises are safety ones.   *)
Symmetry == Permutations(Sessions) \cup Permutations(Pids)

(* No hook kills a process that is not its own session's keep-awake one. *)
SafeRelease == ~wrongKill

(* A new prompt replaces the assertion rather than stacking.              *)
NoStacking == \A s \in Sessions : Cardinality(Held(s)) <= 1

(* A turn that goes on, after a prompt or a blocked stop, is held awake,  *)
(* unless its process ended by its time limit.                            *)
AwakeWhileWorking == \A s \in Sessions : (pc[Main(s)] = "working" /\ ~lapsed[s]) => Held(s) # {}

(* A session whose turn ended holds no keep-awake process.                *)
ReleasedWhenIdle == \A s \in Sessions : pc[Main(s)] = "idle" => Held(s) = {}
=============================================================================
