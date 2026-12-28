------------------------------- MODULE HandOver -------------------------------
(***************************************************************************)
(* How a newer build of a Mac app takes the place of the one that runs,    *)
(* and how the old one comes back (src/features/app-update/).              *)
(*                                                                         *)
(* Two bundles are moved among three places with plain renames: `place`,   *)
(* where the app is opened from; `aside`, where the old build waits; and   *)
(* `staged`, where the new one came from. A file, the record, is renamed   *)
(* from one name to the next as the change goes on (`token`). A rename     *)
(* succeeds for one process alone, so whoever renames it has decided:      *)
(*                                                                         *)
(*   awaited   - the old build wrote it and started the script             *)
(*   changing  - the bundles are moved, none of them judged                *)
(*   unmoved   - a move was refused, and what was moved is back            *)
(*   trial     - the new build is in place and has not confirmed           *)
(*   confirmed - its page has answered; the old bundle goes                *)
(*   returning - the new build failed, and the bundles are moved back      *)
(*   refused   - the old build is back and has not noted it yet            *)
(*                                                                         *)
(* The script (api/hand-over-script.ts) waits for the old process, claims  *)
(* the record, moves the bundles, opens the new build and waits for its    *)
(* confirmation. Where the build ends or its time is up, it claims the     *)
(* record again, ends whatever still runs from the two places, moves both  *)
(* back and opens the old build. Where the system refuses it one of the    *)
(* first two moves, it takes back what it moved, says so in the record and *)
(* opens the old build, wherever that lies then.                           *)
(*                                                                         *)
(* The Mac starts a process some time after it was asked to (`asked`). So  *)
(* the script takes no process for one that has ended until it has seen    *)
(* one of the new build (`seen`), and not while an old one still runs,     *)
(* which has the new one opened once more as it gives way.                 *)
(*                                                                         *)
(* An app that starts (lib/app-start.ts) takes the single-instance lock    *)
(* and looks at the record. While the bundles are being moved it waits;    *)
(* where they still are after longer than the script ever takes, the       *)
(* script is dead, and the app goes on itself, one rename at a time, by    *)
(* the record and by which bundles are there: `Settle` is the table of     *)
(* model/hand-over-repair.ts. It never judges a build itself, and one that *)
(* found a record begins no change of its own (`held`), so a change that   *)
(* fails each time never keeps an app from opening.                        *)
(*                                                                         *)
(* Around them, at any step: a person opens the app from its place or from *)
(* where the old one lies aside, the script is killed, the power fails, a  *)
(* new build crashes or hangs before its page has answered, the system     *)
(* refuses a move.                                                         *)
(*                                                                         *)
(* `Design` names how it is done:                                          *)
(*   "record"       - the design above;                                    *)
(*   "noSettle"     - a start does not repair what it finds;               *)
(*   "looseVerdict" - the new build confirms and the script gives up each  *)
(*                    without asking whether the other has decided;        *)
(*   "sparesOther"  - the script moves back and ends no process first;     *)
(*   "impatient"    - the script takes a new build it has not seen yet for *)
(*                    one that has ended;                                  *)
(*   "triesAgain"   - after a refused move the record is `awaited` again.  *)
(*                                                                         *)
(* Promises: Kept (the old build is there until the new one has confirmed, *)
(* and the new one in its place from then on), Just (a build that works,   *)
(* answers in time and can be moved is never refused), Undisturbed (no     *)
(* open app has its bundle taken from it), Repaired (once an app is open   *)
(* and no script runs, an app is in the place and no move is left half     *)
(* done), Once (a build whose move was refused is not moved again, but     *)
(* where a script was cut short before it could say so) and Opens (after   *)
(* the last mishap, a start ends with an open app). "record" keeps all     *)
(* six; "noSettle" breaks Repaired (HandOverNoSettle.cfg), "looseVerdict"  *)
(* breaks Kept (HandOverLooseVerdict.cfg), "impatient" breaks Just         *)
(* (HandOverImpatient.cfg), "triesAgain" breaks Once                       *)
(* (HandOverTriesAgain.cfg) and "sparesOther" breaks Opens                 *)
(* (HandOverSparesOther.cfg).                                              *)
(*                                                                         *)
(* Left out, each with what it costs the code:                             *)
(*   - A script that is slow and not dead. An app takes it for dead after  *)
(*     a time; a script held up for longer than that between two renames   *)
(*     would go on beside the app.                                         *)
(*   - A new build that works and is ended before its page has answered,   *)
(*     by a person or the system. The script cannot tell it from one that  *)
(*     crashed, so that Version is refused.                                *)
(*   - A new build that fails while nobody watches it, since the script    *)
(*     was killed. The old one then waits aside until a person opens it    *)
(*     there: Opens is checked for a build that works, or without mishaps. *)
(*   - A move back from a failed trial that the system refuses, after it   *)
(*     allowed both moves there. The record stays `returning`, and the     *)
(*     next start goes on from what it finds.                              *)
(*   - An old build that is opened, gives way and ends between two looks   *)
(*     of the script, which are a fifth of a second apart.                 *)
(***************************************************************************)
EXTENDS Naturals

