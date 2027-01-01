---- MODULE ReleaseFiles ----
\* Models: src/features/steps/lib/release-job.ts, src/features/steps/lib/deploy-job.ts,
\*   src/features/steps/lib/files-release.ts,
\*   src/features/steps/lib/files-settlement.ts, src/features/steps/lib/files-rejection.ts,
\*   src/features/steps/lib/github-release-step.ts, src/features/steps/lib/lane-deployment.ts,
\*   src/features/steps/lib/release-drafts.ts, src/features/observe/lib/observe-files.ts,
\*   src/features/plan/model/files-planner.ts, src/features/plan/model/files-version-plan.ts,
\*   src/features/plan/model/removed-files.ts, src/features/plan/model/files-target-in-lane.ts,
\*   src/features/plan/model/files-gate.ts, src/shared/api/github-assets.ts,
\*   src/features/attach/lib/attach-files.ts, src/features/attach/lib/file-upload.ts,
\*   src/features/attach/lib/publication-start.ts, src/features/steps/lib/files-waiting.ts,
\*   src/features/steps/lib/npm-approval-step.ts, workflow/release-kit.yml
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
\* With `Npm` the workspace has an npm target too, whose approval the lane asks for: the version is
\* staged before it is tagged, a person approves it or rejects it there, and the gate waits for the
\* approval; it is given up by npm's rejection and no other way.
\* With `Removes` the `files` target may leave the configuration at any moment, npm's staying.
\* See README.md for what is modelled and what is not.
EXTENDS Naturals, FiniteSets

CONSTANTS
  Runs,                 \* workflow runs that may be in flight at once
  NumVersions,          \* versions merged to the default branch over time: 1..NumVersions
  Files,                \* the release files of a version
  PersonFiles,          \* those of them a person builds and attaches; the workflow attaches the others
  Npm,                  \* TRUE: an npm target of the same workspace releases the version as well, on approval
  Removes,              \* TRUE: a person may remove the `files` target from the configuration, the npm target staying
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
  GateAsksNpm,          \* TRUE: the gate opens only once npm has published the version
  LeavesToGate,         \* TRUE: finishing npm's approval leaves the draft to the gate; FALSE: it publishes the draft
  ClosesFiles,          \* TRUE: npm's rejection closes the Deployment of the files as well
  AsksDeployment,       \* TRUE: a version whose Deployment names files waits for them though its run's configuration has no `files` target; FALSE: only the configuration is asked
  CountsNpmAlone,       \* TRUE: a version npm alone released keeps the latest badge from an older one with files
  ClosesAgain,          \* TRUE: a Deployment of the files that a job set `pending` over the rejection is closed again
  \* An assumption, not a choice: GitHub publishes a draft whatever it holds, so no read can exclude it.
  HandsOffAtPublish     \* TRUE: nobody deletes a file between the deploy job's last read and the publication

Versions == 1..NumVersions
Resting == {"idle", "failed"}

VARIABLES
  merged,     \* versions 1..merged are on the default branch
  removed,    \* whether the default branch's configuration has lost its `files` target
  targets,    \* whether the configuration each run is on has the `files` target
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
  dep,        \* the Deployment of the version's files: "none" | "new" | "pending" | "in_progress" | "success" | "inactive" | "rejected" | "reopened" (`pending` written over the rejection)
  npm,        \* the version on npm: "none" | "staged" | "published" | "freed" (rejected there, whose record may be missing)
  rejected,   \* whether the version's rejection is recorded
  rejecting,  \* the version whose rejection is under way (0: none): found allowed and not recorded yet; with `Npm`, recorded and not swept yet
  latest,     \* the version with the repository's latest badge (0: none)
  sending,    \* the uploads of people in progress, as <<version, file>>: GitHub takes one of a name at a time
  looking,    \* the versions whose `attach` uploaded its file and has yet to look whether it is complete
  asked,      \* whether an `attach` started a run that has not begun
  crashes,
  deletes

vars == <<merged, removed, targets, pc, ver, lacks, seen, todo, cur, top, short, rel, lane, tag, rels, asset, pub, dep, npm, rejected, rejecting, latest, sending, looking, asked, crashes, deletes>>
github == <<tag, rels, asset, pub, dep, rejected, latest>>
attaching == <<sending, looking, asked>>
commit == <<ver, targets>>
people == <<merged, removed, npm, rejecting, attaching, crashes, deletes>>
deploying == <<todo, cur, top, short>>

