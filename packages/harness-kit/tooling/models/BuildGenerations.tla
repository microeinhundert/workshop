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
(* n, one gets n + 1. The winner lists the generations again: when a newer *)
(* one exists it gives the claim up (the claim's release removes its log)  *)
(* and starts nothing. Otherwise it forks the build; a fork that fails     *)
(* before `sh` runs also removes the log. Once the fork returned, the      *)
(* winner lists the generations once and removes the older ones by those  *)
(* names, one at a time. No file is removed before a claim.                *)
(*                                                                         *)
(* A re-listing that fails with a platform error releases the claim (its  *)
(* log removed), as a fork that fails before `sh` runs does. A signal that *)
(* ends `sh` maps to Interrupt at fork or return: the log stays.           *)
(*                                                                         *)
(* A call may be killed (SIGKILL) at any step, and interrupted (its        *)
(* deadline) after its claim, both before and after the fork; either way   *)
(* its log stays, and a claimed log whose build never started reads as     *)
(* stale once its claimant is done or dead. A build ends, or stops, at any *)
(* time; its log then reads as stale. With `Quiet`, a build that still     *)
(* runs may also read as stale, as one that wrote nothing for 15 minutes.  *)
(* The model lets a log be stale at once, which allows more orders than    *)
(* the clock does.                                                         *)
(*                                                                         *)
(* `Design`:                                                               *)
(*   "kit"       - the design above;                                       *)
(*   "noRecheck" - the winner forks its build without listing the          *)
(*                 generations again.                                      *)
(*                                                                         *)
(* Promise: OneBuild (at most one build runs at a time, so at most one     *)
(* restart per stale generation).                                          *)
(*   - BuildGenerations.cfg ("kit", no quiet builds) keeps it.             *)
(*   - BuildGenerationsNoRecheck.cfg breaks it: two calls find no log; the *)
(*     first claims 1 and builds while the second stalls; build 1 ends, a  *)
(*     third call claims 2, builds and removes 1 by name; the stalled call *)
(*     now creates 1, which no longer exists, and starts a second build    *)
(*     beside 2's.                                                         *)
(*   - BuildGenerationsQuiet.cfg ("kit" with quiet builds) breaks it, as   *)
(*     designed: a build that prints nothing for 15 minutes reads as      *)
(*     stale, and the next call starts a second build beside it. CodeGraph *)
(*     prints its progress while it indexes and takes about 20 seconds,   *)
(*     so only a build that hangs is taken over this way.                  *)
(*                                                                         *)
(* Checked: three calls, four generations, two kills; by hand also four    *)
(* calls. Left out: how long each step takes, and the contents of a log    *)
(* beyond whether its build runs.                                          *)
(***************************************************************************)
EXTENDS Naturals, FiniteSets, TLC

CONSTANTS
  Calls,     \* the hook calls that look at one checkout's build
  MaxGen,    \* the highest generation the model lets a call claim
  MaxKills,  \* how many calls may be killed
  Quiet,     \* whether a running build may read as stale
  Design     \* "kit" or "noRecheck"

None == "none"

Gens == 1..MaxGen

(* A generation's log: absent; claimed by a call whose build has not       *)
(* started; written by a build that runs (and reads as running, or, being  *)
(* "quiet", as stale); or over, its build ended or stopped.                *)
LogStates == {"absent", "claimed", "running", "quiet", "over"}

Runs == {"running", "quiet"}

VARIABLES
  log,       \* each generation's log state
  claimant,  \* the call that claimed each generation's log, or None
  pc,        \* each call's step
  seen,      \* the highest generation a call read (0: none)
  mine,      \* the generation a call claimed (0: none)
  doomed,    \* the older generations a call listed to remove
  alive,     \* whether each call's process lives
  kills      \* how many calls were killed

vars == <<log, claimant, pc, seen, mine, doomed, alive, kills>>

Steps == {"read", "check", "create", "recheck", "release", "fork", "return", "list", "cleanup", "done"}

TypeOK ==
  /\ log \in [Gens -> LogStates]
  /\ claimant \in [Gens -> Calls \cup {None}]
  /\ pc \in [Calls -> Steps]
  /\ seen \in [Calls -> 0..MaxGen]
  /\ mine \in [Calls -> 0..MaxGen]
  /\ doomed \in [Calls -> SUBSET Gens]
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
  /\ doomed = [c \in Calls |-> {}]
  /\ alive = [c \in Calls |-> TRUE]
  /\ kills = 0

(* `latestGeneration`: list the logs and take the highest.                 *)
Read(c) ==
  /\ Live(c) /\ pc[c] = "read"
  /\ seen' = [seen EXCEPT ![c] = IF Present = {} THEN 0 ELSE Highest(Present)]
  /\ Goto(c, "check")
  /\ UNCHANGED <<log, claimant, mine, doomed, alive, kills>>

(* `readIndexBuild`: a call claims the next generation where it found none *)
(* or the one it read reads as stale; a running build, or a log that       *)
(* vanished since the listing, sends it away.                              *)
Check(c) ==
  /\ Live(c) /\ pc[c] = "check"
  /\ Goto(c, IF seen[c] = 0 \/ log[seen[c]] \in {"over", "quiet"} THEN "create" ELSE "done")
  /\ UNCHANGED <<log, claimant, seen, mine, doomed, alive, kills>>

(* `claimLog`: the exclusive create of generation seen + 1.                *)
Create(c) ==
  /\ Live(c) /\ pc[c] = "create"
  /\ LET next == seen[c] + 1 IN
       IF next <= MaxGen /\ log[next] = "absent"
         THEN /\ log' = [log EXCEPT ![next] = "claimed"]
              /\ claimant' = [claimant EXCEPT ![next] = c]
              /\ mine' = [mine EXCEPT ![c] = next]
              /\ Goto(c, IF Design = "noRecheck" THEN "fork" ELSE "recheck")
         ELSE /\ Goto(c, "done") /\ UNCHANGED <<log, claimant, mine>>
  /\ UNCHANGED <<seen, doomed, alive, kills>>

(* List again: give the claim up when a newer generation exists; a       *)
(* listing that fails (a platform error) releases the claim too.          *)
Recheck(c) ==
  /\ Live(c) /\ pc[c] = "recheck"
  /\ \/ Goto(c, IF \E g \in Present : g > mine[c] THEN "release" ELSE "fork")
     \/ Goto(c, "release")
  /\ UNCHANGED <<log, claimant, seen, mine, doomed, alive, kills>>

(* The claim's release removes the call's own log by name, whatever that  *)
(* generation's log is by now: after giving up, or after a fork that      *)
(* failed before `sh` ran.                                                 *)
Release(c) ==
  /\ Live(c) /\ pc[c] = "release"
  /\ log' = [log EXCEPT ![mine[c]] = "absent"]
  /\ claimant' = [claimant EXCEPT ![mine[c]] = None]
  /\ Goto(c, "done")
  /\ UNCHANGED <<seen, mine, doomed, alive, kills>>

(* `spawnBuild`: the build forks into the background, or the fork fails    *)
(* before `sh` runs. The code does not check that the log is still its.   *)
Fork(c) ==
  /\ Live(c) /\ pc[c] = "fork"
  /\ \/ /\ log' = [log EXCEPT ![mine[c]] = "running"]
        /\ Goto(c, "return")
     \/ /\ Goto(c, "release") /\ log' = log
  /\ UNCHANGED <<claimant, seen, mine, doomed, alive, kills>>

(* The fork's start script returns.                                        *)
Return(c) ==
  /\ Live(c) /\ pc[c] = "return"
  /\ Goto(c, "list")
  /\ UNCHANGED <<log, claimant, seen, mine, doomed, alive, kills>>

(* `removeOlder`: list once, then remove those names one at a time.        *)
List(c) ==
  /\ Live(c) /\ pc[c] = "list"
  /\ doomed' = [doomed EXCEPT ![c] = {g \in Present : g < mine[c]}]
  /\ Goto(c, "cleanup")
  /\ UNCHANGED <<log, claimant, seen, mine, alive, kills>>

Cleanup(c) ==
  /\ Live(c) /\ pc[c] = "cleanup"
  /\ IF doomed[c] = {}
       THEN /\ Goto(c, "done") /\ UNCHANGED <<log, claimant, doomed>>
       ELSE \E g \in doomed[c] :
              /\ log' = [log EXCEPT ![g] = "absent"]
              /\ claimant' = [claimant EXCEPT ![g] = None]
              /\ doomed' = [doomed EXCEPT ![c] = @ \ {g}]
              /\ pc' = pc
  /\ UNCHANGED <<seen, mine, alive, kills>>

(* The Policy's deadline interrupts a call after its claim: the release   *)
(* leaves the log, claimed or written by a forked build, as it is.         *)
Interrupt(c) ==
  /\ Live(c) /\ pc[c] \in {"recheck", "fork", "return", "list", "cleanup"}
  /\ Goto(c, "done")
  /\ UNCHANGED <<log, claimant, seen, mine, doomed, alive, kills>>

(* A build ends or stops; with `Quiet`, a running one goes quiet; a         *)
(* claimed log whose claimant is done or dead without a build goes stale.  *)
Over(g) ==
  /\ \/ /\ log[g] \in Runs /\ log' = [log EXCEPT ![g] = "over"]
     \/ /\ Quiet /\ log[g] = "running" /\ log' = [log EXCEPT ![g] = "quiet"]
     \/ /\ log[g] = "claimed" /\ claimant[g] # None
        /\ (~alive[claimant[g]] \/ pc[claimant[g]] = "done")
        /\ log' = [log EXCEPT ![g] = "over"]
  /\ UNCHANGED <<claimant, pc, seen, mine, doomed, alive, kills>>

(* A call is killed; a build it forked runs on.                            *)
Kill(c) ==
  /\ Live(c) /\ kills < MaxKills
  /\ alive' = [alive EXCEPT ![c] = FALSE]
  /\ kills' = kills + 1
  /\ UNCHANGED <<log, claimant, pc, seen, mine, doomed>>

Next ==
  \/ \E c \in Calls :
       \/ Read(c) \/ Check(c) \/ Create(c) \/ Recheck(c) \/ Release(c) \/ Fork(c) \/ Return(c)
       \/ List(c) \/ Cleanup(c) \/ Interrupt(c) \/ Kill(c)
  \/ \E g \in Gens : Over(g)

Spec == Init /\ [][Next]_vars

(* At most one build runs at a time.                                       *)
OneBuild ==
  \A g1, g2 \in Gens : (g1 # g2 /\ log[g1] \in Runs) => log[g2] \notin Runs

=============================================================================
