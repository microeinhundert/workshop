---- MODULE ReleaseFiles ----
\* Models: src/features/steps/lib/stage-jobs.ts, src/features/steps/lib/file-release.ts,
\*   src/features/steps/lib/file-gate.ts, src/features/steps/lib/file-rejection.ts,
\*   src/features/steps/lib/github-release-step.ts, src/features/steps/lib/lane-deployment.ts,
\*   src/features/steps/lib/rejection-sweep.ts, src/features/observe/lib/observe-files.ts,
\*   src/features/plan/model/file-plan.ts, src/features/plan/model/file-version-plan.ts,
\*   src/features/plan/model/release-gate.ts, src/shared/api/github-assets.ts,
\*   src/features/attach/lib/attach-files.ts, src/features/attach/lib/file-upload.ts,
\*   src/features/attach/lib/publication-start.ts, workflow/release-kit.yml
\*
\* release-kit's protocol for one `files` target in one lane without approval. A run is on one
\* version's commit. Its release job, in the Project's release group, tags the version, drafts its
\* GitHub Release and attaches each file of the workflow the draft lacks. Its deploy job, in the
\* target x lane group, publishes every version it knows whose files are all attached: its own, and
\* any with a Deployment. The groups differ, so one run's release job runs beside another's deploy
\* job. An upload is two actions, since one that breaks off leaves a half-uploaded file of the same
\* name. A person's file is attached from their machine (`release-kit attach`), in no group and by
\* any number of people at once: the upload, then a look at the version, which starts a run where it
\* is complete and has a Deployment. A person may delete a file from a draft, start or rerun a run on
\* any version's commit, and give a version up with a manual run's `reject` input. A run and an
\* `attach` may be cut off before any step.
\* See README.md for what is modelled and what is not.
EXTENDS Naturals, FiniteSets

CONSTANTS
  Runs,                 \* workflow runs that may be in flight at once
  NumVersions,          \* versions merged to the default branch over time: 1..NumVersions
  Files,                \* the release files of a version
  PersonFiles,          \* those of them a person builds and attaches; the workflow attaches the others
  MaxCrashes,           \* bound on how many times runs and `attach` are cut off
  MaxDeletes,           \* bound on how many files a person deletes from drafts
  None,                 \* model value: no run holds a concurrency group
  \* Design choices; README.md says which value each configuration uses and why.
  Serialized,           \* TRUE: the release job runs in one concurrency group per Project
  CountsWhole,          \* TRUE: the gate counts a file only once it is uploaded whole; FALSE: by its name
  ReplacesHalf,         \* TRUE: a half-uploaded file is deleted and uploaded again
  RereadsGate,          \* TRUE: the deploy job reads the draft once more before it publishes it
  DeploymentFirst,      \* TRUE: the Deployment is made before the draft is published
  RejectsInGroup,       \* TRUE: a rejection is recorded inside the target x lane group
  SeesPublished,        \* TRUE: a newer version keeps the latest badge from the moment it is published, not from `success`
  KeepsWhole,           \* TRUE: `attach` keeps a file that is there whole; FALSE: it replaces it
  LooksAgain,           \* TRUE: the deploy job reads an incomplete draft again once its Deployment is made
  \* An assumption, not a choice: GitHub publishes a draft whatever it holds, so no read can exclude it.
  HandsOffAtPublish     \* TRUE: nobody deletes a file between the deploy job's last read and the publication

Versions == 1..NumVersions
Resting == {"idle", "cut", "failed"}