CONSTANTS
  Procs,          \* the processes there can be at once
  MaxClicks,      \* how often a person opens the app
  MaxScriptKills, \* how often a script is killed
  MaxPowerCuts,   \* how often the power fails
  Good,           \* whether the new build works
  Slow,           \* whether a new build that works may take longer than the script waits
  Refuses,        \* whether the system may refuse the script a move
  Design          \* "record" or one of the mutants above

VARIABLES
  place,    \* the bundle where the app is opened from
  aside,    \* the bundle where the old one waits
  staged,   \* the bundle where the new one came from
  token,    \* the name the record has
  noted,    \* whether the old build has noted the new one as refused
  proven,   \* whether the new build ever confirmed
  app,      \* each process: its step, its build, the path it was opened from, whether it found a record
  lock,     \* the process that has the single-instance lock, 0 for none
  asked,    \* the path the Mac was asked to open and has not opened yet, "none" for none
  script,   \* the step of the script
  starter,  \* the process the script waits for
  seen,     \* whether the script has seen a process of the new build that no old one is in the way of
  clicks, kills, cuts,
  refusals  \* how often a move was refused since a script was last cut short

vars == <<place, aside, staged, token, noted, proven, app, lock, asked, script, starter, seen, clicks, kills, cuts, refusals>>
bundles == <<place, aside, staged>>
launch == <<asked, seen>>
world == <<clicks, kills, cuts, refusals>>

None == 0
Off == [pc |-> "off", build |-> "none", path |-> "place", held |-> FALSE]
Moving == {"changing", "returning"}
HasOld == IF place = "old" THEN TRUE ELSE aside = "old"
At(path) == IF path = "place" THEN place ELSE aside

TypeOK ==
  /\ place \in {"old", "new", "none"}
  /\ aside \in {"old", "none"}
  /\ staged \in {"new", "none"}
  /\ token \in {"none", "awaited", "changing", "unmoved", "trial", "confirmed", "returning", "refused"}
  /\ lock \in Procs \cup {None}
  /\ asked \in {"none", "place", "aside"} /\ seen \in BOOLEAN
  /\ app \in [Procs -> [pc : {"off", "lock", "settle", "quit", "trial", "tidy", "open", "leave", "hung"},
                        build : {"old", "new", "none"}, path : {"place", "aside"}, held : BOOLEAN]]
  /\ script \in {"off", "wait", "claim", "moveAside", "moveIn", "undo", "nameUnmoved", "name", "open", "watch",
                 "giveUp", "endNew", "moveOut", "moveBack", "endBack", "nameBack", "reopen"}

Init ==
  /\ place = "old" /\ aside = "none" /\ staged = "new"
  /\ token = "none" /\ noted = FALSE /\ proven = FALSE
  /\ app = [p \in Procs |-> Off]
  /\ lock = None /\ asked = "none"
  /\ script = "off" /\ starter = None /\ seen = FALSE
  /\ clicks = 0 /\ kills = 0 /\ cuts = 0 /\ refusals = 0

-------------------------------------------------------------------------------
(* The processes.                                                          *)

Free(p) == app[p].pc = "off"
Release(p) == lock' = IF lock = p THEN None ELSE lock
Opened(path) == [pc |-> "lock", build |-> At(path), path |-> path, held |-> FALSE]
Step(p, pc) == app' = [app EXCEPT ![p].pc = pc]

(* A person opens the app, from its place or from where the old one lies.  *)
Click(p, path) ==
  /\ Free(p) /\ clicks < MaxClicks /\ At(path) # "none"
  /\ clicks' = clicks + 1
  /\ app' = [app EXCEPT ![p] = Opened(path)]
  /\ UNCHANGED <<bundles, token, noted, proven, lock, launch, script, starter, kills, cuts, refusals>>

(* The Mac opens what it was asked to, in a process of its own. Where a    *)
(* person has opened as many as the model has, one of theirs is as good,   *)
(* and where nothing lies there, nothing is opened.                        *)
Appear ==
  /\ asked # "none" /\ asked' = "none"
  /\ IF At(asked) = "none" \/ \A p \in Procs : ~Free(p) THEN UNCHANGED app
     ELSE \E p \in Procs : Free(p) /\ app' = [app EXCEPT ![p] = Opened(asked)]
  /\ UNCHANGED <<bundles, token, noted, proven, lock, script, starter, seen, world>>