TypeOK ==
  /\ merged \in Versions
  /\ removed \in BOOLEAN
  /\ targets \in [Runs -> BOOLEAN]
  /\ pc \in [Runs -> {"idle", "stage", "release", "create", "attach", "upload", "deploy", "next", "look", "wait", "ensure", "gate", "progress", "publish", "record", "close", "failed"}]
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
  /\ dep \in [Versions -> {"none", "new", "pending", "in_progress", "success", "inactive", "rejected", "reopened"}]
  /\ npm \in [Versions -> {"none", "staged", "published", "freed"}]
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
  /\ removed = FALSE
  /\ targets = [r \in Runs |-> TRUE]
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
  /\ npm = [v \in Versions |-> "none"]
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
Released(v) == dep[v] \in {"success", "inactive"}                      \* haveReleased
\* Whether npm holds the version back from its release (`npmPublished`).
OnNpm(v) == ~Npm \/ npm[v] = "published"
HeldOnNpm(v) == GateAsksNpm /\ ~OnNpm(v)
OpensGate(v) == Lacking(v) = {} /\ rels[v] = 1 /\ ~rejected[v] /\ ~HeldOnNpm(v)
\* The versions a run of version v observes: its manifest's, and those a Deployment names.
Known(v) == {v} \cup {u \in Versions : dep[u] # "none"}
Publishable(v) == {u \in Known(v) : ~Released(u) /\ tag[u] /\ OpensGate(u)}
Newest(S) == IF S = {} THEN 0 ELSE CHOOSE u \in S : \A w \in S : w <= u
Oldest(S) == CHOOSE u \in S : \A w \in S : u <= w
\* The versions that keep the lane's place and the latest badge from an older one. One without a Deployment of
\* files is among them once npm alone released it, which its own Deployment says, no state of this model but
\* `pub`; a run without the target counts it from npm's approval on (`releasedWithoutFiles`).
Holding(r, v) == {u \in Known(v) : dep[u] = "success" \/ (SeesPublished /\ pub[u])} \cup {u \in Versions : dep[u] = "none" /\ (IF targets[r] THEN CountsNpmAlone /\ pub[u] ELSE npm[u] = "published")}
\* Whether a run counts a version as one released with files (`filesFact`).
WithFiles(r, v) == targets[r] \/ (AsksDeployment /\ dep[v] # "none")

----
\* What a run forgets when it ends, fails or is cut off: everything it read and the commit it was on. No later
\* run reads any of it, so a run at rest is one state and not one for every way it came to rest.
Forget(r) ==
  /\ ver' = [ver EXCEPT ![r] = 1]
  /\ targets' = [targets EXCEPT ![r] = TRUE]
  /\ lacks' = [lacks EXCEPT ![r] = {}]
  /\ todo' = [todo EXCEPT ![r] = {}]
  /\ cur' = [cur EXCEPT ![r] = 0]
  /\ top' = [top EXCEPT ![r] = 0]
  /\ short' = [short EXCEPT ![r] = FALSE]

\* A run: a push, a manual run or a rerun on the commit of any version merged so far.

Begin(r, v) ==
  /\ pc[r] \in Resting
  /\ v <= merged
  /\ pc' = [pc EXCEPT ![r] = IF Npm THEN "stage" ELSE "release"]
  /\ ver' = [ver EXCEPT ![r] = v]
  /\ \E now \in (IF removed THEN BOOLEAN ELSE {TRUE}) : targets' = [targets EXCEPT ![r] = now]
  /\ UNCHANGED <<github, deploying, merged, removed, npm, lacks, seen, rejecting, sending, looking, crashes, deletes, rel, lane>>

Start(r, v) == Begin(r, v) /\ UNCHANGED asked

\* The run an `attach` started, on the default branch's newest commit.
Answer(r) == asked /\ Begin(r, merged) /\ asked' = FALSE

\* The publish job stages the version, which npm takes once. A tagged version that npm lacks was freed
\* by a rejection there, and so was one whose rejection is recorded: neither is staged again.
Stage(r) ==
  LET v == ver[r] IN
  /\ pc[r] = "stage"
  /\ npm' = IF npm[v] \in {"none", "freed"} /\ ~tag[v] /\ ~rejected[v] THEN [npm EXCEPT ![v] = "staged"] ELSE npm
  /\ pc' = [pc EXCEPT ![r] = "release"]
  /\ UNCHANGED <<github, deploying, merged, removed, commit, lacks, seen, rel, lane, rejecting, attaching, crashes, deletes>>

\* The release job enters its group, plans afresh, tags the version and probes for its draft. A
\* version that is published or rejected, or whose draft has every file of the workflow, needs
\* nothing of it, and neither does one npm freed before it was tagged.
RelRead(r) ==
  LET v == ver[r] IN
  /\ pc[r] = "release"
  /\ IF Serialized THEN rel = None ELSE TRUE
  /\ IF rejected[v] \/ pub[v] \/ (npm[v] = "freed" /\ ~tag[v]) \/ (rels[v] > 0 /\ (IF targets[r] THEN Buildable(v) = {} ELSE TRUE))
     THEN /\ pc' = [pc EXCEPT ![r] = "deploy"]
          /\ UNCHANGED <<seen, tag, rel>>
     ELSE /\ pc' = [pc EXCEPT ![r] = "create"]
          /\ seen' = [seen EXCEPT ![r] = rels[v] > 0]
          /\ tag' = [tag EXCEPT ![v] = TRUE]
          /\ rel' = IF Serialized THEN r ELSE rel
  /\ UNCHANGED <<people, deploying, commit, lacks, lane, rels, asset, pub, dep, rejected, latest>>

\* The draft is made where the probe found none, which GitHub accepts a second time on one tag; the
\* job then goes on with the files of the workflow it lacks.
RelCreate(r) ==
  LET v == ver[r] IN
  /\ pc[r] = "create"
  /\ rels[v] < 2
  /\ rels' = IF seen[r] THEN rels ELSE [rels EXCEPT ![v] = @ + 1]
  /\ lacks' = [lacks EXCEPT ![r] = IF targets[r] THEN Buildable(v) ELSE {}]
  /\ seen' = [seen EXCEPT ![r] = FALSE]
  /\ pc' = [pc EXCEPT ![r] = "attach"]
  /\ UNCHANGED <<people, deploying, commit, rel, lane, tag, asset, pub, dep, rejected, latest>>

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
          /\ UNCHANGED <<asset, commit, lacks, deploying>>
     ELSE IF rels[v] = 0 \/ (asset[v][f] = "half" /\ ~ReplacesHalf)
     THEN /\ pc' = [pc EXCEPT ![r] = "failed"]
          /\ LeaveRelease(r)
          /\ Forget(r)
          /\ UNCHANGED asset
     ELSE /\ pc' = [pc EXCEPT ![r] = "upload"]
          /\ asset' = [asset EXCEPT ![v][f] = "half"]
          /\ UNCHANGED <<rel, commit, lacks, deploying>>
  /\ UNCHANGED <<people, seen, lane, tag, rels, pub, dep, rejected, latest>>

RelUploaded(r) ==
  LET v == ver[r]
      f == CHOOSE g \in lacks[r] : TRUE IN
  /\ pc[r] = "upload"
  /\ IF rels[v] = 0
     THEN /\ pc' = [pc EXCEPT ![r] = "failed"]
          /\ LeaveRelease(r)
          /\ Forget(r)
          /\ UNCHANGED asset
     ELSE /\ pc' = [pc EXCEPT ![r] = "attach"]
          /\ asset' = [asset EXCEPT ![v][f] = "whole"]
          /\ lacks' = [lacks EXCEPT ![r] = @ \ {f}]
          /\ UNCHANGED <<rel, commit, deploying>>
  /\ UNCHANGED <<people, seen, lane, tag, rels, pub, dep, rejected, latest>>

----
\* The deploy job.

LeaveLane(r) == lane' = IF lane = r THEN None ELSE lane

\* The Deployments with those of the files of some rejected versions closed: npm's rejection is recorded
\* on npm's own Deployment, which is no state of this model but `rejected`.
Closed(S) == [u \in Versions |-> IF Npm /\ ClosesFiles /\ u \in S /\ dep[u] \in (IF ClosesAgain THEN {"new", "pending", "in_progress", "reopened"} ELSE {"new", "pending", "in_progress"}) THEN "rejected" ELSE dep[u]]
Swept(S) == /\ rels' = [u \in Versions |-> IF u \in S THEN 0 ELSE rels[u]]
            /\ asset' = [u \in Versions |-> IF u \in S THEN [f \in Files |-> "absent"] ELSE asset[u]]

\* It enters the lane group, plans afresh and deletes the drafts left on rejected versions. Of npm's own
\* steps only the one that touches the draft is modelled: a finished approval publishes the draft of a
\* version without files, and any draft where `LeavesToGate` is FALSE.
DepPlan(r) ==
  LET v == ver[r]
      swept == {u \in Known(v) : rejected[u] /\ ~pub[u]}
      finished == {u \in Versions : Npm /\ npm[u] = "published" /\ rels[u] = 1 /\ ~rejected[u] /\ ~pub[u] /\ ~(LeavesToGate /\ WithFiles(r, u))} IN
  /\ pc[r] = "deploy"
  /\ lane = None
  /\ lane' = r
  /\ todo' = [todo EXCEPT ![r] = {u \in Publishable(v) : WithFiles(r, u)}]
  /\ top' = [top EXCEPT ![r] = Newest(Holding(r, v))]
  /\ short' = [short EXCEPT ![r] = WithFiles(r, v) /\ ~rejected[v] /\ ~pub[v] /\ ~Released(v) /\ (Lacking(v) # {} \/ HeldOnNpm(v))]
  /\ Swept(swept)
  /\ dep' = Closed(swept)
  /\ pub' = [u \in Versions |-> pub[u] \/ u \in finished]
  /\ latest' = Newest({latest} \cup finished)
  /\ pc' = [pc EXCEPT ![r] = "next"]
  /\ UNCHANGED <<people, commit, lacks, seen, cur, rel, tag, rejected>>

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
          /\ UNCHANGED <<commit, lacks, todo, top, lane>>
     ELSE IF left # {}
     THEN /\ cur' = [cur EXCEPT ![r] = Oldest(left)]
          /\ todo' = [todo EXCEPT ![r] = @ \ {Oldest(left)}]
          /\ pc' = [pc EXCEPT ![r] = "ensure"]
          /\ UNCHANGED <<commit, lacks, top, short, dep, lane>>
     ELSE /\ pc' = [pc EXCEPT ![r] = "idle"]
          /\ LeaveLane(r)
          /\ Forget(r)
          /\ UNCHANGED dep
  /\ UNCHANGED <<people, seen, rel, tag, rels, asset, pub, rejected, latest>>

\* All the gate asks of the incomplete version read again. It is published where it got its last file and
\* npm's approval meanwhile, and swept where npm's rejection was recorded; else it waits, which `DepWait`
\* records where the Deployment the job made or read has no status yet.
DepLook(r) ==
  LET v == cur[r] IN
  /\ pc[r] = "look"
  /\ IF LooksAgain /\ Npm /\ rejected[v]
     THEN /\ pc' = [pc EXCEPT ![r] = "next"]
          /\ dep' = Closed({v})
          /\ Swept({v})
     ELSE IF LooksAgain /\ Lacking(v) = {} /\ ~HeldOnNpm(v)
     THEN /\ pc' = [pc EXCEPT ![r] = "gate"]
          /\ UNCHANGED <<dep, rels, asset>>
     ELSE /\ pc' = [pc EXCEPT ![r] = IF dep[v] = "new" THEN "wait" ELSE "next"]
          /\ UNCHANGED <<dep, rels, asset>>
  /\ UNCHANGED <<people, deploying, commit, lacks, seen, rel, lane, tag, pub, rejected, latest>>

\* `pending` on the Deployment as the job read it: npm's rejection, in no group, may have closed it since,
\* and is written over then. The job goes on with the next version; whether it ends green, where the version
\* waits for a person or npm alone, or red changes nothing of the state.
DepWait(r) ==
  LET v == cur[r] IN
  /\ pc[r] = "wait"
  /\ dep' = [dep EXCEPT ![v] = IF @ = "rejected" THEN "reopened" ELSE "pending"]
  /\ pc' = [pc EXCEPT ![r] = "next"]
  /\ UNCHANGED <<people, deploying, commit, lacks, seen, rel, lane, tag, rels, asset, pub, rejected, latest>>

DepEnsure(r) ==
  /\ pc[r] = "ensure"
  /\ dep' = IF DeploymentFirst THEN Ensured(cur[r]) ELSE dep
  /\ pc' = [pc EXCEPT ![r] = "gate"]
  /\ UNCHANGED <<people, deploying, commit, lacks, seen, rel, lane, tag, rels, asset, pub, rejected, latest>>

\* `completeRelease`: the release read once more. A file gone since the plan fails the version, and the
\* job goes on with the next one.
DepGate(r) ==
  /\ pc[r] = "gate"
  /\ IF ~RereadsGate \/ (Lacking(cur[r]) = {} /\ rels[cur[r]] = 1)
     THEN pc' = [pc EXCEPT ![r] = "progress"]
     ELSE pc' = [pc EXCEPT ![r] = "next"]
  /\ UNCHANGED <<github, people, deploying, commit, lacks, seen, rel, lane>>

DepProgress(r) ==
  /\ pc[r] = "progress"
  /\ dep' = IF dep[cur[r]] \in {"new", "pending"} THEN [dep EXCEPT ![cur[r]] = "in_progress"] ELSE dep
  /\ pc' = [pc EXCEPT ![r] = "publish"]
  /\ UNCHANGED <<people, deploying, commit, lacks, seen, rel, lane, tag, rels, asset, pub, rejected, latest>>

DepPublish(r) ==
  LET v == cur[r] IN
  /\ pc[r] = "publish"
  /\ pub' = [pub EXCEPT ![v] = TRUE]
  /\ latest' = IF pub[v] \/ top[r] > v THEN latest ELSE v
  /\ pc' = [pc EXCEPT ![r] = IF DeploymentFirst THEN "close" ELSE "record"]
  /\ UNCHANGED <<people, deploying, commit, lacks, seen, rel, lane, tag, rels, asset, dep, rejected>>

\* The mutation's late Deployment (`DeploymentFirst` = FALSE).
DepRecord(r) ==
  /\ pc[r] = "record"
  /\ dep' = Ensured(cur[r])
  /\ pc' = [pc EXCEPT ![r] = "close"]
  /\ UNCHANGED <<people, deploying, commit, lacks, seen, rel, lane, tag, rels, asset, pub, rejected, latest>>

DepClose(r) ==
  LET v == cur[r] IN
  /\ pc[r] = "close"
  /\ dep' = IF Released(v) THEN dep ELSE [dep EXCEPT ![v] = IF top[r] > v THEN "inactive" ELSE "success"]
  /\ pc' = [pc EXCEPT ![r] = "next"]
  /\ UNCHANGED <<people, deploying, commit, lacks, seen, rel, lane, tag, rels, asset, pub, rejected, latest>>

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
  /\ UNCHANGED <<deploying, merged, removed, npm, pc, commit, lacks, seen, rel, lane, tag, rels, pub, dep, rejected, rejecting, latest, looking, asked, crashes, deletes>>

\* The upload ends; one whose draft was swept meanwhile fails.
Sent(v, f) ==
  /\ <<v, f>> \in sending
  /\ sending' = sending \ {<<v, f>>}
  /\ IF rels[v] = 0
     THEN UNCHANGED <<asset, looking>>
     ELSE /\ asset' = [asset EXCEPT ![v][f] = "whole"]
          /\ looking' = looking \cup {v}
  /\ UNCHANGED <<deploying, merged, removed, npm, pc, commit, lacks, seen, rel, lane, tag, rels, pub, dep, rejected, rejecting, latest, asked, crashes, deletes>>

\* The version read after the upload: a complete one that is not published yet has a run started, if
\* a Deployment says which workflow; without one, the run that drafted it has its deploy job to come.
Finish(v) ==
  /\ v \in looking
  /\ looking' = looking \ {v}
  /\ asked' = (asked \/ (OpensGate(v) /\ ~pub[v] /\ dep[v] # "none"))
  /\ UNCHANGED <<github, deploying, merged, removed, npm, pc, commit, lacks, seen, rel, lane, rejecting, sending, crashes, deletes>>

\* An `attach` cut off in its upload, whose file stays half uploaded, or before it looks.
CutAttach ==
  /\ crashes < MaxCrashes
  /\ crashes' = crashes + 1
  /\ \/ \E upload \in sending : sending' = sending \ {upload} /\ UNCHANGED looking
     \/ \E v \in looking : looking' = looking \ {v} /\ UNCHANGED sending
  /\ UNCHANGED <<github, deploying, merged, removed, npm, pc, commit, lacks, seen, rel, lane, rejecting, asked, deletes>>

----
\* The rest of the world.

\* A run cut off before any step; the groups it held are free again.
Crash(r) ==
  /\ pc[r] \notin Resting
  /\ crashes < MaxCrashes
  /\ crashes' = crashes + 1
  /\ pc' = [pc EXCEPT ![r] = "idle"]
  /\ LeaveRelease(r)
  /\ LeaveLane(r)
  /\ Forget(r)
  /\ seen' = [seen EXCEPT ![r] = FALSE]
  /\ UNCHANGED <<github, merged, removed, npm, rejecting, attaching, deletes>>

\* A commit removes the `files` target; the runs of older commits, rerun or still going, have it.
RemoveTarget ==
  /\ Removes
  /\ ~removed
  /\ removed' = TRUE
  /\ UNCHANGED <<github, deploying, merged, npm, pc, commit, lacks, seen, rel, lane, rejecting, attaching, crashes, deletes>>

Merge ==
  /\ merged < NumVersions
  /\ merged' = merged + 1
  /\ UNCHANGED <<github, deploying, removed, npm, pc, commit, lacks, seen, rel, lane, rejecting, attaching, crashes, deletes>>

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
  /\ UNCHANGED <<deploying, merged, removed, npm, pc, commit, lacks, seen, rel, lane, tag, rels, pub, dep, rejected, rejecting, latest, looking, asked, crashes>>

\* A manual run's `reject` input, recorded by its deploy job before it plans: allowed for a tagged
\* version that is not published, then the marker is written. In the lane group no deploy job is
\* between its plan and its publication then.
RejectRead(v) ==
  /\ ~Npm
  /\ rejecting = 0
  /\ IF RejectsInGroup THEN lane = None ELSE TRUE
  /\ tag[v]
  /\ ~pub[v]
  /\ ~Released(v)
  /\ ~rejected[v]
  /\ rejecting' = v
  /\ UNCHANGED <<github, deploying, merged, removed, npm, pc, commit, lacks, seen, rel, lane, attaching, crashes, deletes>>

RejectMark ==
  /\ ~Npm
  /\ rejecting # 0
  /\ dep' = Ensured(rejecting)
  /\ rejected' = [rejected EXCEPT ![rejecting] = TRUE]
  /\ rejecting' = 0
  /\ UNCHANGED <<deploying, merged, removed, npm, pc, commit, lacks, seen, rel, lane, tag, rels, asset, pub, latest, attaching, crashes, deletes>>

\* A person approves the staged version, which starts a run where a Deployment says which workflow; without
\* one, the run that staged it has its deploy job to come.
Approve(v) ==
  /\ npm[v] = "staged"
  /\ npm' = [npm EXCEPT ![v] = "published"]
  /\ asked' = (asked \/ dep[v] # "none")
  /\ UNCHANGED <<github, deploying, merged, removed, pc, commit, lacks, seen, rel, lane, rejecting, sending, looking, crashes, deletes>>

\* A person rejects it, on npmjs.com or by the first half of `release-kit reject`: npm frees the version.
RejectOnNpm(v) ==
  /\ npm[v] = "staged"
  /\ npm' = [npm EXCEPT ![v] = "freed"]
  /\ UNCHANGED <<github, deploying, merged, removed, pc, commit, lacks, seen, rel, lane, rejecting, attaching, crashes, deletes>>

\* The rest of `release-kit reject`, in no group: the rejection recorded on npm's Deployment while npm
\* lacks the version, then the Deployment of the files closed and the draft deleted.
RecordReject(v) ==
  /\ npm[v] = "freed"
  /\ rejecting = 0
  /\ ~rejected[v]
  /\ rejected' = [rejected EXCEPT ![v] = TRUE]
  /\ rejecting' = v
  /\ UNCHANGED <<deploying, merged, removed, npm, pc, commit, lacks, seen, rel, lane, tag, rels, asset, pub, dep, latest, attaching, crashes, deletes>>

SweepReject ==
  /\ Npm
  /\ rejecting # 0
  /\ dep' = Closed({rejecting})
  /\ Swept({rejecting})
  /\ rejecting' = 0
  /\ UNCHANGED <<deploying, merged, removed, npm, pc, commit, lacks, seen, rel, lane, tag, pub, rejected, latest, attaching, crashes, deletes>>

\* A `reject` cut off once the rejection is recorded: the next deploy job sweeps the version.
CutReject ==
  /\ Npm
  /\ rejecting # 0
  /\ crashes < MaxCrashes
  /\ crashes' = crashes + 1
  /\ rejecting' = 0
  /\ UNCHANGED <<github, deploying, merged, removed, npm, pc, commit, lacks, seen, rel, lane, attaching, deletes>>

----
Release(r) == Stage(r) \/ RelRead(r) \/ RelCreate(r) \/ RelAttach(r) \/ RelUploaded(r)
\* A rejection being recorded in the lane group keeps the deploy jobs out of it.
Enter(r) == (IF RejectsInGroup /\ ~Npm THEN rejecting = 0 ELSE TRUE) /\ DepPlan(r)
Deploy(r) == Enter(r) \/ DepNext(r) \/ DepLook(r) \/ DepWait(r) \/ DepEnsure(r) \/ DepGate(r) \/ DepProgress(r) \/ DepPublish(r) \/ DepRecord(r) \/ DepClose(r)
Step(r) == Release(r) \/ Deploy(r)

Next ==
  \/ \E r \in Runs : Step(r) \/ Crash(r)
  \/ \E r \in Runs, v \in Versions : Start(r, v)
  \/ \E r \in Runs : Answer(r)
  \/ Merge
  \/ RemoveTarget
  \/ \E v \in Versions, f \in PersonFiles : Send(v, f) \/ Sent(v, f)
  \/ \E v \in Versions : Finish(v)
  \/ CutAttach
  \/ \E v \in Versions, f \in Files : DeleteFile(v, f)
  \/ \E v \in Versions : RejectRead(v)
  \/ RejectMark
  \/ \E v \in Versions : Approve(v) \/ RejectOnNpm(v) \/ RecordReject(v)
  \/ SweepReject
  \/ CutReject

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

\* Beside npm, a person also decides every version that stays staged and records every rejection made there,
\* however often a run stages the version again. The configurations with `Npm` check this one: the others need
\* none of it, and each fairness condition slows their check.
NpmSpec == /\ Spec
           /\ \A v \in Versions : SF_vars(Approve(v) \/ RejectOnNpm(v)) /\ SF_vars(RecordReject(v))
           /\ WF_vars(SweepReject)

\* Where the target may be removed, a person also reruns a run of a commit that had it, or puts it back: a file of
\* the workflow the draft lacks is built by no other run.
RemovedSpec == NpmSpec /\ \A v \in Versions : SF_vars(\E r \in Runs : Start(r, v) /\ targets'[r])

----
\* The promises.

\* A published release carries every file whole.
PublishedWhole == \A v \in Versions : pub[v] => \A f \in Files : asset[v][f] = "whole"
\* Where the target may be removed, that holds of every version a Deployment of files names; one drafted for
\* files and cut off before it has none left nothing that says so.
RecordedWhole == \A v \in Versions : (pub[v] /\ dep[v] # "none") => \A f \in Files : asset[v][f] = "whole"
\* A rejected version is never published.
RejectedNeverPublished == \A v \in Versions : ~(rejected[v] /\ pub[v])
\* A GitHub Release beside npm is published only for a version npm has published.
ReleasedOnlyOnNpm == \A v \in Versions : pub[v] => OnNpm(v)
\* At most one GitHub Release exists on a tag.
OneReleasePerTag == \A v \in Versions : rels[v] <= 1
\* Whatever cuts a run off, a published version is known by its Deployment.
PublishedIsKnown == \A v \in Versions : pub[v] => dep[v] # "none"
\* A released version never loses the latest badge to an older one.
LatestIsNewest == \A v \in Versions : dep[v] = "success" => latest >= v
\* No older version has the badge once a version is published, whether that has files or not.
BadgeIsNewest == \A v \in Versions : pub[v] => latest \notin 1..(v - 1)
\* Where nothing was cut off, a complete draft is published by the runs there were: once everybody has
\* gone home, none is left that only a run somebody thinks of would publish. A job that failed, since the
\* draft it uploads to was swept by a rejection meanwhile, is red and is run again by a person, so it is
\* not quiet.
Quiet == /\ crashes = 0
         /\ \A r \in Runs : pc[r] = "idle"
         /\ sending = {} /\ looking = {} /\ ~asked /\ rejecting = 0
NoneForgotten == Quiet => \A v \in Versions : ~(OpensGate(v) /\ ~pub[v])
\* Every version ends released, or rejected with no draft left and, beside npm, no Deployment of its files open.
Settled(v) ==
  \/ pub[v] /\ (Released(v) \/ (removed /\ dep[v] = "none"))
  \/ rejected[v] /\ rels[v] = 0 /\ (Npm => dep[v] \in {"none", "rejected"})
FilesConverge == <>[](\A v \in Versions : Settled(v))
====
