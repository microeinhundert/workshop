---- MODULE ReleaseSteps ----
\* Models: src/features/steps/lib/publish-job.ts, src/features/steps/lib/release-job.ts,
\*   src/features/steps/lib/deploy-job.ts, src/features/steps/lib/npm-approval-step.ts,
\*   src/features/steps/lib/lane-deployment.ts, src/features/steps/lib/npm-lane-step.ts,
\*   src/features/steps/lib/npm-rejection-sweep.ts, src/features/steps/lib/release-drafts.ts,
\*   src/features/steps/lib/github-release-step.ts, src/features/steps/lib/tag-step.ts,
\*   src/features/steps/lib/release-stages.ts,
\*   src/features/kinds/lib/npm-kind.ts, src/features/approval/lib/rejection-input.ts,
\*   src/features/approval/lib/reject-version.ts, src/features/observe/model/deployments.ts,
\*   src/features/observe/model/rejection.ts, src/features/plan/model/npm-decision.ts,
\*   workflow/release-kit.yml
\*
\* release-kit's step protocol for one npm target with one approval lane (`prod`, approved by a
\* person with 2FA on `npm stage publish`), released by runs that re-probe durable state before
\* every write. A run's jobs enter three critical sections one after the other and leave each
\* before the next: the publish job in the target x lane concurrency group, the release job in the
\* Project's release group, the deploy job in the target x lane group again. Runs interleave with
\* each other between and outside those sections, with the person approving or rejecting (who is
\* in no group), and may be cut off before any step. A step that reads and then writes is two
\* actions unless the platform makes the write create-if-absent or the section's group keeps every
\* other writer out. See README.md for what is modelled and what is not.
EXTENDS Naturals, FiniteSets

CONSTANTS
  Runs,                  \* workflow runs that may be in flight at once
  NumVersions,           \* versions merged to the default branch over time: 1..NumVersions
  MaxCrashes,            \* bound on how many times runs are cut off
  None,                  \* model value: no run holds a concurrency group
  \* Design choices; README.md says which value each configuration uses and why.
  ReproducibleBuild,     \* TRUE: building a version twice gives the same artifact digest
  Serialized,            \* TRUE: the release job (tag, draft) runs in one concurrency group per Project
  HandledGuard,          \* TRUE: `Publish` never stages a version that has a tag or a recorded rejection
  SweepRejectedDrafts,   \* TRUE: the release and deploy jobs delete a draft GitHub Release left on a rejected version
  \* An assumption, not a choice: the code cannot make it true (two platforms, no shared lock).
  GuardedStageAtomic     \* TRUE: no rejection is recorded between `Publish` reading the guard and `npm stage publish`

Versions == 1..NumVersions
Contents == {"c1", "c2"}                                 \* artifact digests a build can produce
BuildOutputs == IF ReproducibleBuild THEN {"c1"} ELSE Contents
NoContent == "none"

VARIABLES
  merged,     \* versions 1..merged are on the default branch (release pull requests merged)
  pc,         \* each run's next step
  ver,        \* the version each run is working on
  art,        \* the artifact digest each run built (artifact.json)
  seen,       \* what a run's GitHub Release probe read: a release exists for the tag
  plan,       \* what a run's deploy job planned for its version from the state it read on entering
  snap,       \* the newest status of the version's Deployment as a run's deploy job read it
  aim,        \* the lane's intended release as a run's drift correction read it (0: none)
  lane,       \* the run holding the target x lane concurrency group, or None
  rel,        \* the run holding the Project's release concurrency group, or None
  reg,        \* npm registry: "none" | "staged" | "published" per version
  regC,       \* digest of the tarball the registry holds per version
  offered,    \* every digest ever staged for a version (history, for the invariant)
  tag,        \* the git tag of a version exists
  ghN,        \* how many GitHub Releases exist on a version's tag
  gh,         \* state of that release: "none" | "draft" | "published"
  dep,        \* newest status of the version's `prod` Deployment: "none" (no Deployment) | "new" (one without a
              \* status) | "pending" | "in_progress" | "success" | "inactive" | "rejected"
  latest,     \* the `latest` dist-tag (0: not set)
  webRej,     \* versions a person rejected on npmjs.com (`npm stage reject`)
  rejRec,     \* versions whose Deployment history records a rejection (`release-kit: rejected`)
  crashes     \* how many times a run was cut off so far

