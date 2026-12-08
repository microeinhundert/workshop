---- MODULE ReleaseSteps ----
\* release-kit's step protocol for one npm target with one approval lane (`prod`, approved by a
\* person with 2FA on `npm stage publish`), released by runs that re-probe durable state before
\* every write. Runs of the workflow interleave with each other, with the person approving or
\* rejecting, and may be cut off before any step. See README.md for what is modelled and what is not.
EXTENDS Naturals, FiniteSets

CONSTANTS
  Runs,                  \* workflow runs that may be in flight at once
  NumVersions,           \* versions merged to the default branch over time: 1..NumVersions
  MaxCrashes,            \* bound on how many times runs are cut off
  None,                  \* model value: no run holds the lane's concurrency group
  \* Design choices; README.md says which value each configuration uses and why.
  ReproducibleBuild,     \* TRUE: building a version twice gives the same artifact digest
  Serialized,            \* TRUE: the publish, release and deploy steps run in one concurrency group per target x lane
  HandledGuard,          \* TRUE: `Publish` never stages a version that has a tag or a recorded rejection
  SweepRejectedDrafts    \* TRUE: `Deploy` deletes a draft GitHub Release left on a rejected version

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
  holder,     \* the run holding the target x lane concurrency group, or None
  reg,        \* npm registry: "none" | "staged" | "published" per version
  regC,       \* digest of the tarball the registry holds per version
  offered,    \* every digest ever staged for a version (history, for the invariant)
  tag,        \* the git tag of a version exists
  ghN,        \* how many GitHub Releases exist on a version's tag
  gh,         \* state of that release: "none" | "draft" | "published"
  dep,        \* latest Deployment status of `prod` per version: "none" | "pending" | "success" | "inactive" | "rejected"
  latest,     \* the `latest` dist-tag (0: not set)
  webRej,     \* versions a person rejected on npmjs.com (`npm stage reject`)
  rejRec,     \* versions whose rejection is recorded on GitHub (`release-kit: rejected`)
  crashes     \* how many times a run was cut off so far

vars == <<merged, pc, ver, art, seen, holder, reg, regC, offered, tag, ghN, gh, dep, latest,
          webRej, rejRec, crashes>>
runVars == <<pc, ver, art, seen, holder>>
worldVars == <<reg, regC, offered, tag, ghN, gh, dep, latest, webRej, rejRec>>

Max(S) == CHOOSE x \in S : \A y \in S : x >= y

\* A lane's intended release: its newest successful Deployment (0: none yet).
Succeeded == {w \in Versions : dep[w] = "success"}
Intended == IF Succeeded = {} THEN 0 ELSE Max(Succeeded)

Init ==
  /\ merged = 1
  /\ pc = [r \in Runs |-> "idle"]
  /\ ver = [r \in Runs |-> 1]
  /\ art = [r \in Runs |-> NoContent]
  /\ seen = [r \in Runs |-> FALSE]
  /\ holder = None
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

Release(r) == IF holder = r THEN None ELSE holder

