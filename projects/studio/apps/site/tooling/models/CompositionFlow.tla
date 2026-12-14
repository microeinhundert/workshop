---- MODULE CompositionFlow ----
\* Models: src/features/generations/lib/draft-claim.ts, src/features/generations/lib/generation-submission.ts,
\*         src/features/generations/lib/group-submission.ts, src/features/drafts/model/submission-claim.ts
\* npx everystate projects/studio/apps/site/tooling/models/CompositionFlow.tla
\* Checked against the Studio changes for #2044 on 2cdb0823a.
\* One new draft or one child of an immutable Ready version. One stable request
\* (single or first group claim), two attempts, one competing edit and arbitrary holds.
\* A claim commits the plan. Later changes cannot cancel an accepted request.
\* No provider availability assumption beyond eventual completion or error.
\* "images" omits the catalog check. "early" checks a hold only at preparation.
\* "stale" accepts a plan changed after preparation.
\* "parent" accepts the inherited plan. "replay" lets a duplicate send again.
\* An authorized operation and the client's reuse of its ID are assumptions.
\* The immutable parent is outside the write set. Only the child can be claimed.
EXTENDS Naturals
CONSTANT Guard
VARIABLES child, complete, fresh, held, version, prepared, claim, record, attempts, paid, observed
vars == <<child, complete, fresh, held, version, prepared, claim, record, attempts, paid, observed>>

\* Composition.create or requireBranch. A child's inherited caption is pending.
Init == /\ child \in BOOLEAN /\ complete = child /\ fresh = FALSE
        /\ held = FALSE /\ version = 1 /\ prepared = 0 /\ claim = "none"
        /\ record = "none" /\ attempts = 0 /\ paid = 0 /\ observed = FALSE

\* Composition.requireRevision: valid caption and layout, possibly missing choices.
Save == /\ claim = "none" /\ prepared = 0 /\ ~fresh
        /\ fresh' = TRUE /\ complete' \in {TRUE, complete}
        /\ UNCHANGED <<child, held, version, prepared, claim, record, attempts, paid, observed>>

\* One competing compose_update or attachment before the atomic claim.
Change == /\ claim = "none" /\ version = 1
          /\ version' = 2
          /\ fresh' \in {FALSE, fresh}
          /\ UNCHANGED <<child, complete, held, prepared, claim, record, attempts, paid, observed>>

\* compose_update changes only the hold. Release restores the exact earlier plan.
Hold == /\ ~held /\ claim = "none" /\ held' = TRUE
        /\ UNCHANGED <<child, complete, fresh, version, prepared, claim, record, attempts, paid, observed>>

Release == /\ held /\ claim = "none" /\ held' = FALSE
           /\ UNCHANGED <<child, complete, fresh, version, prepared, claim, record, attempts, paid, observed>>

\* prepareSubmission reads the draft, then loads references and credentials.
Prepare == /\ prepared = 0 /\ claim = "none" /\ (fresh \/ (child /\ Guard = "parent")) /\ ~held
           /\ (complete \/ Guard = "images")
           /\ prepared' = version
           /\ UNCHANGED <<child, complete, fresh, held, version, claim, record, attempts, paid, observed>>

\* claimDraft rechecks the prepared plan in Compositions.change.
Claim == /\ prepared # 0 /\ claim = "none"
         /\ claim' = (IF (Guard = "early" \/ ~held) /\ (Guard = "stale" \/ prepared = version)
                      THEN "accepted" ELSE "conflict")
         /\ UNCHANGED <<child, complete, fresh, held, version, prepared, record, attempts, paid, observed>>

\* Generations.claim wins once. A duplicate submitOnce finds the record.
Submit == /\ claim = "accepted" /\ attempts < 2
          /\ attempts' = attempts + 1
          /\ record' = (IF record = "none" \/ Guard = "replay" THEN "sending" ELSE record)
          /\ UNCHANGED <<child, complete, fresh, held, version, prepared, claim, paid, observed>>

\* Only the winner calls generator.submit. Loss of its response may leave Unknown.
Send == /\ record = "sending" /\ paid' = paid + 1
        /\ record' \in {"ready", "unknown", "failed"}
        /\ UNCHANGED <<child, complete, fresh, held, version, prepared, claim, attempts, observed>>

\* compose_poll or card recovery on the original ID, including after a lost reply.
Recover == /\ record \in {"ready", "unknown", "failed"} /\ ~observed /\ observed' = TRUE
           /\ UNCHANGED <<child, complete, fresh, held, version, prepared, claim, record, attempts, paid>>

Next == Save \/ Change \/ Hold \/ Release \/ Prepare \/ Claim \/ Submit \/ Send \/ Recover
Spec == Init /\ [][Next]_vars /\ WF_vars(Prepare) /\ WF_vars(Claim)
             /\ WF_vars(Submit) /\ WF_vars(Send) /\ WF_vars(Recover)

TypeOK == /\ child \in BOOLEAN /\ complete \in BOOLEAN /\ fresh \in BOOLEAN /\ held \in BOOLEAN
          /\ version \in 1..2 /\ prepared \in 0..2 /\ claim \in {"none", "accepted", "conflict"}
          /\ record \in {"none", "sending", "ready", "unknown", "failed"}
          /\ attempts \in 0..2 /\ paid \in 0..2 /\ observed \in BOOLEAN

CompletePlanBeforeSubmission == claim = "accepted" => complete
NoUnauthorizedGeneration == claim = "accepted" => ~held
NoStaleSubmission == claim = "accepted" => prepared = version
RevisionIsolation == child /\ claim = "accepted" => fresh
NoDoubleCharge == paid <= 1
Progress == (complete /\ fresh /\ ~held) ~> (observed \/ held \/ ~fresh \/ claim = "conflict")
====