localVars == <<seen, plan, snap, aim>>
runVars == <<pc, ver, art, seen, plan, snap, aim, lane, rel>>
worldVars == <<reg, regC, offered, tag, ghN, gh, dep, latest, webRej, rejRec>>
vars == <<merged, runVars, worldVars, crashes>>

Max(S) == CHOOSE x \in S : \A y \in S : x >= y

\* A lane's intended release: its newest successful Deployment (0: none yet).
Succeeded == {w \in Versions : dep[w] = "success"}
Intended == IF Succeeded = {} THEN 0 ELSE Max(Succeeded)

\* A version the registry lacks was handled before: tagged, or with a rejection recorded.
Handled(v) == tag[v] \/ v \in rejRec

\* The table of a Deployment's status transitions, row by row as `TRANSITIONS` of
\* `observe/model/deployments.ts` has it, for the points the model has: the states a status moves
\* a Deployment to from the point it is at. Only an open Deployment moves; a closed one
\* ("success", "inactive", "rejected") keeps its status, and where there is no Deployment
\* ("none") nothing is written. Of the code's table the model leaves out the `queued` and `error`
\* rows, which no step writes, and the `failure` state, which it has only as "rejected": the
\* plain failure of a dist-tag move belongs to promotions and rollbacks, which the model leaves
\* out.
MovesFrom(from) ==
  CASE from = "new" -> {"pending", "in_progress", "success", "inactive"}
    [] from = "pending" -> {"in_progress", "success", "inactive"}
    [] from = "in_progress" -> {"success", "inactive"}
    [] OTHER -> {}
Moves(from, to) == to \in MovesFrom(from)

\* Whether a Deployment is open: some status moves it (`isOpen`).
Open(point) == MovesFrom(point) # {}

\* Whether a rejection is recorded on a Deployment (`rejects`): on an open one, made where the
\* version has none (`recordRejection`); never on a released or superseded one.
Rejects(point) == point = "none" \/ Open(point)

Init ==
  /\ merged = 1
  /\ pc = [r \in Runs |-> "idle"]
  /\ ver = [r \in Runs |-> 1]
  /\ art = [r \in Runs |-> NoContent]
  /\ seen = [r \in Runs |-> FALSE]
  /\ plan = [r \in Runs |-> "none"]
  /\ snap = [r \in Runs |-> "none"]
  /\ aim = [r \in Runs |-> 0]
  /\ lane = None
  /\ rel = None
  /\ reg = [v \in Versions |-> "none"]
  /\ regC = [v \in Versions |-> NoContent]
  /\ offered = [v \in Versions |-> {}]
  /\ tag = [v \in Versions |-> FALSE]
  /\ ghN = [v \in Versions |-> 0]
  /\ gh = [v \in Versions |-> "none"]
  /\ dep = [v \in Versions |-> "none"]
  /\ latest = 0
  /\ webRej = {}
  /\ rejRec = {}
  /\ crashes = 0

Left(group, r) == IF group = r THEN None ELSE group

\* What a run forgets where no later step reads it: all it built and read for this version. Each job does so
\* with the last step that reads any of it, so runs that differ in nothing a later step sees are one state.
Forget(r) ==
  /\ seen' = [seen EXCEPT ![r] = FALSE]
  /\ plan' = [plan EXCEPT ![r] = "none"]
  /\ snap' = [snap EXCEPT ![r] = "none"]
  /\ aim' = [aim EXCEPT ![r] = 0]
  /\ art' = [art EXCEPT ![r] = NoContent]

\* The draft GitHub Release left on a rejected version is deleted (`deleteDrafts`): drafts only.
SweptN(v) == IF SweepRejectedDrafts /\ gh[v] = "draft" THEN 0 ELSE ghN[v]
SweptGh(v) == IF SweepRejectedDrafts /\ gh[v] = "draft" THEN "none" ELSE gh[v]

