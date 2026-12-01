---------------------------- MODULE BuildGenerations ----------------------------
(***************************************************************************)
(* The background build of a checkout's CodeGraph index and its takeover   *)
(* (#950; `startIndexBuild`, `latestGeneration`,                           *)
(* src/features/codegraph/api/codegraph-build.ts).                         *)
(*                                                                         *)
(* Each build writes its own log, generation n (`<log>.<n>`); readers take *)
(* the highest generation there is. A hook call that finds no generation  *)
(* claims 1; one that finds the highest, n, stale (its build ended without *)
(* an index, or its log went unchanged for 15 minutes) claims n + 1. A     *)
(* claim is an exclusive create (`wx`), so of the calls that saw the same  *)
(* n, one gets n + 1. The winner then lists the generations again: when a  *)
(* higher one exists it gives its claim up (removes its own log) and starts*)
(* nothing; otherwise it starts the build and then removes the older       *)
(* generations by name, one at a time. A start that fails removes its own *)
(* log. No file is removed before a claim.                                 *)
(*                                                                         *)
(* A call may be killed (SIGKILL) at any step; a claimed log whose build   *)
(* never started reads as stale once its claimant is dead. A build ends,   *)
(* or stops, at any time; its log then reads as stale (the model lets it   *)
(* be stale at once, which allows more orders than the clock does).        *)
(*                                                                         *)
(* `Design`:                                                               *)
(*   "kit"       - the design above;                                       *)
(*   "noRecheck" - the winner starts its build without listing the         *)
(*                 generations again.                                      *)
(*                                                                         *)
(* Promise: OneBuild (at most one build runs at a time, so at most one     *)
(* restart per stale generation). "kit" keeps it (BuildGenerations.cfg);   *)
(* "noRecheck" breaks it (BuildGenerationsNoRecheck.cfg): two calls find   *)
(* no log; the first claims 1 and builds while the second stalls; build 1  *)
(* ends, a third call claims 2, builds and removes 1 by name; the stalled  *)
(* call now creates 1, which no longer exists, and starts a second build   *)
(* beside 2's.                                                             *)
(*                                                                         *)
(* Checked: BuildGenerations.cfg, three calls, four generations, two       *)
(* kills; by hand also four calls (about 2.2 million states).              *)
(*                                                                         *)
(* Left out: how long each step takes, the build's own steps, and the     *)
(* contents of a log beyond whether its build runs.                        *)
(***************************************************************************)
EXTENDS Naturals, FiniteSets, TLC

CONSTANTS
  Calls,     \* the hook calls that look at one checkout's build
  MaxGen,    \* the highest generation the model lets a call claim
  MaxKills,  \* how many calls may be killed
  Design     \* "kit" or "noRecheck"

None == "none"

Gens == 1..MaxGen

(* A generation's log: absent, or claimed by a call whose build has not    *)
(* started, or written by a build that runs or is over.                    *)
LogStates == {"absent", "claimed", "running", "over"}

VARIABLES
  log,       \* each generation's log state
  claimant,  \* the call that claimed each generation's log, or None
  pc,        \* each call's step
  seen,      \* the highest generation a call read (0: none)
  mine,      \* the generation a call claimed (0: none)
  alive,     \* whether each call's process lives
  kills      \* how many calls were killed

vars == <<log, claimant, pc, seen, mine, alive, kills>>

Steps == {"read", "check", "create", "recheck", "giveUp", "start", "cleanup", "done"}

TypeOK ==
  /\ log \in [Gens -> LogStates]
  /\ claimant \in [Gens -> Calls \cup {None}]
  /\ pc \in [Calls -> Steps]
  /\ seen \in [Calls -> 0..MaxGen]
  /\ mine \in [Calls -> 0..MaxGen]
  /\ alive \in [Calls -> BOOLEAN]
  /\ kills \in 0..MaxKills

Present == {g \in Gens : log[g] # "absent"}

Highest(S) == CHOOSE g \in S : \A h \in S : h <= g

Live(c) == alive[c] /\ pc[c] # "done"

Goto(c, step) == pc' = [pc EXCEPT ![c] = step]

Init ==
  /\ \E start \in {"absent", "over"} : log = [g \in Gens |-> IF g = 1 THEN start ELSE "absent"]
  /\ claimant = [g \in Gens |-> None]
  /\ pc = [c \in Calls |-> "read"]
  /\ seen = [c \in Calls |-> 0]
  /\ mine = [c \in Calls |-> 0]
  /\ alive = [c \in Calls |-> TRUE]
  /\ kills = 0

(* `latestGeneration`: list the logs and take the highest.                 *)
Read(c) ==
  /\ Live(c) /\ pc[c] = "read"
  /\ seen' = [seen EXCEPT ![c] = IF Present = {} THEN 0 ELSE Highest(Present)]
  /\ Goto(c, "check")
  /\ UNCHANGED <<log, claimant, mine, alive, kills>>

(* `readIndexBuild`: a call claims the next generation where it found none *)
(* or the one it read is stale; a running build, or a log that vanished    *)
(* since the listing, sends it away.                                       *)
Check(c) ==
  /\ Live(c) /\ pc[c] = "check"
  /\ Goto(c, IF seen[c] = 0 \/ log[seen[c]] = "over" THEN "create" ELSE "done")
  /\ UNCHANGED <<log, claimant, seen, mine, alive, kills>>

(* `claimFile`: the exclusive create of generation seen + 1.               *)
Create(c) ==
  /\ Live(c) /\ pc[c] = "create"
  /\ LET next == seen[c] + 1 IN
       IF next <= MaxGen /\ log[next] = "absent"
         THEN /\ log' = [log EXCEPT ![next] = "claimed"]
              /\ claimant' = [claimant EXCEPT ![next] = c]
              /\ mine' = [mine EXCEPT ![c] = next]
              /\ Goto(c, IF Design = "noRecheck" THEN "start" ELSE "recheck")
         ELSE /\ Goto(c, "done") /\ UNCHANGED <<log, claimant, mine>>
  /\ UNCHANGED <<seen, alive, kills>>

(* List again: give the claim up when a higher generation exists.          *)
Recheck(c) ==
  /\ Live(c) /\ pc[c] = "recheck"
  /\ Goto(c, IF \E g \in Present : g > mine[c] THEN "giveUp" ELSE "start")
  /\ UNCHANGED <<log, claimant, seen, mine, alive, kills>>

(* Remove the call's own log by name, as a start that fails does too:     *)
(* whatever that generation's log is by now.                               *)
GiveUp(c) ==
  /\ Live(c) /\ pc[c] = "giveUp"
  /\ log' = [log EXCEPT ![mine[c]] = "absent"]
  /\ claimant' = [claimant EXCEPT ![mine[c]] = None]
  /\ Goto(c, "done")
  /\ UNCHANGED <<seen, mine, alive, kills>>

(* `spawnBuild`: the build starts in the background, or its start fails.  *)
Start(c) ==
  /\ Live(c) /\ pc[c] = "start"
  /\ \/ /\ log[mine[c]] = "claimed" /\ claimant[mine[c]] = c
        /\ log' = [log EXCEPT ![mine[c]] = "running"]
        /\ Goto(c, "cleanup")
     \/ /\ Goto(c, "giveUp") /\ log' = log
  /\ UNCHANGED <<claimant, seen, mine, alive, kills>>

(* Remove the older generations by name, one at a time.                    *)
Cleanup(c) ==
  /\ Live(c) /\ pc[c] = "cleanup"
  /\ LET older == {g \in Present : g < mine[c]} IN
       IF older = {}
         THEN /\ Goto(c, "done") /\ UNCHANGED <<log, claimant>>
         ELSE LET g == CHOOSE h \in older : TRUE IN
                /\ log' = [log EXCEPT ![g] = "absent"]
                /\ claimant' = [claimant EXCEPT ![g] = None]
                /\ pc' = pc
  /\ UNCHANGED <<seen, mine, alive, kills>>

(* A build ends or stops; a claimed log whose claimant died goes stale.    *)
Over(g) ==
  /\ \/ log[g] = "running"
     \/ log[g] = "claimed" /\ claimant[g] # None /\ ~alive[claimant[g]]
  /\ log' = [log EXCEPT ![g] = "over"]
  /\ UNCHANGED <<claimant, pc, seen, mine, alive, kills>>

(* A call is killed; a build it started runs on.                           *)
Kill(c) ==
  /\ Live(c) /\ kills < MaxKills
  /\ alive' = [alive EXCEPT ![c] = FALSE]
  /\ kills' = kills + 1
  /\ UNCHANGED <<log, claimant, pc, seen, mine>>

Next ==
  \/ \E c \in Calls :
       Read(c) \/ Check(c) \/ Create(c) \/ Recheck(c) \/ GiveUp(c) \/ Start(c) \/ Cleanup(c) \/ Kill(c)
  \/ \E g \in Gens : Over(g)

Spec == Init /\ [][Next]_vars

(* At most one build runs at a time.                                       *)
OneBuild ==
  \A g1, g2 \in Gens : (g1 # g2 /\ log[g1] = "running") => log[g2] # "running"

=============================================================================
