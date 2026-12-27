---- MODULE ReleaseFiles ----
\* Models: src/features/steps/lib/stage-jobs.ts, src/features/steps/lib/file-release.ts,
\*   src/features/steps/lib/file-gate.ts, src/features/steps/lib/file-rejection.ts,
\*   src/features/steps/lib/github-release-step.ts, src/features/steps/lib/lane-deployment.ts,
\*   src/features/steps/lib/rejection-sweep.ts, src/features/observe/lib/observe-files.ts,
\*   src/features/plan/model/file-plan.ts, src/features/plan/model/file-version-plan.ts,
\*   src/features/plan/model/release-gate.ts, src/shared/api/github-assets.ts,
\*   workflow/release-kit.yml
\*
\* release-kit's protocol for one `files` target in one lane without approval. A run is on one
\* version's commit. Its release job, in the Project's release group, tags the version, drafts its
\* GitHub Release and attaches each file the draft lacks. Its deploy job, in the target x lane
\* group, publishes every version it knows whose files are all attached: its own, and any with a
\* Deployment. The groups differ, so one run's release job runs beside another's deploy job. An
\* upload is two actions, since one that breaks off leaves a half-uploaded file of the same name. A
\* person may delete a file from a draft, start or rerun a run on any version's commit, and give a
\* version up with a manual run's `reject` input. A run may be cut off before any step.
\* See README.md for what is modelled and what is not.
EXTENDS Naturals, FiniteSets

CONSTANTS
  Runs,                 \* workflow runs that may be in flight at once
  NumVersions,          \* versions merged to the default branch over time: 1..NumVersions
  Files,                \* the release files of a version
  MaxCrashes,           \* bound on how many times runs are cut off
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
  rel,        \* the run holding the Project's release group, or None
  lane,       \* the run holding the target x lane group, or None
  tag,        \* whether a version is tagged
  rels,       \* how many GitHub Releases are on a version's tag
  asset,      \* each file on the release: "absent" | "half" | "whole"
  pub,        \* whether the version's GitHub Release is published
  dep,        \* the version's Deployment: "none" | "new" | "pending" | "in_progress" | "success" | "inactive"
  rejected,   \* whether the version's rejection is recorded
  rejecting,  \* the version whose rejection was found allowed and is not recorded yet (0: none)
  latest,     \* the version with the repository's latest badge (0: none)
  crashes,
  deletes

vars == <<merged, pc, ver, lacks, seen, todo, cur, top, rel, lane, tag, rels, asset, pub, dep, rejected, rejecting, latest, crashes, deletes>>
github == <<tag, rels, asset, pub, dep, rejected, latest>>
people == <<merged, rejecting, crashes, deletes>>
deploying == <<todo, cur, top>>

TypeOK ==
  /\ merged \in Versions
  /\ pc \in [Runs -> {"idle", "release", "create", "attach", "upload", "deploy", "next", "ensure", "gate", "progress", "publish", "record", "close", "cut", "failed"}]
  /\ ver \in [Runs -> Versions]
  /\ lacks \in [Runs -> SUBSET Files]
  /\ seen \in [Runs -> BOOLEAN]
  /\ todo \in [Runs -> SUBSET Versions]
  /\ cur \in [Runs -> 0..NumVersions]
  /\ top \in [Runs -> 0..NumVersions]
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
  /\ crashes = 0
  /\ deletes = 0

----
\* What the planner derives from the state it observes.

Attached(v, f) == IF CountsWhole THEN asset[v][f] = "whole" ELSE asset[v][f] # "absent"
Lacking(v) == {f \in Files : ~Attached(v, f)}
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

Start(r, v) ==
  /\ pc[r] \in Resting
  /\ v <= merged
  /\ pc' = [pc EXCEPT ![r] = "release"]
  /\ ver' = [ver EXCEPT ![r] = v]
  /\ lacks' = [lacks EXCEPT ![r] = {}]
  /\ seen' = [seen EXCEPT ![r] = FALSE]
  /\ todo' = [todo EXCEPT ![r] = {}]
  /\ cur' = [cur EXCEPT ![r] = 0]
  /\ top' = [top EXCEPT ![r] = 0]
  /\ UNCHANGED <<github, people, rel, lane>>