\* What a deploy job's sweep leaves of a version whose rejection is recorded (`sweepRejected`): a
\* publish npm still holds staged (a run staged it after the rejection was recorded) is rejected,
\* which frees the version, and the draft on its tag deleted.
Sweep(v) ==
  /\ reg' = [reg EXCEPT ![v] = IF @ = "staged" THEN "none" ELSE @]
  /\ regC' = [regC EXCEPT ![v] = IF reg[v] = "staged" THEN NoContent ELSE @]
  /\ ghN' = [ghN EXCEPT ![v] = SweptN(v)]
  /\ gh' = [gh EXCEPT ![v] = SweptGh(v)]

\* A status write of a deploy job (`advance`): judged by the table against the Deployment as the
\* job holds it, which is what the write before left, and added on top of whatever the Deployment
\* holds by now.
Advance(r, v, to) == dep' = IF Moves(snap[r], to) THEN [dep EXCEPT ![v] = to] ELSE dep

\* `npm stage publish`, create-if-absent on npm: a version staged meanwhile is compared instead.
Staging(r, v, then) ==
  IF reg[v] = "none"
    THEN /\ reg' = [reg EXCEPT ![v] = "staged"]
         /\ regC' = [regC EXCEPT ![v] = art[r]]
         /\ offered' = [offered EXCEPT ![v] = @ \union {art[r]}]
         /\ pc' = [pc EXCEPT ![r] = then]
    ELSE /\ pc' = [pc EXCEPT ![r] = IF regC[v] = art[r] THEN then ELSE "failed"]
         /\ UNCHANGED <<reg, regC, offered>>

