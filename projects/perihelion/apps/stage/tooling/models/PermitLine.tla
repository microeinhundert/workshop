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
(* request that is gone are removed by whoever meets them.                 *)
(*                                                                         *)
(* A request that runs has an engine program at work, a process of its     *)
(* own, which may outlive it: where the request's process is killed, and   *)
(* where the request ends without having seen its program end, as one      *)
(* whose exit the system does not tell or whose kill it refuses. Such a    *)
(* request leaves its files on the line. It is gone only once both its     *)
(* process and its program are: until then its permit holds, and a program *)
(* that nobody attends is ended by whoever meets it.                       *)
(*                                                                         *)
(* No two requests ever write one name, so what a request judges gone      *)
(* stays gone, and its removal cannot take a live request's file. A        *)
(* request that runs raised its permit before it looked and found too few  *)
(* others, so of any that run together the last to look saw all the rest.  *)
(*                                                                         *)
(* A look reads the folder entry by entry, while the others go on: `Scan`  *)
(* is one step per other request, which reads its files and judges it.     *)
(* Around the requests the world goes on: a process is killed at any step, *)
(* its id is given to another process, a request is stopped at any step by *)
(* its maximum wait, a signal or a failure, and the files of one that ends *)
(* stay, both or the ticket alone, where the system refuses to remove them.*)
(*                                                                         *)
(* `Design` names how the line decides:                                    *)
(*   "line"          - the design above;                                   *)
(*   "noSecondLook"  - a request runs as soon as it raised its permit;     *)
(*   "interruptible" - a request may be stopped while it writes its        *)
(*                     permit, which then lands after the request has      *)
(*                     taken its files with it;                            *)
(*   "idAlone"       - a process is judged by its id alone, so a killed    *)
(*                     request whose id was given on seems to live;        *)
(*   "processAlone"  - a request is gone once its process is, whatever its *)
(*                     engine program does;                                *)
(*   "takesPlace"    - a request that did not see its program end takes    *)
(*                     its files with it all the same.                     *)
(*                                                                         *)
(* Promises: Exclusive (no more requests and programs run at once than     *)
(* there are permits), Kept (no request's file is taken by another while   *)
(* it lives), Clean (a request that ended leaves a file only where its     *)
(* program runs on or the system refused the removal) and Served (every    *)
(* request that waits runs, where none is stopped). "line" keeps all four; *)
(* "noSecondLook" breaks Exclusive (PermitLineNoSecondLook.cfg),           *)
(* "interruptible" breaks Clean (PermitLineInterruptible.cfg), "idAlone"   *)
(* breaks Served (PermitLineIdAlone.cfg), "processAlone" and "takesPlace"  *)
(* break Exclusive (PermitLineProcessAlone.cfg, PermitLineTakesPlace.cfg). *)
(*                                                                         *)
(* Left out, each with what it costs the code:                             *)
(*   - A gone request that seems to live for longer. The code cannot tell  *)
(*     a process that took a killed one's id within a minute of the        *)
(*     request's arrival, and takes a process or a program for alive where *)
(*     the process list does not answer. It then waits: Served holds only  *)
(*     once the list answers or that process ends, else the wait ends in   *)
(*     the busy failure. Exclusive and Kept hold all the same, and Clean   *)
(*     but for one case: a request that did not see its program end, and   *)
(*     that the list does not answer as it leaves, keeps its files though  *)
(*     that program may have ended by then. The next look the list answers *)
(*     removes them.                                                       *)
(*   - A program nobody ends. `Served` takes every program to end; an      *)
(*     editor or a game its command line left is ended by the person at it *)
(*     alone, and until then every wait ends in the busy failure.          *)
(*   - The wall clock. Arrivals are numbered here; a clock set back lets a *)
(*     later request sort before an earlier one, which costs the order,    *)
(*     never a raised permit.                                              *)
(*   - A folder that cannot be read or written, a permit the system does   *)
(*     not let a request withdraw included: the request fails, which is    *)
(*     `Stop` at that step. A folder removed by hand, which a waiting      *)
(*     request makes again with its ticket; the time a look waits; and     *)
(*     that a file is written whole (`writeFileAtomic`), so no request     *)
(*     reads half a record.                                                *)
(***************************************************************************)
EXTENDS Naturals, FiniteSets

CONSTANTS
  Requests,       \* the requests, numbered in the order of their arrival
  Permits,        \* how many may run at once
  MaxKills,       \* how many processes may be killed
  MaxStops,       \* how many requests may be stopped
  MaxRefusals,    \* how many requests the system may refuse a removal
  MaxLosses,      \* how many requests may end without seeing their program end
  Design          \* "line" or one of the mutants above

VARIABLES
  tickets,   \* the requests whose ticket is in the folder
  raised,    \* the requests whose permit is in the folder
  pc,        \* each request's step
  unseen,    \* the other requests a look has not read yet
  ahead,     \* how many a look found ahead so far
  late,      \* the requests whose permit is still being written after they were stopped
  alive,     \* whether each request's process lives
  engines,   \* the requests whose engine program runs
  recycled,  \* the killed processes whose id another process has now
  refused,   \* the requests that ended with a removal the system refused
  lost,      \* the requests that ended without seeing their program end
  kills, stops

vars == <<tickets, raised, pc, unseen, ahead, late, alive, engines, recycled, refused, lost, kills, stops>>

Steps == {"arrive", "look", "raise", "lookAgain", "withdraw", "start", "run", "lower", "leave", "done"}

TypeOK ==
  /\ tickets \subseteq Requests
  /\ raised \subseteq Requests
  /\ pc \in [Requests -> Steps]
  /\ unseen \in [Requests -> SUBSET Requests]
  /\ ahead \in [Requests -> 0..Cardinality(Requests)]
  /\ late \subseteq Requests
  /\ alive \in [Requests -> BOOLEAN]
  /\ engines \subseteq Requests
  /\ recycled \subseteq Requests
  /\ refused \subseteq Requests
  /\ lost \subseteq Requests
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
  /\ engines = {}
  /\ recycled = {}
  /\ refused = {}
  /\ lost = {}
  /\ kills = 0
  /\ stops = 0

(* The requests that ended and left files on the line.                     *)
Left == {r \in Requests : pc[r] = "done" /\ r \in refused \cup lost}

(* What a look may judge of a request's process (`isLive`). A process that *)
(* lives and left the request's files tells its own requests that it has   *)
(* it no more, and every other process, which sees the process alone, that *)
(* it is there still.                                                      *)
IsThere(r) ==
  IF ~alive[r] THEN {Design = "idAlone" /\ r \in recycled}
  ELSE IF r \in Left THEN {TRUE, FALSE}
  ELSE {TRUE}

(* What it judges of the request (`liveHolder`): its process has it, or    *)
(* the engine program it started still runs. The two are read in this      *)
(* order: a process that has a request no more starts no program for it,   *)
(* so what is read cannot turn.                                            *)
Judged(r) == {there \/ (Design # "processAlone" /\ r \in engines) : there \in IsThere(r)}

World == UNCHANGED <<late, alive, engines, recycled, refused, lost, kills, stops>>

(* A look starts over: every other request is still to be read.            *)
Afresh(r) == /\ unseen' = [unseen EXCEPT ![r] = Others(r)]
             /\ ahead' = [ahead EXCEPT ![r] = 0]

(* `writeTicket`.                                                          *)
Arrive(r) ==
  /\ alive[r] /\ pc[r] = "arrive"
  /\ tickets' = tickets \cup {r}
  /\ pc' = [pc EXCEPT ![r] = "look"]
  /\ UNCHANGED <<raised, unseen, ahead>> /\ World

(* `otherRequests`: read the files of one other request and judge it; the  *)
(* files of one that is gone are removed. The first look counts a permit   *)
(* or an earlier ticket, the second a permit alone.                        *)
Scan(r, other) ==
  /\ alive[r] /\ pc[r] \in {"look", "lookAgain"} /\ other \in unseen[r]
  /\ unseen' = [unseen EXCEPT ![r] = @ \ {other}]
  /\ \E isLive \in Judged(other) :
       LET isAhead == IF other \in raised THEN TRUE ELSE pc[r] = "look" /\ other \in tickets /\ other < r
       IN /\ ahead' = [ahead EXCEPT ![r] = IF isAhead /\ isLive THEN @ + 1 ELSE @]
          /\ tickets' = IF isLive THEN tickets ELSE tickets \ {other}
          /\ raised' = IF isLive THEN raised ELSE raised \ {other}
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
  /\ pc' = [pc EXCEPT ![r] = IF Design = "noSecondLook" THEN "start" ELSE "lookAgain"]
  /\ UNCHANGED <<tickets, unseen, ahead>> /\ World

(* `takeTurn`: run where fewer others than permits have one raised, else   *)
(* take the permit back (`withdrawPermit`).                                *)
DecideAgain(r) ==
  /\ alive[r] /\ pc[r] = "lookAgain" /\ unseen[r] = {}
  /\ pc' = [pc EXCEPT ![r] = IF ahead[r] < Permits THEN "start" ELSE "withdraw"]
  /\ Afresh(r) /\ UNCHANGED <<tickets, raised>> /\ World

Withdraw(r) ==
  /\ alive[r] /\ pc[r] = "withdraw"
  /\ raised' = raised \ {r}
  /\ pc' = [pc EXCEPT ![r] = "look"]
  /\ UNCHANGED <<tickets, unseen, ahead>> /\ World

(* The work starts its engine program, marked with the request's name.     *)
Start(r) ==
  /\ alive[r] /\ pc[r] = "start"
  /\ engines' = engines \cup {r}
  /\ pc' = [pc EXCEPT ![r] = "run"]
  /\ UNCHANGED <<tickets, raised, unseen, ahead, late, alive, recycled, refused, lost, kills, stops>>

(* The program ends: by itself, by its own limits, or, where its request   *)
(* has ended and nobody attends it, by whoever met it.                     *)
End(r) ==
  /\ r \in engines
  /\ engines' = engines \ {r}
  /\ UNCHANGED <<tickets, raised, pc, unseen, ahead, late, alive, recycled, refused, lost, kills, stops>>

(* The work ends once it saw its program end, and `leaveLine` removes the  *)
(* permit, then the ticket.                                                *)
Finish(r) ==
  /\ alive[r] /\ pc[r] = "run" /\ r \notin engines
  /\ pc' = [pc EXCEPT ![r] = "lower"]
  /\ UNCHANGED <<tickets, raised, unseen, ahead>> /\ World

(* The work ends while its program runs, whose end it did not see: the     *)
(* system does not tell it, or refused to end the program as the work was  *)
(* stopped. `leaveLine` finds the program and leaves both files.           *)
Lose(r) ==
  /\ alive[r] /\ pc[r] = "run" /\ r \in engines /\ Cardinality(lost) < MaxLosses
  /\ lost' = lost \cup {r}
  /\ pc' = [pc EXCEPT ![r] = IF Design = "takesPlace" THEN "lower" ELSE "done"]
  /\ UNCHANGED <<tickets, raised, unseen, ahead, late, alive, engines, recycled, refused, kills, stops>>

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

(* The system refuses the removal of the permit, after which the ticket is *)
(* not tried, so that both stay, or that of the ticket, which stays alone. *)
Refuse(r) ==
  /\ alive[r] /\ pc[r] \in {"lower", "leave"} /\ Cardinality(refused) < MaxRefusals
  /\ refused' = refused \cup {r}
  /\ pc' = [pc EXCEPT ![r] = "done"]
  /\ UNCHANGED <<tickets, raised, unseen, ahead, late, alive, engines, recycled, lost, kills, stops>>

(* The maximum wait, a signal or a failure stops a request at any step but *)
(* in the middle of a write, which is uninterruptible; the program of one  *)
(* that runs is ended first (where it is not, `Lose`). "interruptible"     *)
(* stops it in the middle of writing its permit, and the write still       *)
(* lands.                                                                  *)
Stop(r) ==
  /\ alive[r] /\ stops < MaxStops
  /\ pc[r] \in {"look", "raise", "lookAgain", "withdraw", "start", "run"}
  /\ stops' = stops + 1
  /\ late' = IF Design = "interruptible" /\ pc[r] = "raise" THEN late \cup {r} ELSE late
  /\ engines' = engines \ {r}
  /\ pc' = [pc EXCEPT ![r] = "lower"]
  /\ Afresh(r)
  /\ UNCHANGED <<tickets, raised, alive, recycled, refused, lost, kills>>

LandLate(r) ==
  /\ r \in late /\ alive[r]
  /\ late' = late \ {r}
  /\ raised' = raised \cup {r}
  /\ UNCHANGED <<tickets, pc, unseen, ahead, alive, engines, recycled, refused, lost, kills, stops>>

(* A process is killed: no finalizer runs, its files and its program stay. *)
Kill(r) ==
  /\ alive[r] /\ pc[r] \notin {"arrive", "done"} /\ kills < MaxKills
  /\ alive' = [alive EXCEPT ![r] = FALSE]
  /\ kills' = kills + 1
  /\ UNCHANGED <<tickets, raised, pc, unseen, ahead, late, engines, recycled, refused, lost, stops>>

(* The process of a request that left files ends in its own time, which is *)
(* when the requests of other processes find the request's process gone.   *)
Exit(r) ==
  /\ alive[r] /\ r \in Left
  /\ alive' = [alive EXCEPT ![r] = FALSE]
  /\ UNCHANGED <<tickets, raised, pc, unseen, ahead, late, engines, recycled, refused, lost, kills, stops>>

(* The system gives the id of a process that is gone to another process.   *)
Recycle(r) ==
  /\ ~alive[r] /\ r \notin recycled
  /\ recycled' = recycled \cup {r}
  /\ UNCHANGED <<tickets, raised, pc, unseen, ahead, late, alive, engines, refused, lost, kills, stops>>

(* The steps a request takes by itself.                                    *)
Proceed(r) ==
  \/ \E other \in Requests : Scan(r, other)
  \/ Decide(r) \/ Raise(r) \/ DecideAgain(r) \/ Withdraw(r)
  \/ Start(r) \/ Finish(r) \/ Lower(r) \/ Leave(r)

Next ==
  \E r \in Requests :
    \/ Arrive(r) \/ Proceed(r) \/ End(r) \/ Lose(r) \/ Refuse(r) \/ Stop(r)
    \/ LandLate(r) \/ Kill(r) \/ Exit(r) \/ Recycle(r)

Spec == Init /\ [][Next]_vars

(* A request that arrived takes its steps, every program ends, and so does *)
(* the process of a request that left files.                               *)
FairSpec == Spec /\ \A r \in Requests : WF_vars(Proceed(r)) /\ WF_vars(End(r)) /\ WF_vars(Exit(r))

Running == {r \in Requests : IF r \in engines THEN TRUE ELSE alive[r] /\ pc[r] \in {"start", "run"}}

Exclusive == Cardinality(Running) <= Permits

Kept ==
  \A r \in Requests :
    alive[r] => /\ pc[r] \in {"look", "raise", "lookAgain", "withdraw", "start", "run", "lower", "leave"} => r \in tickets
                /\ pc[r] \in {"lookAgain", "withdraw", "start", "run"} => r \in raised

Clean ==
  \A r \in Requests :
    (alive[r] /\ pc[r] = "done" /\ r \notin Left) => (r \notin tickets /\ r \notin raised)

Served ==
  \A r \in Requests :
    pc[r] = "look" ~> (pc[r] = "run" \/ ~alive[r])

=============================================================================