(* A second one goes at once, and the first comes to the front.            *)
TakeLock(p) ==
  /\ app[p].pc = "lock"
  /\ IF lock = None
     THEN lock' = p /\ Step(p, "settle")
     ELSE UNCHANGED lock /\ app' = [app EXCEPT ![p] = Off]
  /\ UNCHANGED <<bundles, token, noted, proven, launch, script, starter, world>>

(* A build that does not work crashes or hangs before its page answers.    *)
Fail(p) ==
  /\ app[p].build = "new" /\ ~Good /\ app[p].pc \in {"lock", "settle", "trial"}
  /\ \/ app' = [app EXCEPT ![p] = Off] /\ Release(p)
     \/ Step(p, "hung") /\ UNCHANGED lock
  /\ UNCHANGED <<bundles, token, noted, proven, launch, script, starter, world>>

(* What one step of a start changes, and that the app found a record.      *)
Do(p, newPlace, newAside, newStaged, newToken, newNoted, next) ==
  /\ place' = newPlace /\ aside' = newAside /\ staged' = newStaged
  /\ token' = newToken /\ noted' = newNoted
  /\ app' = [app EXCEPT ![p].pc = next, ![p].held = TRUE]

(* An app has waited for longer than the script ever takes, and every      *)
(* process that was opened before it did so has found the lock taken.      *)
Judged(p) == script = "off" /\ \A q \in Procs \ {p} : app[q].pc # "lock"

(* A start that finds no record: one that was opened from aside gives way  *)
(* to the app in the place, and an old build hands over to a newer one.    *)
FindNone(p) ==
  /\ UNCHANGED <<bundles, noted>>
  /\ IF app[p].path = "aside" /\ place # "none"
     THEN Step(p, "leave") /\ UNCHANGED <<token, script, starter>>
     ELSE IF app[p].path = "place" /\ app[p].build = "old" /\ staged = "new" /\ ~noted /\ ~app[p].held
     THEN token' = "awaited" /\ starter' = p /\ script' = "wait" /\ Step(p, "quit")
     ELSE Step(p, "open") /\ UNCHANGED <<token, script, starter>>