\* ---- A run (the reusable workflow's jobs for one target and lane) ----

\* A push to the default branch or a manual run starts the workflow; its plan walks the versions.
Start(r) ==
  /\ pc[r] = "idle"
  /\ pc' = [pc EXCEPT ![r] = "build"]
  /\ UNCHANGED <<merged, ver, art, localVars, lane, rel, worldVars, crashes>>

\* `build`: the artifact and its artifact.json, built once per run with no lane in scope.
Build(r) ==
  /\ pc[r] = "build"
  /\ \E c \in BuildOutputs : art' = [art EXCEPT ![r] = c]
  /\ pc' = [pc EXCEPT ![r] = "pubcheck"]
  /\ UNCHANGED <<merged, ver, localVars, lane, rel, worldVars, crashes>>

\* The publish job enters the target x lane group; `Publish` reads the registry, then the guard
\* (`publishNpm`: `npm.version`, `handled`). A version already there is done when its digest
\* matches and a final failure when it differs; a handled one is never staged again. Otherwise the
\* job goes on to stage, in the same action only under the assumption `GuardedStageAtomic`.
PubCheck(r) ==
  LET v == ver[r] IN
  /\ pc[r] = "pubcheck"
  /\ lane = None
  /\ IF reg[v] # "none"
       THEN /\ pc' = [pc EXCEPT ![r] = IF regC[v] = art[r] THEN "relread" ELSE "failed"]
            /\ UNCHANGED <<lane, reg, regC, offered>>
       ELSE IF HandledGuard /\ Handled(v)
         THEN /\ pc' = [pc EXCEPT ![r] = "relread"]
              /\ UNCHANGED <<lane, reg, regC, offered>>
         ELSE IF GuardedStageAtomic
           THEN /\ Staging(r, v, "relread")
                /\ UNCHANGED lane
           ELSE /\ pc' = [pc EXCEPT ![r] = "pubstage"]
                /\ lane' = r
                /\ UNCHANGED <<reg, regC, offered>>
  /\ art' = IF pc'[r] = "pubstage" THEN art ELSE [art EXCEPT ![r] = NoContent]
  /\ UNCHANGED <<merged, ver, localVars, rel, tag, ghN, gh, dep, latest, webRej, rejRec, crashes>>

\* `npm stage publish` on what the guard read; the publish job ends and leaves the lane group.
PubStage(r) ==
  /\ pc[r] = "pubstage"
  /\ Staging(r, ver[r], "relread")
  /\ art' = [art EXCEPT ![r] = NoContent]
  /\ lane' = Left(lane, r)
  /\ UNCHANGED <<merged, ver, localVars, rel, tag, ghN, gh, dep, latest, webRej, rejRec, crashes>>

\* The release job enters the Project's release group and reads the release's `Publish` back
\* (`readBack`, `probeNpm`): a version on the registry is tagged and drafted, one npm freed on a
\* rejection loses its draft, and one never staged fails the job.
RelRead(r) ==
  LET v == ver[r] IN
  /\ pc[r] = "relread"
  /\ IF Serialized THEN rel = None ELSE TRUE
  /\ pc' = [pc EXCEPT ![r] = IF reg[v] # "none" THEN "tag" ELSE IF Handled(v) THEN "relsweep" ELSE "failed"]
  /\ rel' = IF Serialized /\ (reg[v] # "none" \/ Handled(v)) THEN r ELSE rel
  /\ UNCHANGED <<merged, ver, art, localVars, lane, worldVars, crashes>>

\* `Tag` step (create-if-absent; same commit, so it matches), then the `GitHubRelease` step's probe:
\* list the releases on the tag, drafts included.
TagAndProbe(r) ==
  LET v == ver[r] IN
  /\ pc[r] = "tag"
  /\ tag' = [tag EXCEPT ![v] = TRUE]
  /\ seen' = [seen EXCEPT ![r] = ghN[v] > 0]
  /\ pc' = [pc EXCEPT ![r] = "relcreate"]
  /\ UNCHANGED <<merged, ver, art, plan, snap, aim, lane, rel, reg, regC, offered, ghN, gh, dep, latest,
                 webRej, rejRec, crashes>>

\* `GitHubRelease` step, action: create the draft. GitHub does not refuse a second draft on the
\* same tag, so this write is not create-if-absent: it acts on what the probe read. The release
\* job ends and leaves the release group.
RelCreate(r) ==
  LET v == ver[r] IN
  /\ pc[r] = "relcreate"
  /\ IF seen[r]
       THEN UNCHANGED <<ghN, gh>>
       ELSE /\ ghN' = [ghN EXCEPT ![v] = @ + 1]
            /\ gh' = [gh EXCEPT ![v] = "draft"]
  /\ seen' = [seen EXCEPT ![r] = FALSE]
  /\ pc' = [pc EXCEPT ![r] = "depplan"]
  /\ rel' = Left(rel, r)
  /\ UNCHANGED <<merged, ver, art, plan, snap, aim, lane, reg, regC, offered, tag, dep, latest, webRej, rejRec,
                 crashes>>

\* The release job's sweep of a version npm freed (`tagOrSweep`, `deleteDrafts`); the job ends.
RelSweep(r) ==
  LET v == ver[r] IN
  /\ pc[r] = "relsweep"
  /\ ghN' = [ghN EXCEPT ![v] = SweptN(v)]
  /\ gh' = [gh EXCEPT ![v] = SweptGh(v)]
  /\ pc' = [pc EXCEPT ![r] = "depplan"]
  /\ rel' = Left(rel, r)
  /\ UNCHANGED <<merged, ver, art, localVars, lane, reg, regC, offered, tag, dep, latest, webRej, rejRec,
                 crashes>>

\* The deploy job enters the target x lane group and plans afresh (`decideVersion`): a version
\* with a recorded rejection is swept, whatever the registry holds of it; a staged one awaits its
\* approval; a published one is finished or, where a newer version already succeeded, superseded.
DepPlan(r) ==
  LET v == ver[r] IN
  /\ pc[r] = "depplan"
  /\ lane = None
  /\ lane' = r
  /\ CASE v \in rejRec ->
            /\ plan' = [plan EXCEPT ![r] = "none"]
            /\ pc' = [pc EXCEPT ![r] = "depsweep"]
       [] v \notin rejRec /\ reg[v] = "staged" ->
            /\ plan' = [plan EXCEPT ![r] = "await"]
            /\ pc' = [pc EXCEPT ![r] = "depensure"]
       [] v \notin rejRec /\ reg[v] = "published" ->
            IF \E w \in Versions : w > v /\ dep[w] = "success"
              THEN /\ plan' = [plan EXCEPT ![r] = "supersede"]
                   /\ pc' = [pc EXCEPT ![r] = "deppublish"]
              ELSE /\ plan' = [plan EXCEPT ![r] = "approve"]
                   /\ pc' = [pc EXCEPT ![r] = "depensure"]
       [] OTHER ->
            /\ plan' = [plan EXCEPT ![r] = "none"]
            /\ pc' = [pc EXCEPT ![r] = "next"]
  /\ UNCHANGED <<merged, ver, art, seen, snap, aim, rel, worldVars, crashes>>

\* The Deployment of a version awaiting or finishing its approval, and its newest status as the
\* job goes on to use it: the status writes below start from this read (`advance`). Awaiting, it
\* is the version's newest, made where there is none (`versionDeployment`). Finishing
\* (`finishApproval`), the job is done where it succeeded and writes nothing where it records a
\* rejection; else it goes on with the open one, and makes a new one where the version has none
\* or a closed one, from the one read of the lane it decided on (`openOrNewAmong`, one action
\* here; the model keeps the version's newest), so a release it
\* publishes gets a Deployment that succeeds. A superseded version gets none made (`supersede`).
DepEnsure(r) ==
  LET v == ver[r]
      renewed == dep[v] = "none" \/ (plan[r] = "approve" /\ dep[v] = "inactive")
      found == IF renewed THEN "new" ELSE dep[v]
      closed == plan[r] # "await" /\ found \in {"success", "rejected"} IN
  /\ pc[r] = "depensure"
  /\ dep' = [dep EXCEPT ![v] = found]
  /\ IF closed
       THEN Forget(r)
       ELSE /\ snap' = [snap EXCEPT ![r] = found]
            /\ UNCHANGED <<art, seen, plan, aim>>
  /\ pc' = [pc EXCEPT ![r] =
       CASE plan[r] = "await" -> "depreread"
         [] plan[r] # "await" /\ found = "success" -> "driftread"
         [] plan[r] # "await" /\ found = "rejected" -> "next"
         [] OTHER -> "depinprogress"]
  /\ UNCHANGED <<merged, ver, lane, rel, reg, regC, offered, tag, ghN, gh, latest,
                 webRej, rejRec, crashes>>

\* `awaitApproval` reads the Deployments again: a rejection recorded while the run was in flight
\* sweeps what the run left (`sweepRejected`) instead of awaiting an approval.
DepReread(r) ==
  LET v == ver[r] IN
  /\ pc[r] = "depreread"
  /\ IF v \in rejRec
       THEN /\ Sweep(v)
            /\ Forget(r)
            /\ pc' = [pc EXCEPT ![r] = "next"]
       ELSE /\ pc' = [pc EXCEPT ![r] = "deppending"]
            /\ UNCHANGED <<art, localVars, reg, regC, ghN, gh>>
  /\ UNCHANGED <<merged, ver, lane, rel, offered, tag, dep, latest, webRej, rejRec, crashes>>

\* The `pending` status, a Deployment's first status alone, by what the job read of it: a
\* rejection recorded since the second read stays in the history under it.
DepPending(r) ==
  /\ pc[r] = "deppending"
  /\ Advance(r, ver[r], "pending")
  /\ Forget(r)
  /\ pc' = [pc EXCEPT ![r] = "next"]
  /\ UNCHANGED <<merged, ver, lane, rel, reg, regC, offered, tag, ghN, gh, latest,
                 webRej, rejRec, crashes>>

\* `finishApproval`, first write: `in_progress`, unless a cut-off run left it there or the
\* Deployment is closed.
DepInProgress(r) ==
  /\ pc[r] = "depinprogress"
  /\ Advance(r, ver[r], "in_progress")
  /\ snap' = [snap EXCEPT ![r] = IF Moves(@, "in_progress") THEN "in_progress" ELSE @]
  /\ pc' = [pc EXCEPT ![r] = "deppublish"]
  /\ UNCHANGED <<merged, ver, art, seen, plan, aim, lane, rel, reg, regC, offered, tag, ghN, gh, latest,
                 webRej, rejRec, crashes>>

\* `finishApproval`, second write, and `supersede`, first write: the draft GitHub Release on the
\* tag is published (`publishDrafts`).
DepPublish(r) ==
  LET v == ver[r] IN
  /\ pc[r] = "deppublish"
  /\ gh' = [gh EXCEPT ![v] = IF @ = "draft" THEN "published" ELSE @]
  /\ pc' = [pc EXCEPT ![r] = IF plan[r] = "supersede" THEN "depsupread" ELSE "depsuccess"]
  /\ UNCHANGED <<merged, ver, art, localVars, lane, rel, reg, regC, offered, tag, ghN, dep, latest, webRej,
                 rejRec, crashes>>

\* `finishApproval`, third write: `success`, judged against the Deployment as the first write
\* left it.
DepSuccess(r) ==
  /\ pc[r] = "depsuccess"
  /\ Advance(r, ver[r], "success")
  /\ Forget(r)
  /\ pc' = [pc EXCEPT ![r] = "driftread"]
  /\ UNCHANGED <<merged, ver, lane, rel, reg, regC, offered, tag, ghN, gh, latest,
                 webRej, rejRec, crashes>>

\* `supersede`, read: the version's Deployment in the lane as it is now, "none" where the version
\* has none (a run was cut off before it made one); `supersede` makes none.
DepSupRead(r) ==
  /\ pc[r] = "depsupread"
  /\ snap' = [snap EXCEPT ![r] = dep[ver[r]]]
  /\ pc' = [pc EXCEPT ![r] = "depinactive"]
  /\ UNCHANGED <<merged, ver, art, seen, plan, aim, lane, rel, worldVars, crashes>>

\* `supersede`, second write: a late approval of a version older than the lane's intended release
\* is `inactive`, where the version has an open Deployment.
DepInactive(r) ==
  /\ pc[r] = "depinactive"
  /\ Advance(r, ver[r], "inactive")
  /\ Forget(r)
  /\ pc' = [pc EXCEPT ![r] = "driftread"]
  /\ UNCHANGED <<merged, ver, lane, rel, reg, regC, offered, tag, ghN, gh, latest,
                 webRej, rejRec, crashes>>

\* The deploy job's sweep of a version with a recorded rejection (`sweepRejected`).
DepSweep(r) ==
  /\ pc[r] = "depsweep"
  /\ Sweep(ver[r])
  /\ pc' = [pc EXCEPT ![r] = "next"]
  /\ UNCHANGED <<merged, ver, art, localVars, lane, rel, offered, tag, dep, latest, webRej, rejRec, crashes>>

\* Drift correction, read: the lane's intended release and whether the registry published it.
DriftRead(r) ==
  /\ pc[r] = "driftread"
  /\ aim' = [aim EXCEPT ![r] = IF Intended # 0 /\ reg[Intended] = "published" THEN Intended ELSE 0]
  /\ pc' = [pc EXCEPT ![r] = "driftwrite"]
  /\ UNCHANGED <<merged, ver, art, seen, plan, snap, lane, rel, worldVars, crashes>>

\* Drift correction, write: move `latest` to what was read, without approval. A person's approval
\* since the read moved the dist-tag too, and is overwritten.
DriftWrite(r) ==
  /\ pc[r] = "driftwrite"
  /\ latest' = IF aim[r] # 0 THEN aim[r] ELSE latest
  /\ Forget(r)
  /\ pc' = [pc EXCEPT ![r] = "next"]
  /\ UNCHANGED <<merged, ver, lane, rel, reg, regC, offered, tag, ghN, gh, dep, webRej, rejRec, crashes>>

\* The deploy job ends and leaves the lane group; the plan moves on to the next version.
NextVersion(r) ==
  /\ pc[r] = "next"
  /\ IF ver[r] < merged
       THEN /\ pc' = [pc EXCEPT ![r] = "build"]
            /\ ver' = [ver EXCEPT ![r] = @ + 1]
       ELSE /\ pc' = [pc EXCEPT ![r] = "idle"]
            /\ ver' = [ver EXCEPT ![r] = 1]
  /\ lane' = Left(lane, r)
  /\ Forget(r)
  /\ UNCHANGED <<merged, rel, worldVars, crashes>>

\* A final failure (a version on the registry with other contents, or one never staged) fails the run.
Fail(r) ==
  /\ pc[r] = "failed"
  /\ pc' = [pc EXCEPT ![r] = "idle"]
  /\ lane' = Left(lane, r)
  /\ rel' = Left(rel, r)
  /\ Forget(r)
  /\ ver' = [ver EXCEPT ![r] = 1]
  /\ UNCHANGED <<merged, worldVars, crashes>>

\* The run is cut off before its next step (cancelled, runner lost, transient failure out of retries).
Crash(r) ==
  /\ pc[r] # "idle"
  /\ crashes < MaxCrashes
  /\ crashes' = crashes + 1
  /\ pc' = [pc EXCEPT ![r] = "idle"]
  /\ lane' = Left(lane, r)
  /\ rel' = Left(rel, r)
  /\ Forget(r)
  /\ ver' = [ver EXCEPT ![r] = 1]
  /\ UNCHANGED <<merged, worldVars>>

RunStep(r) ==
  \/ Start(r) \/ Build(r) \/ PubCheck(r) \/ PubStage(r) \/ RelRead(r) \/ TagAndProbe(r) \/ RelCreate(r)
  \/ RelSweep(r) \/ DepPlan(r) \/ DepEnsure(r) \/ DepReread(r) \/ DepPending(r) \/ DepInProgress(r)
  \/ DepPublish(r) \/ DepSuccess(r) \/ DepSupRead(r) \/ DepInactive(r) \/ DepSweep(r) \/ DriftRead(r)
  \/ DriftWrite(r) \/ NextVersion(r) \/ Fail(r)

\* ---- People ----

\* A release pull request merges: the next version is on the default branch.
Merge ==
  /\ merged < NumVersions
  /\ merged' = merged + 1
  /\ UNCHANGED <<runVars, worldVars, crashes>>

\* `release-kit approve` / npmjs.com: `npm stage approve` publishes the staged version, which takes
\* the `latest` dist-tag with it.
Approve(v) ==
  /\ reg[v] = "staged"
  /\ reg' = [reg EXCEPT ![v] = "published"]
  /\ latest' = v
  /\ UNCHANGED <<merged, runVars, regC, offered, tag, ghN, gh, dep, webRej, rejRec, crashes>>

\* npmjs.com (or the first half of `release-kit reject`): `npm stage reject` frees the version.
RejectOnNpm(v) ==
  /\ reg[v] = "staged"
  /\ reg' = [reg EXCEPT ![v] = "none"]
  /\ regC' = [regC EXCEPT ![v] = NoContent]
  /\ webRej' = webRej \union {v}
  /\ UNCHANGED <<merged, runVars, offered, tag, ghN, gh, dep, latest, rejRec, crashes>>

\* The second half of `release-kit reject`, in no concurrency group (a manual run's `reject` input
\* does the same from its deploy job, inside the lane group, which only excludes more): record the
\* rejection on the Deployment and delete the draft release. Refused for a version on the registry
\* and for one whose Deployment takes no rejection (`Rejects`: it was released or superseded).
RecordReject(v) ==
  /\ v \in webRej
  /\ v \notin rejRec
  /\ reg[v] = "none"
  /\ Rejects(dep[v])
  /\ rejRec' = rejRec \union {v}
  /\ dep' = [dep EXCEPT ![v] = "rejected"]
  /\ ghN' = [ghN EXCEPT ![v] = IF gh[v] = "draft" THEN 0 ELSE @]
  /\ gh' = [gh EXCEPT ![v] = IF @ = "draft" THEN "none" ELSE @]
  /\ UNCHANGED <<merged, runVars, reg, regC, offered, tag, latest, webRej, crashes>>

Next ==
  \/ \E r \in Runs : RunStep(r) \/ Crash(r)
  \/ Merge
  \/ \E v \in Versions : Approve(v) \/ RejectOnNpm(v) \/ RecordReject(v)

\* Runs keep being started and keep stepping; a person merges, decides every staged version and
\* records every rejection made on npmjs.com, however often runs stage the version again meanwhile
\* (strong fairness: a rejection can be recorded only while the registry lacks the version).
\* Crashes are bounded, so they eventually stop.
Fairness ==
  /\ \A r \in Runs : WF_vars(RunStep(r))
  /\ WF_vars(Merge)
  /\ \A v \in Versions : WF_vars(Approve(v) \/ RejectOnNpm(v)) /\ SF_vars(RecordReject(v))

Spec == Init /\ [][Next]_vars /\ Fairness

\* ---- Properties ----

TypeOK ==
  /\ merged \in Versions
  /\ pc \in [Runs -> {"idle", "build", "pubcheck", "pubstage", "relread", "tag", "relcreate", "relsweep",
                      "depplan", "depensure", "depreread", "deppending", "depinprogress", "deppublish",
                      "depsuccess", "depsupread", "depinactive", "depsweep", "driftread", "driftwrite", "next",
                      "failed"}]
  /\ ver \in [Runs -> Versions]
  /\ art \in [Runs -> Contents \union {NoContent}]
  /\ seen \in [Runs -> BOOLEAN]
  /\ plan \in [Runs -> {"none", "await", "approve", "supersede"}]
  /\ snap \in [Runs -> {"none", "new", "pending", "in_progress", "success", "inactive", "rejected"}]
  /\ aim \in [Runs -> 0..NumVersions]
  /\ lane \in Runs \union {None}
  /\ rel \in Runs \union {None}
  /\ reg \in [Versions -> {"none", "staged", "published"}]
  /\ regC \in [Versions -> Contents \union {NoContent}]
  /\ offered \in [Versions -> SUBSET Contents]
  /\ tag \in [Versions -> BOOLEAN]
  /\ ghN \in [Versions -> 0..Cardinality(Runs)]
  /\ gh \in [Versions -> {"none", "draft", "published"}]
  /\ dep \in [Versions -> {"none", "new", "pending", "in_progress", "success", "inactive", "rejected"}]
  /\ latest \in 0..NumVersions
  /\ webRej \subseteq Versions
  /\ rejRec \subseteq Versions
  /\ crashes \in 0..MaxCrashes

\* No version is ever offered (staged, then published) with two different contents.
OneContentPerVersion == \A v \in Versions : Cardinality(offered[v]) <= 1

\* A rejected release is never deployed: no successful Deployment, never the lane's pointer.
RejectedNeverDeployed ==
  \A v \in rejRec : dep[v] # "success" /\ latest # v /\ reg[v] # "published"

\* Exactly one GitHub Release per tag.
OneReleasePerTag == \A v \in Versions : ghN[v] <= 1

\* A published GitHub Release is only ever on a version published on the registry.
ReleasedOnlyWhenPublished == \A v \in Versions : gh[v] = "published" => reg[v] = "published"

\* Not a promise of the design, checked by one configuration to show its limit: the newest status
\* of a rejected version's Deployment is the rejection.
RejectionIsNewestStatus == \A v \in rejRec : dep[v] = "rejected"

\* Converged: every version is either fully released or closed out as rejected (its rejection in
\* the Deployment's history, whatever its newest status), and the lane points at its intended
\* release. A version superseded before any run made its Deployment is released without one.
Superseded(v) == \E w \in Versions : w > v /\ dep[w] = "success"
FullyReleased(v) ==
  /\ reg[v] = "published" /\ tag[v] /\ ghN[v] = 1 /\ gh[v] = "published"
  /\ dep[v] \in {"success", "inactive"} \/ (dep[v] = "none" /\ Superseded(v))
ClosedRejected(v) == v \in rejRec /\ reg[v] = "none" /\ ghN[v] = 0
Converged ==
  /\ merged = NumVersions
  /\ \A v \in Versions : FullyReleased(v) \/ ClosedRejected(v)
  /\ latest = Intended

ReleasesConverge == <>[]Converged
====
