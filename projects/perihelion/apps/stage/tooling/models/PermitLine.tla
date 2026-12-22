------------------------------ MODULE PermitLine ------------------------------
(***************************************************************************)
(* The fair permit line the engine runs of a host take their turns on      *)
(* (`withPermit`, src/shared/api/permit-line.ts).                          *)
(*                                                                         *)
(* A request writes a ticket into the line's folder, named after its       *)
(* arrival, and looks at the folder on an interval. Once fewer requests    *)
(* than the line has permits are ahead of it (an earlier ticket, or a      *)
(* permit whatever its arrival), it raises a permit under its own name and *)
(* looks again: it runs only where fewer others than permits have one      *)
(* raised, and withdraws its own otherwise, to look again an interval      *)
(* later. A request that ends takes its two files with it. The files of a  *)
(* request whose process is gone are removed by whoever meets them.        *)
(*                                                                         *)
(* No two requests ever write one name, so what a request judges gone      *)
(* stays gone, and its removal cannot take a live request's file. A        *)
(* request that runs raised its permit before it looked and found too few  *)
(* others, so of any that run together the last to look saw all the rest.  *)
(*                                                                         *)
(* A look reads the folder entry by entry, while the others go on: `Scan`  *)
(* is one step per other request, which reads its files and judges its     *)
(* process. Around the requests the world goes on: a process is killed at  *)
(* any step, its id is given to another process, a request is stopped by   *)
(* its maximum wait or a signal while it waits or runs.                    *)
(*                                                                         *)
(* `Design` names how the line decides:                                    *)
(*   "line"          - the design above;                                   *)
(*   "noSecondLook"  - a request runs as soon as it raised its permit;     *)
(*   "interruptible" - a request may be stopped while it writes its        *)
(*                     permit, which then lands after the request has      *)
(*                     taken its files with it;                            *)
(*   "idAlone"       - a process is judged by its id alone, so a killed    *)
(*                     request whose id was given on seems to live.        *)
(*                                                                         *)
(* Promises: Exclusive (no more requests run at once than there are        *)
(* permits), Kept (no request's file is taken by another while it lives),  *)
(* Clean (a request that ended leaves no file) and Served (every request   *)
(* that waits runs, where none is stopped). "line" keeps all four;         *)
(* "noSecondLook" breaks Exclusive (PermitLineNoSecondLook.cfg),           *)
(* "interruptible" breaks Clean (PermitLineInterruptible.cfg) and          *)
(* "idAlone" breaks Served (PermitLineIdAlone.cfg).                        *)
(*                                                                         *)
(* Left out: a folder removed by hand, which a waiting request makes again *)
(* with its ticket; the time a look waits; and that a file is written      *)
(* whole (`writeFileAtomic`), so no request reads half a record.           *)
(***************************************************************************)
EXTENDS Naturals, FiniteSets

CONSTANTS
  Requests,       \* the requests, numbered in the order of their arrival
  Permits,        \* how many may run at once
  MaxKills,       \* how many processes may be killed
  MaxStops,       \* how many requests may be stopped
  Design          \* "line", "noSecondLook", "interruptible" or "idAlone"

VARIABLES
  tickets,   \* the requests whose ticket is in the folder
  raised,    \* the requests whose permit is in the folder
  pc,        \* each request's step
  unseen,    \* the other requests a look has not read yet
  ahead,     \* how many a look found ahead so far
  late,      \* the requests whose permit is still being written after they were stopped
  alive,     \* whether each request's process lives
  recycled,  \* the killed processes whose id another process has now
  kills, stops

vars == <<tickets, raised, pc, unseen, ahead, late, alive, recycled, kills, stops>>

Steps == {"arrive", "look", "raise", "lookAgain", "withdraw", "run", "lower", "leave", "done"}

TypeOK ==
  /\ tickets \subseteq Requests
  /\ raised \subseteq Requests
  /\ pc \in [Requests -> Steps]
  /\ unseen \in [Requests -> SUBSET Requests]
  /\ ahead \in [Requests -> 0..Cardinality(Requests)]
  /\ late \subseteq Requests
  /\ alive \in [Requests -> BOOLEAN]
  /\ recycled \subseteq Requests
  /\ kills \in 0..MaxKills
  /\ stops \in 0..MaxStops

Others(r) == Requests \ {r}

Init ==
  /\ tickets = {}
  /\ raised = {}
  /\ pc = [r \in Requests |-> "arrive"]
  /\ unseen = [r \in Requests |-> Others(r)]
  /\ ahead = [r \in Requests |-> 0]
  /\ late = {}
  /\ alive = [r \in Requests |-> TRUE]
  /\ recycled = {}
  /\ kills = 0
  /\ stops = 0

(* `livesSince`: the process has the id and started before the ticket;         *)
(* "idAlone" asks for the id alone.                                        *)
SeemsLive(r) == IF alive[r] THEN TRUE ELSE Design = "idAlone" /\ r \in recycled

World == UNCHANGED <<late, alive, recycled, kills, stops>>

(* A look starts over: every other request is still to be read.            *)
Afresh(r) == /\ unseen' = [unseen EXCEPT ![r] = Others(r)]
             /\ ahead' = [ahead EXCEPT ![r] = 0]

(* `writeTicket`.                                                          *)
Arrive(r) ==
  /\ alive[r] /\ pc[r] = "arrive"
  /\ tickets' = tickets \cup {r}
  /\ pc' = [pc EXCEPT ![r] = "look"]
  /\ UNCHANGED <<raised, unseen, ahead>> /\ World

(* `otherRequests`: read the files of one other request and judge its      *)
(* process; the files of one that is gone are removed. The first look      *)
(* counts a permit or an earlier ticket, the second a permit alone.        *)
Scan(r, other) ==
  /\ alive[r] /\ pc[r] \in {"look", "lookAgain"} /\ other \in unseen[r]
  /\ unseen' = [unseen EXCEPT ![r] = @ \ {other}]
  /\ LET isAhead == IF other \in raised THEN TRUE ELSE pc[r] = "look" /\ other \in tickets /\ other < r
     IN ahead' = [ahead EXCEPT ![r] = IF isAhead /\ SeemsLive(other) THEN @ + 1 ELSE @]
  /\ IF SeemsLive(other)
       THEN UNCHANGED <<tickets, raised>>
       ELSE tickets' = tickets \ {other} /\ raised' = raised \ {other}
  /\ UNCHANGED pc /\ World

(* `checkTurn`: raise a permit where fewer requests than permits are       *)
(* ahead, else wait an interval and look again.                            *)
Decide(r) ==
  /\ alive[r] /\ pc[r] = "look" /\ unseen[r] = {}
  /\ pc' = [pc EXCEPT ![r] = IF ahead[r] < Permits THEN "raise" ELSE "look"]
  /\ Afresh(r) /\ UNCHANGED <<tickets, raised>> /\ World

(* `raisePermit`.                                                          *)
Raise(r) ==
  /\ alive[r] /\ pc[r] = "raise"
  /\ raised' = raised \cup {r}
  /\ pc' = [pc EXCEPT ![r] = IF Design = "noSecondLook" THEN "run" ELSE "lookAgain"]
  /\ UNCHANGED <<tickets, unseen, ahead>> /\ World

(* `takeTurn`: run where fewer others than permits have one raised, else   *)
(* take the permit back (`withdrawPermit`).                                *)
DecideAgain(r) ==
  /\ alive[r] /\ pc[r] = "lookAgain" /\ unseen[r] = {}
  /\ pc' = [pc EXCEPT ![r] = IF ahead[r] < Permits THEN "run" ELSE "withdraw"]
  /\ Afresh(r) /\ UNCHANGED <<tickets, raised>> /\ World

Withdraw(r) ==
  /\ alive[r] /\ pc[r] = "withdraw"
  /\ raised' = raised \ {r}
  /\ pc' = [pc EXCEPT ![r] = "look"]
  /\ UNCHANGED <<tickets, unseen, ahead>> /\ World

(* The work ends, and `leaveLine` removes the permit, then the ticket.     *)
Finish(r) ==
  /\ alive[r] /\ pc[r] = "run"
  /\ pc' = [pc EXCEPT ![r] = "lower"]
  /\ UNCHANGED <<tickets, raised, unseen, ahead>> /\ World

Lower(r) ==
  /\ alive[r] /\ pc[r] = "lower"
  /\ raised' = raised \ {r}
  /\ pc' = [pc EXCEPT ![r] = "leave"]
  /\ UNCHANGED <<tickets, unseen, ahead>> /\ World

Leave(r) ==
  /\ alive[r] /\ pc[r] = "leave"
  /\ tickets' = tickets \ {r}
  /\ pc' = [pc EXCEPT ![r] = "done"]
  /\ UNCHANGED <<raised, unseen, ahead>> /\ World

(* The maximum wait or a signal stops a request between two looks or while *)
(* it runs: a look with what it writes is uninterruptible. "interruptible" *)
(* stops it while it writes its permit, and the write still lands.         *)
Stop(r) ==
  /\ alive[r] /\ stops < MaxStops
  /\ \/ pc[r] = "look" /\ unseen[r] = Others(r)
     \/ pc[r] = "run"
     \/ Design = "interruptible" /\ pc[r] = "raise"
  /\ stops' = stops + 1
  /\ late' = IF pc[r] = "raise" THEN late \cup {r} ELSE late
  /\ pc' = [pc EXCEPT ![r] = "lower"]
  /\ Afresh(r)
  /\ UNCHANGED <<tickets, raised, alive, recycled, kills>>

LandLate(r) ==
  /\ r \in late /\ alive[r]
  /\ late' = late \ {r}
  /\ raised' = raised \cup {r}
  /\ UNCHANGED <<tickets, pc, unseen, ahead, alive, recycled, kills, stops>>

(* A process is killed: no finalizer runs, its files stay.                 *)
Kill(r) ==
  /\ alive[r] /\ pc[r] \notin {"arrive", "done"} /\ kills < MaxKills
  /\ alive' = [alive EXCEPT ![r] = FALSE]
  /\ kills' = kills + 1
  /\ UNCHANGED <<tickets, raised, pc, unseen, ahead, late, recycled, stops>>

(* The system gives a killed process's id to another process.              *)
Recycle(r) ==
  /\ ~alive[r] /\ r \notin recycled
  /\ recycled' = recycled \cup {r}
  /\ UNCHANGED <<tickets, raised, pc, unseen, ahead, late, alive, kills, stops>>

(* The steps a request takes by itself.                                    *)
Proceed(r) ==
  \/ \E other \in Requests : Scan(r, other)
  \/ Decide(r) \/ Raise(r) \/ DecideAgain(r) \/ Withdraw(r)
  \/ Finish(r) \/ Lower(r) \/ Leave(r)

Next ==
  \E r \in Requests :
    Arrive(r) \/ Proceed(r) \/ Stop(r) \/ LandLate(r) \/ Kill(r) \/ Recycle(r)

Spec == Init /\ [][Next]_vars

(* A request that arrived takes its steps, and its work ends.              *)
FairSpec == Spec /\ \A r \in Requests : WF_vars(Proceed(r))

Running == {r \in Requests : alive[r] /\ pc[r] = "run"}

Exclusive == Cardinality(Running) <= Permits

Kept ==
  \A r \in Requests :
    alive[r] => /\ pc[r] \in {"look", "raise", "lookAgain", "withdraw", "run", "lower", "leave"} => r \in tickets
                /\ pc[r] \in {"lookAgain", "withdraw", "run"} => r \in raised

Clean ==
  \A r \in Requests :
    (alive[r] /\ pc[r] = "done") => (r \notin tickets /\ r \notin raised)

Served ==
  \A r \in Requests :
    pc[r] = "look" ~> (pc[r] = "run" \/ ~alive[r])

=============================================================================