\* The release job enters its group, plans afresh, tags the version and probes for its draft. A
\* version that is published, rejected or complete needs nothing of it.
RelRead(r) ==
  LET v == ver[r] IN
  /\ pc[r] = "release"
  /\ IF Serialized THEN rel = None ELSE TRUE
  /\ IF rejected[v] \/ pub[v] \/ (rels[v] > 0 /\ Lacking(v) = {})
     THEN /\ pc' = [pc EXCEPT ![r] = "deploy"]
          /\ UNCHANGED <<seen, tag, rel>>
     ELSE /\ pc' = [pc EXCEPT ![r] = "create"]
          /\ seen' = [seen EXCEPT ![r] = rels[v] > 0]
          /\ tag' = [tag EXCEPT ![v] = TRUE]
          /\ rel' = IF Serialized THEN r ELSE rel
  /\ UNCHANGED <<people, deploying, ver, lacks, lane, rels, asset, pub, dep, rejected, latest>>

\* The draft is made where the probe found none, which GitHub accepts a second time on one tag; the
\* job then goes on with the files it lacks.
RelCreate(r) ==
  LET v == ver[r] IN
  /\ pc[r] = "create"
  /\ rels[v] < 2
  /\ rels' = IF seen[r] THEN rels ELSE [rels EXCEPT ![v] = @ + 1]
  /\ lacks' = [lacks EXCEPT ![r] = Lacking(v)]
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
  LET swept == {u \in Known(ver[r]) : rejected[u] /\ ~pub[u]} IN
  /\ pc[r] = "deploy"
  /\ lane = None
  /\ lane' = r
  /\ todo' = [todo EXCEPT ![r] = Publishable(ver[r])]
  /\ top' = [top EXCEPT ![r] = Newest(Holding(ver[r]))]
  /\ rels' = [u \in Versions |-> IF u \in swept THEN 0 ELSE rels[u]]
  /\ asset' = [u \in Versions |-> IF u \in swept THEN [f \in Files |-> "absent"] ELSE asset[u]]
  /\ pc' = [pc EXCEPT ![r] = "next"]
  /\ UNCHANGED <<people, ver, lacks, seen, cur, rel, tag, pub, dep, rejected, latest>>

\* The oldest version still to publish; after the last, the run's own version is refused where it
\* lacks a file (its Deployment made `pending`, so that every later run knows it), else the job ends.
DepNext(r) ==
  LET v == ver[r]
      incomplete == ~rejected[v] /\ ~pub[v] /\ ~Released(v) /\ Lacking(v) # {} IN
  /\ pc[r] = "next"
  /\ IF todo[r] # {}
     THEN /\ cur' = [cur EXCEPT ![r] = Oldest(todo[r])]
          /\ todo' = [todo EXCEPT ![r] = @ \ {Oldest(@)}]
          /\ pc' = [pc EXCEPT ![r] = "ensure"]
          /\ UNCHANGED <<dep, lane>>
     ELSE /\ cur' = [cur EXCEPT ![r] = 0]
          /\ UNCHANGED todo
          /\ dep' = IF incomplete /\ dep[v] \in {"none", "new"} THEN [dep EXCEPT ![v] = "pending"] ELSE dep
          /\ pc' = [pc EXCEPT ![r] = IF incomplete THEN "failed" ELSE "idle"]
          /\ LeaveLane(r)
  /\ UNCHANGED <<people, ver, lacks, seen, top, rel, tag, rels, asset, pub, rejected, latest>>

Ensured(v) == IF dep[v] = "none" THEN [dep EXCEPT ![v] = "new"] ELSE dep

