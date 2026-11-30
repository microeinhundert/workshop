---------------------------- MODULE StopOncePerState ----------------------------
(***************************************************************************)
(* Block once per state, across several stop checks and the shared        *)
(* `stop_hook_active` flag (spec #643, docs/reference-harness/spec.md      *)
(* §2.2 rules 3 and 5; ticket #649).                                       *)
(*                                                                         *)
(* The agent works, then stops. At each stop every stop check runs (in any *)
(* order) and either allows or blocks. A stop with a block hands the turn  *)
(* back to the agent with `stop_hook_active` set; a stop without one ends  *)
(* the turn, and the next one starts with the flag clear.                  *)
(*                                                                         *)
(* `Design` names how a check decides whether to block again:              *)
(*   "marker" - the kit's design (`stopCheck`,                             *)
(*              src/features/session/lib/stop-check.ts): each check keeps  *)
(*              its own marker, the fingerprint of the state it blocked    *)
(*              on, blocks only when the state differs, forgets it when it *)
(*              passes, and never reads `stop_hook_active`;                *)
(*   "flag"   - trusting the shared flag: a check passes whenever          *)
(*              `stop_hook_active` is set;                                 *)
(*   "none"   - no guard: a check blocks whenever it objects.              *)
(*                                                                         *)
(* Promises: EveryObjectionShown (no check's objection is swallowed        *)
(* because another check blocked first) and NoEndlessLoop (an agent that   *)
(* changes nothing is blocked at most once in a row). "marker" keeps both; *)
(* "flag" breaks the first (StopOncePerStateFlag.cfg) and "none" the       *)
(* second (StopOncePerStateNoGuard.cfg).                                    *)
(***************************************************************************)
EXTENDS Naturals, FiniteSets

CONSTANTS
  Checks,     \* the stop checks of the configuration, each a Policy
  States,     \* the states of the session's working copies, as fingerprints
  Objects,    \* [Checks -> SUBSET States]: the states each check objects to
  MaxStops,   \* how many stops the model explores
  Design      \* "marker", "flag" or "none"

None == "none-state"

VARIABLES
  world,      \* the state the session leaves its working copies in
  running,    \* a background subagent still runs at this stop
  marker,     \* [Checks -> States \cup {None}]: each check's own marker file
  active,     \* stop_hook_active: the last stop was blocked by some check
  phase,      \* "agent" (working) or "stopping" (the Stop hooks run)
  pending,    \* the checks still to run at this stop
  blocked,    \* the checks that blocked at this stop
  stops,      \* stops so far
  idleBlocks  \* blocked stops in a row with no change by the agent

vars == <<world, running, marker, active, phase, pending, blocked, stops, idleBlocks>>

TypeOK ==
  /\ world \in States
  /\ running \in BOOLEAN
  /\ marker \in [Checks -> States \cup {None}]
  /\ active \in BOOLEAN
  /\ phase \in {"agent", "stopping"}
  /\ pending \subseteq Checks
  /\ blocked \subseteq Checks
  /\ stops \in 0..MaxStops
  /\ idleBlocks \in Nat

Init ==
  /\ world \in States
  /\ running = FALSE
  /\ marker = [c \in Checks |-> None]
  /\ active = FALSE
  /\ phase = "agent"
  /\ pending = {}
  /\ blocked = {}
  /\ stops = 0
  /\ idleBlocks = 0

(* The agent works (or not) and stops; a background subagent may still run. *)
(* Stands for a turn of the agent ending in Claude Code's Stop event.       *)
Stop ==
  /\ phase = "agent"
  /\ stops < MaxStops
  /\ world' \in States
  /\ running' \in BOOLEAN
  /\ idleBlocks' = IF world' = world /\ active THEN idleBlocks ELSE 0
  /\ phase' = "stopping"
  /\ pending' = Checks
  /\ blocked' = {}
  /\ stops' = stops + 1
  /\ UNCHANGED <<marker, active>>

(* Whether check c blocks at this stop, by the design. *)
Blocks(c) ==
  /\ world \in Objects[c]
  /\ CASE Design = "marker" -> marker[c] # world
       [] Design = "flag"   -> ~active
       [] Design = "none"   -> TRUE

(* One check runs: `stopCheck`'s judgeStop, answerJudgement and blockOnce. *)
(* A check only reads and writes its own marker, so one step is atomic.    *)
RunCheck(c) ==
  /\ phase = "stopping"
  /\ c \in pending
  /\ pending' = pending \ {c}
  /\ IF running
       THEN \* waits for the background subagent: allows, marks nothing
            UNCHANGED <<marker, blocked>>
       ELSE IF Blocks(c)
         THEN /\ marker' = [marker EXCEPT ![c] = world]
              /\ blocked' = blocked \cup {c}
         ELSE /\ marker' = IF world \in Objects[c] THEN marker ELSE [marker EXCEPT ![c] = None]
              /\ UNCHANGED blocked
  /\ UNCHANGED <<world, running, active, phase, stops, idleBlocks>>

(* Every check has run: Claude Code merges the answers. A block hands the  *)
(* turn back with stop_hook_active set; otherwise the turn ends.           *)
EndStop ==
  /\ phase = "stopping"
  /\ pending = {}
  /\ active' = (blocked # {})
  /\ idleBlocks' = IF blocked # {} THEN idleBlocks + 1 ELSE 0
  /\ phase' = "agent"
  /\ UNCHANGED <<world, running, marker, pending, blocked, stops>>

Next ==
  \/ Stop
  \/ \E c \in Checks : RunCheck(c)
  \/ EndStop

Spec == Init /\ [][Next]_vars

(* The objections the configurations check: one check objects to two of   *)
(* three states, the other to one, so they block on different stops.      *)
TwoChecksObjections ==
  [c \in Checks |-> IF c = CHOOSE first \in Checks : TRUE
                      THEN States \ {CHOOSE clean \in States : TRUE}
                      ELSE {CHOOSE last \in States \ {CHOOSE clean \in States : TRUE} : TRUE}]

(* After every stop with no background subagent running, every check that *)
(* objects to the state has shown its objection on that very state: it     *)
(* blocked on it now or on an earlier stop (marker holds the state each    *)
(* check last blocked on, in every design).                                *)
EveryObjectionShown ==
  (phase = "agent" /\ stops > 0 /\ ~running) =>
    \A c \in Checks : world \in Objects[c] => marker[c] = world

(* An agent that changes nothing is blocked at most once in a row, so the  *)
(* stop loop always ends.                                                  *)
NoEndlessLoop == idleBlocks <= 1
=============================================================================