\* ---- A run (the reusable workflow's stages for one target and lane) ----

\* A push to the default branch or a manual run starts the workflow; its plan walks the versions.
Start(r) ==
  /\ pc[r] = "idle"
  /\ pc' = [pc EXCEPT ![r] = "build"]
  /\ ver' = [ver EXCEPT ![r] = 1]
  /\ UNCHANGED <<merged, art, seen, holder, worldVars, crashes>>

\* `build`: the artifact and its artifact.json, built once per run with no lane in scope.
Build(r) ==
  /\ pc[r] = "build"
  /\ \E c \in BuildOutputs : art' = [art EXCEPT ![r] = c]
  /\ pc' = [pc EXCEPT ![r] = "acquire"]
  /\ UNCHANGED <<merged, ver, seen, holder, worldVars, crashes>>

\* The job enters the target x lane concurrency group (waits while another run's job holds it).
Acquire(r) ==
  /\ pc[r] = "acquire"
  /\ IF Serialized THEN holder = None ELSE TRUE
  /\ holder' = IF Serialized THEN r ELSE holder
  /\ pc' = [pc EXCEPT ![r] = "publish"]
  /\ UNCHANGED <<merged, ver, art, seen, worldVars, crashes>>

\* `Publish` step, npm kind: probe the registry, then `npm stage publish` (create-if-absent on npm).
\* A version already there counts as done when its digest matches and fails the job when it differs.
Publish(r) ==
  LET v == ver[r] IN
  /\ pc[r] = "publish"
  /\ IF reg[v] # "none"
       THEN /\ pc' = [pc EXCEPT ![r] = IF regC[v] = art[r] THEN "tag" ELSE "failed"]
            /\ UNCHANGED worldVars
       ELSE IF HandledGuard /\ (tag[v] \/ v \in rejRec)
         THEN \* rejected: npm freed the version; never stage it again
              /\ pc' = [pc EXCEPT ![r] = "deploy"]
              /\ UNCHANGED worldVars
         ELSE /\ reg' = [reg EXCEPT ![v] = "staged"]
              /\ regC' = [regC EXCEPT ![v] = art[r]]
              /\ offered' = [offered EXCEPT ![v] = @ \union {art[r]}]
              /\ pc' = [pc EXCEPT ![r] = "tag"]
              /\ UNCHANGED <<tag, ghN, gh, dep, latest, webRej, rejRec>>
  /\ UNCHANGED <<merged, ver, art, seen, holder, crashes>>

\* `Tag` step: create the tag on the released commit (create-if-absent; same commit, so it matches).
Tag(r) ==
  /\ pc[r] = "tag"
  /\ tag' = [tag EXCEPT ![ver[r]] = TRUE]
  /\ pc' = [pc EXCEPT ![r] = "relprobe"]
  /\ UNCHANGED <<merged, ver, art, seen, holder, reg, regC, offered, ghN, gh, dep, latest,
                 webRej, rejRec, crashes>>

\* `GitHubRelease` step, probe: list the releases on the tag (drafts included).
RelProbe(r) ==
  /\ pc[r] = "relprobe"
  /\ seen' = [seen EXCEPT ![r] = ghN[ver[r]] > 0]
  /\ pc' = [pc EXCEPT ![r] = "relcreate"]
  /\ UNCHANGED <<merged, ver, art, holder, worldVars, crashes>>

\* `GitHubRelease` step, action: create the draft. GitHub does not refuse a second draft on the
\* same tag, so this write is not create-if-absent: it acts on what the probe read.
RelCreate(r) ==
  LET v == ver[r] IN
  /\ pc[r] = "relcreate"
  /\ IF seen[r]
       THEN UNCHANGED <<ghN, gh>>
       ELSE /\ ghN' = [ghN EXCEPT ![v] = @ + 1]
            /\ gh' = [gh EXCEPT ![v] = "draft"]
  /\ pc' = [pc EXCEPT ![r] = "deploy"]
  /\ UNCHANGED <<merged, ver, art, seen, holder, reg, regC, offered, tag, dep, latest, webRej,
                 rejRec, crashes>>

\* `Deploy` step for `prod`: staged -> record the Deployment as pending (awaiting approval; the run
\* ends, it never polls); published -> publish the draft release and record success, or inactive
\* when a newer version already succeeded (a late approval is superseded); gone -> rejected.
Deploy(r) ==
  LET v == ver[r] IN
  /\ pc[r] = "deploy"
  /\ CASE reg[v] = "staged" ->
            /\ dep' = [dep EXCEPT ![v] = IF @ = "none" THEN "pending" ELSE @]
            /\ pc' = [pc EXCEPT ![r] = "next"]
            /\ UNCHANGED <<ghN, gh>>
       [] reg[v] = "published" ->
            /\ gh' = [gh EXCEPT ![v] = IF @ = "draft" THEN "published" ELSE @]
            /\ dep' = [dep EXCEPT ![v] =
                 IF @ \in {"success", "inactive"} THEN @
                 ELSE IF \E w \in Versions : w > v /\ dep[w] = "success" THEN "inactive"
                 ELSE "success"]
            /\ pc' = [pc EXCEPT ![r] = "drift"]
            /\ UNCHANGED ghN
       [] OTHER ->
            /\ IF SweepRejectedDrafts /\ v \in rejRec
                 THEN /\ ghN' = [ghN EXCEPT ![v] = 0]
                      /\ gh' = [gh EXCEPT ![v] = "none"]
                 ELSE UNCHANGED <<ghN, gh>>
            /\ pc' = [pc EXCEPT ![r] = "next"]
            /\ UNCHANGED dep
  /\ UNCHANGED <<merged, ver, art, seen, holder, reg, regC, offered, tag, latest, webRej, rejRec,
                 crashes>>

\* Drift correction: move `latest` back to the lane's intended release, without approval.
Drift(r) ==
  /\ pc[r] = "drift"
  /\ latest' = IF Intended # 0 /\ reg[Intended] = "published" THEN Intended ELSE latest
  /\ pc' = [pc EXCEPT ![r] = "next"]
  /\ UNCHANGED <<merged, ver, art, seen, holder, reg, regC, offered, tag, ghN, gh, dep, webRej,
                 rejRec, crashes>>

\* The job ends and leaves the concurrency group; the plan moves on to the next version.
NextVersion(r) ==
  /\ pc[r] = "next"
  /\ IF ver[r] < merged
       THEN /\ pc' = [pc EXCEPT ![r] = "build"]
            /\ ver' = [ver EXCEPT ![r] = @ + 1]
       ELSE /\ pc' = [pc EXCEPT ![r] = "idle"]
            /\ UNCHANGED ver
  /\ holder' = Release(r)
  /\ UNCHANGED <<merged, art, seen, worldVars, crashes>>

\* A final failure (a version on the registry with other contents) fails the run.
Fail(r) ==
  /\ pc[r] = "failed"
  /\ pc' = [pc EXCEPT ![r] = "idle"]
  /\ holder' = Release(r)
  /\ UNCHANGED <<merged, ver, art, seen, worldVars, crashes>>

\* The run is cut off before its next step (cancelled, runner lost, transient failure out of retries).
Crash(r) ==
  /\ pc[r] # "idle"
  /\ crashes < MaxCrashes
  /\ crashes' = crashes + 1
  /\ pc' = [pc EXCEPT ![r] = "idle"]
  /\ holder' = Release(r)
  /\ UNCHANGED <<merged, ver, art, seen, worldVars>>

RunStep(r) ==
  \/ Start(r) \/ Build(r) \/ Acquire(r) \/ Publish(r) \/ Tag(r) \/ RelProbe(r) \/ RelCreate(r)
  \/ Deploy(r) \/ Drift(r) \/ NextVersion(r) \/ Fail(r)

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

\* The manual run's `reject` input (or the second half of `release-kit reject`): record the
\* rejection on the Deployment and delete the draft release. Refused for a version on the registry.
RecordReject(v) ==
  /\ v \in webRej
  /\ v \notin rejRec
  /\ reg[v] = "none"
  /\ rejRec' = rejRec \union {v}
  /\ dep' = [dep EXCEPT ![v] = "rejected"]
  /\ ghN' = [ghN EXCEPT ![v] = 0]
  /\ gh' = [gh EXCEPT ![v] = "none"]
  /\ UNCHANGED <<merged, runVars, reg, regC, offered, tag, latest, webRej, crashes>>

Next ==
  \/ \E r \in Runs : RunStep(r) \/ Crash(r)
  \/ Merge
  \/ \E v \in Versions : Approve(v) \/ RejectOnNpm(v) \/ RecordReject(v)

\* Runs keep being started and keep stepping; a person merges, decides every staged version and
\* records every rejection made on npmjs.com. Crashes are bounded, so they eventually stop.
Fairness ==
  /\ \A r \in Runs : WF_vars(RunStep(r))
  /\ WF_vars(Merge)
  /\ \A v \in Versions : WF_vars(Approve(v) \/ RejectOnNpm(v)) /\ WF_vars(RecordReject(v))

Spec == Init /\ [][Next]_vars /\ Fairness

\* ---- Properties ----

TypeOK ==
  /\ merged \in Versions
  /\ pc \in [Runs -> {"idle", "build", "acquire", "publish", "tag", "relprobe", "relcreate",
                      "deploy", "drift", "next", "failed"}]
  /\ ver \in [Runs -> Versions]
  /\ art \in [Runs -> Contents \union {NoContent}]
  /\ seen \in [Runs -> BOOLEAN]
  /\ holder \in Runs \union {None}
  /\ reg \in [Versions -> {"none", "staged", "published"}]
  /\ regC \in [Versions -> Contents \union {NoContent}]
  /\ offered \in [Versions -> SUBSET Contents]
  /\ tag \in [Versions -> BOOLEAN]
  /\ ghN \in [Versions -> 0..Cardinality(Runs)]
  /\ gh \in [Versions -> {"none", "draft", "published"}]
  /\ dep \in [Versions -> {"none", "pending", "success", "inactive", "rejected"}]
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

\* Converged: every version is either fully released or closed out as rejected, and the lane
\* points at its intended release.
FullyReleased(v) ==
  reg[v] = "published" /\ tag[v] /\ ghN[v] = 1 /\ gh[v] = "published" /\ dep[v] \in {"success", "inactive"}
ClosedRejected(v) == v \in rejRec /\ reg[v] = "none" /\ ghN[v] = 0 /\ dep[v] = "rejected"
Converged ==
  /\ merged = NumVersions
  /\ \A v \in Versions : FullyReleased(v) \/ ClosedRejected(v)
  /\ latest = Intended

ReleasesConverge == <>[]Converged
====