(* A start that finds one: the next step, by the record's name and by      *)
(* which bundles are there.                                                *)
FindRecord(p) ==
  LET isAside == app[p].path = "aside"
      Drop == Do(p, place, aside, staged, "none", noted, "settle")
      Rename(name) == Do(p, place, aside, staged, name, noted, "settle")
      GiveWay == Do(p, place, aside, staged, token, noted, "leave")
      PutBack == Do(p, aside, "none", staged, token, noted, "settle")
  IN
  /\ UNCHANGED <<script, starter>>
  /\ CASE ~isAside /\ place \notin {"none", app[p].build} -> GiveWay
       [] token = "awaited" -> Drop
       [] token \in {"refused", "unmoved"} ->
            IF place = "none" /\ aside # "none" THEN PutBack
            ELSE IF isAside THEN GiveWay
            ELSE IF ~noted THEN Do(p, place, aside, staged, token, TRUE, "settle")
            ELSE IF staged # "none" THEN Do(p, place, aside, "none", token, noted, "settle")
            ELSE Drop
       [] token = "confirmed" ->
            IF isAside THEN GiveWay
            ELSE IF aside # "none" THEN Do(p, place, "none", staged, token, noted, "settle")
            ELSE Drop
       [] token \in {"changing", "trial", "returning"} ->
            IF aside = "none" THEN (IF token = "returning" THEN Rename("refused") ELSE Drop)
            ELSE IF place = "none" THEN PutBack
            ELSE IF isAside THEN
              (IF token \in Moving THEN Do(p, "none", aside, place, token, noted, "settle")
               ELSE IF Judged(p) THEN Rename("changing")
               ELSE GiveWay)
            ELSE IF token = "trial" THEN Do(p, place, aside, staged, token, noted, "trial")
            ELSE Rename("trial")

Settle(p) ==
  /\ app[p].pc = "settle" /\ (app[p].build = "new" => Good)
  /\ IF Design = "noSettle" /\ token \in Moving
     THEN Step(p, "open") /\ UNCHANGED <<bundles, token, noted, script, starter>>
     ELSE /\ token \in Moving => Judged(p)
          /\ IF token = "none" THEN FindNone(p) ELSE FindRecord(p)
  /\ UNCHANGED <<proven, lock, launch, world>>

(* The page of the new build has answered: it confirms, or ends where the  *)
(* script has decided before it.                                           *)
Confirm(p) ==
  /\ app[p].pc = "trial" /\ (app[p].build = "new" => Good)
  /\ IF IF token = "trial" THEN TRUE ELSE Design = "looseVerdict"
     THEN /\ token' = "confirmed" /\ proven' = TRUE /\ Step(p, "tidy") /\ UNCHANGED lock
     ELSE /\ app' = [app EXCEPT ![p] = Off] /\ Release(p) /\ UNCHANGED <<token, proven>>
  /\ UNCHANGED <<bundles, noted, launch, script, starter, world>>

(* Then the old bundle goes, and the record after it.                      *)
Tidy(p) ==
  /\ app[p].pc = "tidy"
  /\ IF aside # "none" THEN aside' = "none" /\ UNCHANGED <<token, app>>
     ELSE token' = "none" /\ Step(p, "open") /\ UNCHANGED aside
  /\ UNCHANGED <<place, staged, noted, proven, lock, launch, script, starter, world>>

(* The process that handed over ends.                                      *)
Quit(p) ==
  /\ app[p].pc = "quit"
  /\ app' = [app EXCEPT ![p] = Off] /\ Release(p)
  /\ UNCHANGED <<bundles, token, noted, proven, launch, script, starter, world>>

(* One that gives way ends and has the app in the place opened. A script   *)
(* that watches has seen it, and waits for that app anew.                  *)
Leave(p) ==
  /\ app[p].pc = "leave"
  /\ app' = [app EXCEPT ![p] = Off] /\ Release(p)
  /\ asked' = "place" /\ seen' = FALSE
  /\ UNCHANGED <<bundles, token, noted, proven, script, starter, world>>

-------------------------------------------------------------------------------
(* The script.                                                             *)

Go(from, to) == script = from /\ script' = to

(* It ends every process that was opened from the place or from aside.     *)
(* None of them is an open app: the new build has not confirmed, and any   *)
(* other waits for the record.                                             *)
EndOthers(from, to) ==
  /\ Go(from, to)
  /\ IF Design = "sparesOther" THEN UNCHANGED <<app, lock>>
     ELSE app' = [p \in Procs |-> Off] /\ lock' = None
  /\ UNCHANGED <<bundles, token, noted, proven, launch, starter, world>>

Waited ==
  /\ Go("wait", "claim") /\ app[starter].pc # "quit"
  /\ UNCHANGED <<bundles, token, noted, proven, app, lock, launch, starter, world>>

(* A record that is no longer there was taken by an app.                   *)
Claim(from, before, after, to) ==
  /\ script = from
  /\ IF token = before THEN token' = after /\ script' = to ELSE UNCHANGED token /\ script' = "off"
  /\ UNCHANGED <<bundles, noted, proven, app, lock, launch, starter, world>>

Move(from, to, newPlace, newAside, newStaged) ==
  /\ Go(from, to)
  /\ place' = newPlace /\ aside' = newAside /\ staged' = newStaged
  /\ UNCHANGED <<token, noted, proven, app, lock, launch, starter, world>>

(* The system refuses one of the two moves of the change.                  *)
Refuse ==
  /\ Refuses /\ script \in {"moveAside", "moveIn"} /\ script' = "undo"
  /\ refusals' = refusals + 1
  /\ UNCHANGED <<bundles, token, noted, proven, app, lock, launch, starter, clicks, kills, cuts>>

(* What was moved goes back, which the system may refuse as well.          *)
Undo ==
  /\ Go("undo", "nameUnmoved")
  /\ \/ place = "none" /\ place' = aside /\ aside' = "none"
     \/ (place # "none" \/ Refuses) /\ UNCHANGED <<place, aside>>
  /\ UNCHANGED <<staged, token, noted, proven, app, lock, launch, starter, world>>

Name(from, to, name) ==
  /\ Go(from, to) /\ token' = name
  /\ UNCHANGED <<bundles, noted, proven, app, lock, launch, starter, world>>

(* It asks the Mac to open what lies in the place, and the old build where *)
(* it waits if the place is empty: that one goes back as it starts.        *)
OpenApp(from, to) ==
  /\ Go(from, to) /\ asked' = (IF place = "none" THEN "aside" ELSE "place") /\ seen' = FALSE
  /\ UNCHANGED <<bundles, token, noted, proven, app, lock, starter, world>>

Running == {p \in Procs : app[p].pc # "off"}

(* It sees the new build run, where no old one does that will give way.    *)
See ==
  /\ script = "watch" /\ ~seen /\ Running # {} /\ (\A p \in Running : app[p].build = "new")
  /\ seen' = TRUE
  /\ UNCHANGED <<bundles, token, noted, proven, app, lock, asked, script, starter, world>>

(* Nothing runs any more: after a process it has seen it waits a moment,   *)
(* and otherwise until the new build's time is up, by when the Mac has     *)
(* started whatever it was asked to.                                       *)
Ended == Running = {} /\ (seen \/ asked = "none" \/ Design = "impatient")

(* The new build has confirmed, has ended or hangs.                        *)
Watch ==
  /\ script = "watch"
  /\ \/ token # "trial" /\ script' = "off"
     \/ token = "trial" /\ (Ended \/ (\E p \in Procs : app[p].pc = "hung")) /\ script' = "giveUp"
  /\ UNCHANGED <<bundles, token, noted, proven, app, lock, launch, starter, world>>

(* A build that works and is slow, to start or to answer, has its time run *)
(* out as it answers: one of the two is first.                             *)
TimeUp ==
  /\ Slow /\ Go("watch", "giveUp") /\ (Running # {} \/ asked # "none")
  /\ UNCHANGED <<bundles, token, noted, proven, app, lock, launch, starter, world>>

GiveUp ==
  IF Design = "looseVerdict"
  THEN Name("giveUp", "endNew", "returning")
  ELSE Claim("giveUp", "trial", "returning", "endNew")

ScriptStep ==
  \/ Waited
  \/ Claim("claim", "awaited", "changing", "moveAside")
  \/ Move("moveAside", "moveIn", "none", place, staged)
  \/ Move("moveIn", "name", staged, aside, "none")
  \/ Refuse
  \/ Undo
  \/ Name("nameUnmoved", "reopen", IF Design = "triesAgain" THEN "awaited" ELSE "unmoved")
  \/ Name("name", "open", "trial")
  \/ OpenApp("open", "watch")
  \/ See
  \/ Watch
  \/ GiveUp
  \/ EndOthers("endNew", "moveOut")
  \/ Move("moveOut", "moveBack", "none", aside, place)
  \/ Move("moveBack", "endBack", aside, "none", staged)
  \/ EndOthers("endBack", "nameBack")
  \/ Name("nameBack", "reopen", "refused")
  \/ OpenApp("reopen", "off")

(* A script that is cut short may not have said yet what was refused.      *)
CutShort == refusals' = IF script = "off" THEN refusals ELSE 0

KillScript ==
  /\ script # "off" /\ kills < MaxScriptKills
  /\ script' = "off" /\ kills' = kills + 1 /\ CutShort
  /\ UNCHANGED <<bundles, token, noted, proven, app, lock, launch, starter, clicks, cuts>>

PowerCut ==
  /\ cuts < MaxPowerCuts /\ cuts' = cuts + 1 /\ CutShort
  /\ script' = "off" /\ app' = [p \in Procs |-> Off] /\ lock' = None /\ asked' = "none"
  /\ UNCHANGED <<bundles, token, noted, proven, starter, seen, clicks, kills>>

-------------------------------------------------------------------------------

AppStep(p) ==
  \/ TakeLock(p) \/ Settle(p) \/ Confirm(p) \/ Tidy(p) \/ Quit(p) \/ Leave(p) \/ Fail(p)

Next ==
  \/ ScriptStep \/ TimeUp \/ KillScript \/ PowerCut \/ Appear
  \/ \E p \in Procs : AppStep(p) \/ Click(p, "place") \/ Click(p, "aside")

Spec == Init /\ [][Next]_vars

(* The script, the Mac and every process take their steps.                 *)
FairSpec == Spec /\ WF_vars(ScriptStep) /\ WF_vars(Appear) /\ \A p \in Procs : WF_vars(AppStep(p))

IsOpen == \E p \in Procs : app[p].pc = "open"

Kept == IF proven THEN place # "none" ELSE HasOld

Just == (Good /\ ~Slow /\ refusals = 0) => (token \notin {"returning", "refused"} /\ (noted => Refuses))

Undisturbed == \A p \in Procs : app[p].pc = "open" => At(app[p].path) = app[p].build

Repaired == (IsOpen /\ script = "off") => (place # "none" /\ token \notin Moving)

Once == refusals <= 1

CanOpen == IF Good THEN TRUE ELSE MaxScriptKills + MaxPowerCuts = 0

Opens ==
  (CanOpen /\ kills = MaxScriptKills /\ cuts = MaxPowerCuts /\ \E p \in Procs : app[p].pc = "settle") ~> IsOpen

=============================================================================
