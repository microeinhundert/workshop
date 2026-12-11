--------------------------------- MODULE Claim ---------------------------------
(***************************************************************************)
(* The claim of a task: which run may work an issue (#1756, ADR 0029).      *)
(*                                                                         *)
(* GitHub offers no compare-and-swap on a comment, and a cloud session may  *)
(* not create a git ref through the REST API, so a claim is a comment that  *)
(* is never edited (`claimTask`, src/features/claim/api/claim-task.ts):     *)
(*                                                                         *)
(*   1. A run posts a claim comment that names it. GitHub gives the comment *)
(*      its id, higher than every earlier one, and its creation time; the   *)
(*      claim is live from then for a fixed time (`TTL`), by GitHub's clock.*)
(*   2. After a settle delay the run lists the issue's claim comments. The  *)
(*      holder of the task is the run of the live claim with the lowest id, *)
(*      so the run holds the task when every live claim below its own is    *)
(*      its own. Otherwise it deletes the claim it just posted.             *)
(*   3. A holder that needs more time posts another claim before its last   *)
(*      one expires and decides the same way (a renewal). Losing a renewal  *)
(*      removes the new claim only: the run holds until the claim it won.   *)
(*   4. A run that is done deletes its claims. A run that dies leaves them, *)
(*      and they free the task when they expire. Anyone may delete an       *)
(*      expired claim.                                                      *)
(*   5. A holder writes the issue's state only while its claim has more     *)
(*      than `Margin` left, and a write lands within `Margin` of that look  *)
(*      at the clock.                                                       *)
(*                                                                         *)
(* Around the runs the world goes on: time passes, a run may die at any     *)
(* step, and a comment GitHub accepted shows in a listing only later.       *)
(*                                                                         *)
(* `Design` names how the kit decides:                                      *)
(*   "kit"      - the design above;                                         *)
(*   "noList"   - a run holds the task once its claim is posted, without    *)
(*                listing the others;                                       *)
(*   "noSettle" - a run decides from a listing that may miss a claim with   *)
(*                a lower id which GitHub accepted but does not show yet;   *)
(*   "noMargin" - a holder writes while its claim is live at all.           *)
(*                                                                         *)
(* Promises: Sound (a run that believes it holds the task is the holder)    *)
(* and SafeWrite (a state write lands only while its run is the holder).    *)
(* "kit" keeps both; "noList" and "noSettle" break Sound (ClaimNoList.cfg,  *)
(* ClaimNoSettle.cfg), "noMargin" breaks SafeWrite (ClaimNoMargin.cfg).     *)
(*                                                                         *)
(* Assumed, not proven: a listing made after the settle delay shows every   *)
(* claim with a lower id than the run's own ("kit" waits for them; the      *)
(* code waits a fixed delay, and a holder looks at the claims again before  *)
(* every state write); a write lands within `Margin` of the look at the     *)
(* clock; a run's clock agrees with GitHub's within `Margin` (the model    *)
(* has one clock, the code compares its own with a claim's creation time   *)
(* and never reads a time before the claim it just posted). Left out: liveness (a run that loses tries again at the next      *)
(* sweep), and a claim deleted by hand.                                     *)
(***************************************************************************)
EXTENDS Naturals, FiniteSets, TLC

CONSTANTS
  Runs,       \* the runs that want the same issue
  TTL,        \* how long a claim is live, in ticks
  Margin,     \* how long before its claim's end a holder stops writing
  MaxTime,    \* how far the clock runs
  MaxPosts,   \* how many claims a run may post
  MaxDeaths,  \* how many runs may die
  Design      \* "kit", "noList", "noSettle" or "noMargin"

None == "none"

VARIABLES
  claims,   \* the claim comments: records of id, run, born and shown
  nextId,   \* the id GitHub gives the next comment
  now,      \* GitHub's clock
  pc,       \* each run's step: "idle", "posted", "holding" or "dead"
  newest,   \* the id of each run's latest claim, 0 before its first
  until,    \* the tick until which each run believes it holds, 0 for none
  posts,    \* how many claims each run posted
  deaths,   \* how many runs died
  pending,  \* whether a state write of each run is on its way
  looked,   \* the tick at which each run looked at the clock for its write
  unsafe    \* whether a write landed while its run was not the holder

vars == <<claims, nextId, now, pc, newest, until, posts, deaths, pending, looked, unsafe>>

Live(c) == now < c.born + TTL

LiveClaims == {c \in claims : Live(c)}

(* The holder of the task: the run of the live claim with the lowest id.   *)
Holder ==
  IF LiveClaims = {} THEN None
  ELSE (CHOOSE c \in LiveClaims : \A d \in LiveClaims : c.id <= d.id).run

(* A run believes it holds the task while it won a claim that has not run  *)
(* out by the clock.                                                       *)
Believes(r) == pc[r] = "holding" /\ now < until[r]

Init ==
  /\ claims = {}
  /\ nextId = 1
  /\ now = 0
  /\ pc = [r \in Runs |-> "idle"]
  /\ newest = [r \in Runs |-> 0]
  /\ until = [r \in Runs |-> 0]
  /\ posts = [r \in Runs |-> 0]
  /\ deaths = 0
  /\ pending = [r \in Runs |-> FALSE]
  /\ looked = [r \in Runs |-> 0]
  /\ unsafe = FALSE

(* Step 1 and step 3: post a claim, as a first try or as a renewal.        *)
Post(r) ==
  /\ IF pc[r] = "idle" THEN TRUE ELSE Believes(r)
  /\ posts[r] < MaxPosts
  /\ claims' = claims \cup {[id |-> nextId, run |-> r, born |-> now, shown |-> FALSE]}
  /\ nextId' = nextId + 1
  /\ newest' = [newest EXCEPT ![r] = nextId]
  /\ posts' = [posts EXCEPT ![r] = posts[r] + 1]
  /\ pc' = [pc EXCEPT ![r] = "posted"]
  /\ UNCHANGED <<now, until, deaths, pending, looked, unsafe>>

(* GitHub shows a comment it accepted in listings.                         *)
Show(c) ==
  /\ ~c.shown
  /\ claims' = (claims \ {c}) \cup {[c EXCEPT !.shown = TRUE]}
  /\ UNCHANGED <<nextId, now, pc, newest, until, posts, deaths, pending, looked, unsafe>>

(* The run's latest claim, while it exists and is live.                    *)
Mine(r) == {c \in claims : c.id = newest[r] /\ Live(c)}

(* The live claims of other runs below the run's latest that a listing     *)
(* shows.                                                                  *)
Below(r) == {c \in claims : c.id < newest[r] /\ c.run # r /\ c.shown /\ Live(c)}

(* Whether the listing the run decides from is complete: "kit" has waited  *)
(* until every claim below its own shows.                                  *)
Settled(r) ==
  IF Design = "noSettle" THEN TRUE ELSE \A c \in claims : c.id < newest[r] => c.shown

Wins(r) ==
  IF Mine(r) = {} THEN FALSE
  ELSE IF Design = "noList" THEN TRUE ELSE Below(r) = {}

(* Step 2: list and decide. A run that loses removes the claim it posted;  *)
(* a renewal that loses keeps the claims it holds by.                      *)
Decide(r) ==
  /\ pc[r] = "posted"
  /\ Settled(r)
  /\ IF Wins(r)
       THEN /\ until' = [until EXCEPT ![r] = (CHOOSE c \in Mine(r) : TRUE).born + TTL]
            /\ pc' = [pc EXCEPT ![r] = "holding"]
            /\ claims' = claims
       ELSE IF now < until[r]
              THEN /\ claims' = {c \in claims : c.id # newest[r]}
                   /\ pc' = [pc EXCEPT ![r] = "holding"]
                   /\ until' = until
              ELSE /\ claims' = {c \in claims : c.run # r}
                   /\ pc' = [pc EXCEPT ![r] = "idle"]
                   /\ until' = [until EXCEPT ![r] = 0]
  /\ UNCHANGED <<nextId, now, newest, posts, deaths, pending, looked, unsafe>>

(* Step 4: a run that is done deletes its claims.                          *)
Release(r) ==
  /\ pc[r] = "holding"
  /\ ~pending[r]
  /\ claims' = {c \in claims : c.run # r}
  /\ pc' = [pc EXCEPT ![r] = "idle"]
  /\ until' = [until EXCEPT ![r] = 0]
  /\ UNCHANGED <<nextId, now, newest, posts, deaths, pending, looked, unsafe>>

(* Anyone deletes an expired claim.                                        *)
Sweep(c) ==
  /\ ~Live(c)
  /\ claims' = claims \ {c}
  /\ UNCHANGED <<nextId, now, pc, newest, until, posts, deaths, pending, looked, unsafe>>

(* A run dies: its claims stay until they expire.                          *)
Die(r) ==
  /\ pc[r] # "dead"
  /\ deaths < MaxDeaths
  /\ pc' = [pc EXCEPT ![r] = "dead"]
  /\ deaths' = deaths + 1
  /\ UNCHANGED <<claims, nextId, now, newest, until, posts, pending, looked, unsafe>>

(* Step 5: a holder looks at the clock and sends a state write.            *)
Look(r) ==
  /\ pc[r] = "holding"
  /\ ~pending[r]
  /\ IF Design = "noMargin" THEN now < until[r] ELSE now + Margin < until[r]
  /\ pending' = [pending EXCEPT ![r] = TRUE]
  /\ looked' = [looked EXCEPT ![r] = now]
  /\ UNCHANGED <<claims, nextId, now, pc, newest, until, posts, deaths, unsafe>>

(* The write lands, whether its run still lives or not.                    *)
Land(r) ==
  /\ pending[r]
  /\ pending' = [pending EXCEPT ![r] = FALSE]
  /\ unsafe' = IF Holder = r THEN unsafe ELSE TRUE
  /\ UNCHANGED <<claims, nextId, now, pc, newest, until, posts, deaths, looked>>

(* Time passes, but no write stays on its way longer than `Margin`.        *)
Tick ==
  /\ now < MaxTime
  /\ \A r \in Runs : pending[r] => now + 1 <= looked[r] + Margin
  /\ now' = now + 1
  /\ UNCHANGED <<claims, nextId, pc, newest, until, posts, deaths, pending, looked, unsafe>>

Next ==
  \/ \E r \in Runs : Post(r) \/ Decide(r) \/ Release(r) \/ Die(r) \/ Look(r) \/ Land(r)
  \/ \E c \in claims : Show(c) \/ Sweep(c)
  \/ Tick

Spec == Init /\ [][Next]_vars

(* A run that believes it holds the task is the holder, so no two do.      *)
Sound == \A r \in Runs : Believes(r) => Holder = r

(* A state write lands only while its run is the holder.                   *)
SafeWrite == ~unsafe

=============================================================================