VARIABLES
  merged,     \* versions 1..merged are on the default branch
  pc,         \* each run's next step
  ver,        \* the version whose commit each run is on
  lacks,      \* the files a run's release job found missing and still has to attach
  seen,       \* what a run's GitHub Release probe read: a release exists for the tag
  todo,       \* the versions a run's deploy job still has to publish
  cur,        \* the version a run's deploy job is publishing (0: none)
  top,        \* the newest other version a run's deploy job found released when it planned (0: none)
  short,      \* whether a run's deploy job found its own version incomplete when it planned
  rel,       \* the run holding the Project's release group, or None
  lane,       \* the run holding the target x lane group, or None
  tag,        \* whether a version is tagged
  rels,       \* how many GitHub Releases are on a version's tag
  asset,      \* each file on the release: "absent" | "half" | "whole"
  pub,        \* whether the version's GitHub Release is published
  dep,        \* the version's Deployment: "none" | "new" | "pending" | "in_progress" | "success" | "inactive"
  rejected,   \* whether the version's rejection is recorded
  rejecting,  \* the version whose rejection was found allowed and is not recorded yet (0: none)
  latest,     \* the version with the repository's latest badge (0: none)
  sending,    \* the uploads of people in progress, as <<version, file>>: GitHub takes one of a name at a time
  looking,    \* the versions whose `attach` uploaded its file and has yet to look whether it is complete
  asked,      \* whether an `attach` started a run that has not begun
  crashes,
  deletes

vars == <<merged, pc, ver, lacks, seen, todo, cur, top, short, rel, lane, tag, rels, asset, pub, dep, rejected, rejecting, latest, sending, looking, asked, crashes, deletes>>
github == <<tag, rels, asset, pub, dep, rejected, latest>>
attaching == <<sending, looking, asked>>
people == <<merged, rejecting, attaching, crashes, deletes>>
deploying == <<todo, cur, top, short>>

TypeOK ==
  /\ merged \in Versions
  /\ pc \in [Runs -> {"idle", "release", "create", "attach", "upload", "deploy", "next", "look", "ensure", "gate", "progress", "publish", "record", "close", "cut", "failed"}]
  /\ ver \in [Runs -> Versions]
  /\ lacks \in [Runs -> SUBSET Files]
  /\ seen \in [Runs -> BOOLEAN]
  /\ todo \in [Runs -> SUBSET Versions]
  /\ cur \in [Runs -> 0..NumVersions]
  /\ top \in [Runs -> 0..NumVersions]
  /\ short \in [Runs -> BOOLEAN]
  /\ rel \in Runs \cup {None}
  /\ lane \in Runs \cup {None}
  /\ tag \in [Versions -> BOOLEAN]
  /\ rels \in [Versions -> 0..2]
  /\ asset \in [Versions -> [Files -> {"absent", "half", "whole"}]]
  /\ pub \in [Versions -> BOOLEAN]
  /\ dep \in [Versions -> {"none", "new", "pending", "in_progress", "success", "inactive"}]
  /\ rejected \in [Versions -> BOOLEAN]
  /\ rejecting \in 0..NumVersions
  /\ latest \in 0..NumVersions
  /\ sending \in SUBSET (Versions \X PersonFiles)
  /\ looking \in SUBSET Versions
  /\ asked \in BOOLEAN
  /\ crashes \in 0..MaxCrashes
  /\ deletes \in 0..MaxDeletes

Init ==
  /\ merged = 1
  /\ pc = [r \in Runs |-> "idle"]
  /\ ver = [r \in Runs |-> 1]
  /\ lacks = [r \in Runs |-> {}]
  /\ seen = [r \in Runs |-> FALSE]
  /\ todo = [r \in Runs |-> {}]
  /\ cur = [r \in Runs |-> 0]
  /\ top = [r \in Runs |-> 0]
  /\ short = [r \in Runs |-> FALSE]
  /\ rel = None
  /\ lane = None
  /\ tag = [v \in Versions |-> FALSE]
  /\ rels = [v \in Versions |-> 0]
  /\ asset = [v \in Versions |-> [f \in Files |-> "absent"]]
  /\ pub = [v \in Versions |-> FALSE]
  /\ dep = [v \in Versions |-> "none"]
  /\ rejected = [v \in Versions |-> FALSE]
  /\ rejecting = 0
  /\ latest = 0
  /\ sending = {}
  /\ looking = {}
  /\ asked = FALSE
  /\ crashes = 0
  /\ deletes = 0

----
\* What the planner derives from the state it observes.