DepEnsure(r) ==
  /\ pc[r] = "ensure"
  /\ dep' = IF DeploymentFirst THEN Ensured(cur[r]) ELSE dep
  /\ pc' = [pc EXCEPT ![r] = "gate"]
  /\ UNCHANGED <<people, deploying, ver, lacks, seen, rel, lane, tag, rels, asset, pub, rejected, latest>>

\* `completeRelease`: the release read once more; a file gone since the plan fails the job.
DepGate(r) ==
  /\ pc[r] = "gate"
  /\ IF ~RereadsGate \/ (Lacking(cur[r]) = {} /\ rels[cur[r]] = 1)
     THEN /\ pc' = [pc EXCEPT ![r] = "progress"]
          /\ UNCHANGED lane
     ELSE /\ pc' = [pc EXCEPT ![r] = "failed"]
          /\ LeaveLane(r)
  /\ UNCHANGED <<github, people, deploying, ver, lacks, seen, rel>>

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
\* The rest of the world.

\* A run cut off before any step; the groups it held are free again.
Crash(r) ==
  /\ pc[r] \notin Resting
  /\ crashes < MaxCrashes
  /\ crashes' = crashes + 1
  /\ pc' = [pc EXCEPT ![r] = "cut"]
  /\ LeaveRelease(r)
  /\ LeaveLane(r)
  /\ UNCHANGED <<github, deploying, merged, rejecting, deletes, ver, lacks, seen>>

Merge ==
  /\ merged < NumVersions
  /\ merged' = merged + 1
  /\ UNCHANGED <<github, deploying, pc, ver, lacks, seen, rel, lane, rejecting, crashes, deletes>>

\* A person deletes a file from a draft.
DeleteFile(v, f) ==
  /\ deletes < MaxDeletes
  /\ rels[v] > 0
  /\ ~pub[v]
  /\ asset[v][f] # "absent"
  /\ IF HandsOffAtPublish THEN \A r \in Runs : cur[r] = v => pc[r] \notin {"progress", "publish"} ELSE TRUE
  /\ deletes' = deletes + 1
  /\ asset' = [asset EXCEPT ![v][f] = "absent"]
  /\ UNCHANGED <<deploying, merged, pc, ver, lacks, seen, rel, lane, tag, rels, pub, dep, rejected, rejecting, latest, crashes>>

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
  /\ UNCHANGED <<github, deploying, merged, pc, ver, lacks, seen, rel, lane, crashes, deletes>>

RejectMark ==
  /\ rejecting # 0
  /\ dep' = Ensured(rejecting)
  /\ rejected' = [rejected EXCEPT ![rejecting] = TRUE]
  /\ rejecting' = 0
  /\ UNCHANGED <<deploying, merged, pc, ver, lacks, seen, rel, lane, tag, rels, asset, pub, latest, crashes, deletes>>

----
Release(r) == RelRead(r) \/ RelCreate(r) \/ RelAttach(r) \/ RelUploaded(r)
\* A rejection being recorded in the lane group keeps the deploy jobs out of it.
Enter(r) == (IF RejectsInGroup THEN rejecting = 0 ELSE TRUE) /\ DepPlan(r)
Deploy(r) == Enter(r) \/ DepNext(r) \/ DepEnsure(r) \/ DepGate(r) \/ DepProgress(r) \/ DepPublish(r) \/ DepRecord(r) \/ DepClose(r)
Step(r) == Release(r) \/ Deploy(r)

Next ==
  \/ \E r \in Runs : Step(r) \/ Crash(r)
  \/ \E r \in Runs, v \in Versions : Start(r, v)
  \/ Merge
  \/ \E v \in Versions, f \in Files : DeleteFile(v, f)
  \/ \E v \in Versions : RejectRead(v)
  \/ RejectMark

\* Runs keep stepping, however often a group is taken, and every version's run is run again.
Fairness ==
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
\* Every version ends released, or rejected with no draft left.
Settled(v) == (pub[v] /\ Released(v)) \/ (rejected[v] /\ rels[v] = 0)
FilesConverge == <>[](\A v \in Versions : Settled(v))
====