Attached(v, f) == IF CountsWhole THEN asset[v][f] = "whole" ELSE asset[v][f] # "absent"
Lacking(v) == {f \in Files : ~Attached(v, f)}
\* What the release job attaches of it (`FileRelease.files`); the rest is awaited from a person.
Buildable(v) == Lacking(v) \ PersonFiles
Released(v) == dep[v] \in {"success", "inactive"}                      \* releasedOnce
OpensGate(v) == Lacking(v) = {} /\ rels[v] = 1 /\ ~rejected[v]
\* The versions a run of version v observes: its manifest's, and those a Deployment names.
Known(v) == {v} \cup {u \in Versions : dep[u] # "none"}
Publishable(v) == {u \in Known(v) : ~Released(u) /\ tag[u] /\ OpensGate(u)}
Newest(S) == IF S = {} THEN 0 ELSE CHOOSE u \in S : \A w \in S : w <= u
Oldest(S) == CHOOSE u \in S : \A w \in S : u <= w
\* The versions that keep the lane's place and the latest badge from an older one.
Holding(v) == {u \in Known(v) : dep[u] = "success" \/ (SeesPublished /\ pub[u])}

----
\* A run: a push, a manual run or a rerun on the commit of any version merged so far.

Begin(r, v) ==
  /\ pc[r] \in Resting
  /\ v <= merged
  /\ pc' = [pc EXCEPT ![r] = "release"]
  /\ ver' = [ver EXCEPT ![r] = v]
  /\ lacks' = [lacks EXCEPT ![r] = {}]
  /\ seen' = [seen EXCEPT ![r] = FALSE]
  /\ todo' = [todo EXCEPT ![r] = {}]
  /\ cur' = [cur EXCEPT ![r] = 0]
  /\ top' = [top EXCEPT ![r] = 0]
  /\ short' = [short EXCEPT ![r] = FALSE]
  /\ UNCHANGED <<github, merged, rejecting, sending, looking, crashes, deletes, rel, lane>>

Start(r, v) == Begin(r, v) /\ UNCHANGED asked

\* The run an `attach` started, on the default branch's newest commit.
Answer(r) == asked /\ Begin(r, merged) /\ asked' = FALSE

\* The release job enters its group, plans afresh, tags the version and probes for its draft. A
\* version that is published or rejected, or whose draft has every file of the workflow, needs
\* nothing of it.
RelRead(r) ==
  LET v == ver[r] IN
  /\ pc[r] = "release"
  /\ IF Serialized THEN rel = None ELSE TRUE
  /\ IF rejected[v] \/ pub[v] \/ (rels[v] > 0 /\ Buildable(v) = {})
     THEN /\ pc' = [pc EXCEPT ![r] = "deploy"]
          /\ UNCHANGED <<seen, tag, rel>>
     ELSE /\ pc' = [pc EXCEPT ![r] = "create"]
          /\ seen' = [seen EXCEPT ![r] = rels[v] > 0]
          /\ tag' = [tag EXCEPT ![v] = TRUE]
          /\ rel' = IF Serialized THEN r ELSE rel
  /\ UNCHANGED <<people, deploying, ver, lacks, lane, rels, asset, pub, dep, rejected, latest>>

\* The draft is made where the probe found none, which GitHub accepts a second time on one tag; the
\* job then goes on with the files of the workflow it lacks.
RelCreate(r) ==
  LET v == ver[r] IN
  /\ pc[r] = "create"
  /\ rels[v] < 2
  /\ rels' = IF seen[r] THEN rels ELSE [rels EXCEPT ![v] = @ + 1]
  /\ lacks' = [lacks EXCEPT ![r] = Buildable(v)]
  /\ pc' = [pc EXCEPT ![r] = "attach"]
  /\ UNCHANGED <<people, deploying, ver, seen, rel, lane, tag, asset, pub, dep, rejected, latest>>

LeaveRelease(r) == rel' = IF rel = r THEN None ELSE rel

\* The next file: its upload starts, over a half-uploaded one only where the job deletes that first,
\* since GitHub refuses a second file of a name. A draft swept meanwhile fails the job.
RelAttach(r) ==
  LET v == ver[r]
      f == CHOOSE g \in lacks[r] : TRUE IN
  /\ pc[r] = "attach"
  /\ IF lacks[r] = {}
     THEN /\ pc' = [pc EXCEPT ![r] = "deploy"]
          /\ LeaveRelease(r)
          /\ UNCHANGED asset
     ELSE IF rels[v] = 0 \/ (asset[v][f] = "half" /\ ~ReplacesHalf)
     THEN /\ pc' = [pc EXCEPT ![r] = "failed"]
          /\ LeaveRelease(r)
          /\ UNCHANGED asset
     ELSE /\ pc' = [pc EXCEPT ![r] = "upload"]
          /\ asset' = [asset EXCEPT ![v][f] = "half"]
          /\ UNCHANGED rel
  /\ UNCHANGED <<people, deploying, ver, lacks, seen, lane, tag, rels, pub, dep, rejected, latest>>

RelUploaded(r) ==
  LET v == ver[r]
      f == CHOOSE g \in lacks[r] : TRUE IN
  /\ pc[r] = "upload"
  /\ IF rels[v] = 0
     THEN /\ pc' = [pc EXCEPT ![r] = "failed"]
          /\ LeaveRelease(r)
          /\ UNCHANGED <<asset, lacks>>
     ELSE /\ pc' = [pc EXCEPT ![r] = "attach"]
          /\ asset' = [asset EXCEPT ![v][f] = "whole"]
          /\ lacks' = [lacks EXCEPT ![r] = @ \ {f}]
          /\ UNCHANGED rel
  /\ UNCHANGED <<people, deploying, ver, seen, lane, tag, rels, pub, dep, rejected, latest>>

----
\* The deploy job.

LeaveLane(r) == lane' = IF lane = r THEN None ELSE lane

\* It enters the lane group, plans afresh and deletes the drafts left on rejected versions.
DepPlan(r) ==
  LET v == ver[r]
      swept == {u \in Known(v) : rejected[u] /\ ~pub[u]} IN
  /\ pc[r] = "deploy"
  /\ lane = None
  /\ lane' = r
  /\ todo' = [todo EXCEPT ![r] = Publishable(v)]
  /\ top' = [top EXCEPT ![r] = Newest(Holding(v))]
  /\ short' = [short EXCEPT ![r] = ~rejected[v] /\ ~pub[v] /\ ~Released(v) /\ Lacking(v) # {}]
  /\ rels' = [u \in Versions |-> IF u \in swept THEN 0 ELSE rels[u]]
  /\ asset' = [u \in Versions |-> IF u \in swept THEN [f \in Files |-> "absent"] ELSE asset[u]]
  /\ pc' = [pc EXCEPT ![r] = "next"]
  /\ UNCHANGED <<people, ver, lacks, seen, cur, rel, tag, pub, dep, rejected, latest>>

Ensured(v) == IF dep[v] = "none" THEN [dep EXCEPT ![v] = "new"] ELSE dep

\* The oldest version still to settle: one to publish, or the run's own where the plan found it
\* incomplete, whose Deployment is made first, so that every later run knows it
\* (`settleIncomplete`). After the last, the job ends.
DepNext(r) ==
  LET v == ver[r]
      left == todo[r] \cup (IF short[r] THEN {v} ELSE {}) IN
  /\ pc[r] = "next"
  /\ IF left # {} /\ short[r] /\ v = Oldest(left)
     THEN /\ cur' = [cur EXCEPT ![r] = v]
          /\ short' = [short EXCEPT ![r] = FALSE]
          /\ dep' = Ensured(v)
          /\ pc' = [pc EXCEPT ![r] = "look"]
          /\ UNCHANGED <<todo, lane>>
     ELSE IF left # {}
     THEN /\ cur' = [cur EXCEPT ![r] = Oldest(left)]
          /\ todo' = [todo EXCEPT ![r] = @ \ {Oldest(left)}]
          /\ pc' = [pc EXCEPT ![r] = "ensure"]
          /\ UNCHANGED <<short, dep, lane>>
     ELSE /\ cur' = [cur EXCEPT ![r] = 0]
          /\ pc' = [pc EXCEPT ![r] = "idle"]
          /\ LeaveLane(r)
          /\ UNCHANGED <<todo, short, dep>>
  /\ UNCHANGED <<people, ver, lacks, seen, top, rel, tag, rels, asset, pub, rejected, latest>>

\* The incomplete version's draft read again. It is published where it got its last file meanwhile;
\* else its Deployment waits, and the job goes on with the next version. Whether the job ends green,
\* where it waits for a person's file alone, or red changes nothing of the state.
DepLook(r) ==
  LET v == cur[r] IN
  /\ pc[r] = "look"
  /\ IF LooksAgain /\ Lacking(v) = {}
     THEN /\ pc' = [pc EXCEPT ![r] = "gate"]
          /\ UNCHANGED dep
     ELSE /\ pc' = [pc EXCEPT ![r] = "next"]
          /\ dep' = IF dep[v] = "new" THEN [dep EXCEPT ![v] = "pending"] ELSE dep
  /\ UNCHANGED <<people, deploying, ver, lacks, seen, rel, lane, tag, rels, asset, pub, rejected, latest>>

DepEnsure(r) ==
  /\ pc[r] = "ensure"
  /\ dep' = IF DeploymentFirst THEN Ensured(cur[r]) ELSE dep
  /\ pc' = [pc EXCEPT ![r] = "gate"]
  /\ UNCHANGED <<people, deploying, ver, lacks, seen, rel, lane, tag, rels, asset, pub, rejected, latest>>

\* `completeRelease`: the release read once more. A file gone since the plan fails the version, and the
\* job goes on with the next one.
DepGate(r) ==
  /\ pc[r] = "gate"
  /\ IF ~RereadsGate \/ (Lacking(cur[r]) = {} /\ rels[cur[r]] = 1)
     THEN pc' = [pc EXCEPT ![r] = "progress"]
     ELSE pc' = [pc EXCEPT ![r] = "next"]
  /\ UNCHANGED <<github, people, deploying, ver, lacks, seen, rel, lane>>

DepProgress(r) ==
  /\ pc[r] = "progress"
  /\ dep' = IF dep[cur[r]] \in {"new", "pending"} THEN [dep EXCEPT ![cur[r]] = "in_progress"] ELSE dep
  /\ pc' = [pc EXCEPT ![r] = "publish"]
  /\ UNCHANGED <<people, deploying, ver, lacks, seen, rel, lane, tag, rels, asset, pub, rejected, latest>>

DepPublish(r) ==
  LET v == cur[r] IN
  /\ pc[r] = "publish"
  /\ pub' = [pub EXCEPT ![v] = TRUE]
  /\ latest' = IF pub[v] \/ top[r] > v THEN latest ELSE v
  /\ pc' = [pc EXCEPT ![r] = IF DeploymentFirst THEN "close" ELSE "record"]
  /\ UNCHANGED <<people, deploying, ver, lacks, seen, rel, lane, tag, rels, asset, dep, rejected>>

\* The mutation's late Deployment (`DeploymentFirst` = FALSE).
DepRecord(r) ==
  /\ pc[r] = "record"
  /\ dep' = Ensured(cur[r])
  /\ pc' = [pc EXCEPT ![r] = "close"]
  /\ UNCHANGED <<people, deploying, ver, lacks, seen, rel, lane, tag, rels, asset, pub, rejected, latest>>

DepClose(r) ==
  LET v == cur[r] IN
  /\ pc[r] = "close"
  /\ dep' = IF Released(v) THEN dep ELSE [dep EXCEPT ![v] = IF top[r] > v THEN "inactive" ELSE "success"]
  /\ pc' = [pc EXCEPT ![r] = "next"]
  /\ UNCHANGED <<people, deploying, ver, lacks, seen, rel, lane, tag, rels, asset, pub, rejected, latest>>

----
\* `release-kit attach`, in no group.

\* The draft read right before a file's upload, which starts over a half-uploaded one: the upload of
\* another person that is still on its way fails then, since its file is gone, so one upload of a
\* name is in progress at most. A whole file is kept.
Send(v, f) ==
  /\ tag[v]
  /\ rels[v] = 1
  /\ ~pub[v]
  /\ ~rejected[v]
  /\ IF KeepsWhole THEN asset[v][f] # "whole" ELSE TRUE
  /\ asset' = [asset EXCEPT ![v][f] = "half"]
  /\ sending' = sending \cup {<<v, f>>}
  /\ UNCHANGED <<deploying, merged, pc, ver, lacks, seen, rel, lane, tag, rels, pub, dep, rejected, rejecting, latest, looking, asked, crashes, deletes>>

\* The upload ends; one whose draft was swept meanwhile fails.
Sent(v, f) ==
  /\ <<v, f>> \in sending
  /\ sending' = sending \ {<<v, f>>}
  /\ IF rels[v] = 0
     THEN UNCHANGED <<asset, looking>>
     ELSE /\ asset' = [asset EXCEPT ![v][f] = "whole"]
          /\ looking' = looking \cup {v}
  /\ UNCHANGED <<deploying, merged, pc, ver, lacks, seen, rel, lane, tag, rels, pub, dep, rejected, rejecting, latest, asked, crashes, deletes>>

\* The version read after the upload: a complete one that is not published yet has a run started, if
\* a Deployment says which workflow; without one, the run that drafted it has its deploy job to come.
Finish(v) ==
  /\ v \in looking
  /\ looking' = looking \ {v}
  /\ asked' = (asked \/ (OpensGate(v) /\ ~pub[v] /\ dep[v] # "none"))
  /\ UNCHANGED <<github, deploying, merged, pc, ver, lacks, seen, rel, lane, rejecting, sending, crashes, deletes>>

\* An `attach` cut off in its upload, whose file stays half uploaded, or before it looks.
CutAttach ==
  /\ crashes < MaxCrashes
  /\ crashes' = crashes + 1
  /\ \/ \E upload \in sending : sending' = sending \ {upload} /\ UNCHANGED looking
     \/ \E v \in looking : looking' = looking \ {v} /\ UNCHANGED sending
  /\ UNCHANGED <<github, deploying, merged, pc, ver, lacks, seen, rel, lane, rejecting, asked, deletes>>

----
\* The rest of the world.

\* A run cut off before any step; the groups it held are free again.
Crash(r) ==
  /\ pc[r] \notin Resting
  /\ crashes < MaxCrashes
  /\ crashes' = crashes + 1
  /\ pc' = [pc EXCEPT ![r] = "cut"]
  /\ LeaveRelease(r)
  /\ LeaveLane(r)
  /\ UNCHANGED <<github, deploying, merged, rejecting, attaching, deletes, ver, lacks, seen>>

Merge ==
  /\ merged < NumVersions
  /\ merged' = merged + 1
  /\ UNCHANGED <<github, deploying, pc, ver, lacks, seen, rel, lane, rejecting, attaching, crashes, deletes>>

\* A person deletes a file from a draft; its upload, where one is in progress, fails.
DeleteFile(v, f) ==
  /\ deletes < MaxDeletes
  /\ rels[v] > 0
  /\ ~pub[v]
  /\ asset[v][f] # "absent"
  /\ IF HandsOffAtPublish THEN \A r \in Runs : cur[r] = v => pc[r] \notin {"progress", "publish"} ELSE TRUE
  /\ deletes' = deletes + 1
  /\ asset' = [asset EXCEPT ![v][f] = "absent"]
  /\ sending' = sending \ {<<v, f>>}
  /\ UNCHANGED <<deploying, merged, pc, ver, lacks, seen, rel, lane, tag, rels, pub, dep, rejected, rejecting, latest, looking, asked, crashes>>

\* A manual run's `reject` input, recorded by its deploy job before it plans: allowed for a tagged
\* version that is not published, then the marker is written. In the lane group no deploy job is
\* between its plan and its publication then.
RejectRead(v) ==
  /\ rejecting = 0
  /\ IF RejectsInGroup THEN lane = None ELSE TRUE
  /\ tag[v]
  /\ ~pub[v]
  /\ ~Released(v)
  /\ ~rejected[v]
  /\ rejecting' = v
  /\ UNCHANGED <<github, deploying, merged, pc, ver, lacks, seen, rel, lane, attaching, crashes, deletes>>

RejectMark ==
  /\ rejecting # 0
  /\ dep' = Ensured(rejecting)
  /\ rejected' = [rejected EXCEPT ![rejecting] = TRUE]
  /\ rejecting' = 0
  /\ UNCHANGED <<deploying, merged, pc, ver, lacks, seen, rel, lane, tag, rels, asset, pub, latest, attaching, crashes, deletes>>

----
Release(r) == RelRead(r) \/ RelCreate(r) \/ RelAttach(r) \/ RelUploaded(r)
\* A rejection being recorded in the lane group keeps the deploy jobs out of it.
Enter(r) == (IF RejectsInGroup THEN rejecting = 0 ELSE TRUE) /\ DepPlan(r)
Deploy(r) == Enter(r) \/ DepNext(r) \/ DepLook(r) \/ DepEnsure(r) \/ DepGate(r) \/ DepProgress(r) \/ DepPublish(r) \/ DepRecord(r) \/ DepClose(r)
Step(r) == Release(r) \/ Deploy(r)

Next ==
  \/ \E r \in Runs : Step(r) \/ Crash(r)
  \/ \E r \in Runs, v \in Versions : Start(r, v)
  \/ \E r \in Runs : Answer(r)
  \/ Merge
  \/ \E v \in Versions, f \in PersonFiles : Send(v, f) \/ Sent(v, f)
  \/ \E v \in Versions : Finish(v)
  \/ CutAttach
  \/ \E v \in Versions, f \in Files : DeleteFile(v, f)
  \/ \E v \in Versions : RejectRead(v)
  \/ RejectMark

\* Runs keep stepping, however often a group is taken, and every version's run is run again. A person
\* attaches what a draft waits for, and somebody's upload of it ends.
Fairness ==
  /\ \A v \in Versions, f \in PersonFiles : WF_vars(Send(v, f)) /\ WF_vars(Sent(v, f))
  /\ \A v \in Versions : WF_vars(Finish(v))
  /\ \A r \in Runs : SF_vars(Step(r))
  /\ \A v \in Versions : SF_vars(\E r \in Runs : Start(r, v))
  /\ WF_vars(Merge)
  /\ WF_vars(RejectMark)

Spec == Init /\ [][Next]_vars /\ Fairness

----
\* The promises.

\* A published release carries every file whole.
PublishedWhole == \A v \in Versions : pub[v] => \A f \in Files : asset[v][f] = "whole"
\* A rejected version is never published.
RejectedNeverPublished == \A v \in Versions : ~(rejected[v] /\ pub[v])
\* At most one GitHub Release exists on a tag.
OneReleasePerTag == \A v \in Versions : rels[v] <= 1
\* Whatever cuts a run off, a published version is known by its Deployment.
PublishedIsKnown == \A v \in Versions : pub[v] => dep[v] # "none"
\* A released version never loses the latest badge to an older one.
LatestIsNewest == \A v \in Versions : dep[v] = "success" => latest >= v
\* Where nothing was cut off, a complete draft is published by the runs there were: once everybody has
\* gone home, none is left that only a run somebody thinks of would publish.
Quiet == /\ crashes = 0
         /\ \A r \in Runs : pc[r] \in Resting
         /\ sending = {} /\ looking = {} /\ ~asked /\ rejecting = 0
NoneForgotten == Quiet => \A v \in Versions : ~(OpensGate(v) /\ ~pub[v])
\* Every version ends released, or rejected with no draft left.
Settled(v) == (pub[v] /\ Released(v)) \/ (rejected[v] /\ rels[v] = 0)
FilesConverge == <>[](\A v \in Versions : Settled(v))
====
