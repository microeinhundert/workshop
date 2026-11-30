---- MODULE SnapshotPaging ----
\* The snapshot search paging protocol of @studio/image-search (the files are under packages/image-search/src/shared/):
\*   lib/snapshot-search.ts   (searchSnapshots, scanProviders, pageOf)
\*   lib/snapshot-round.ts    (takeAnswers: isStalling, takeRound, shownAfter, finishRound)
\*   lib/snapshot-scan.ts     (firstScan, isAsked, isScanDone, takeInto, isTransientFailure, cursorPositionOf)
\*   lib/search-position.ts   (nextCursorField, resumedEntries)
\*   model/snapshot-cursor.ts (ResumedRound)
\*
\* Abstractions: providers' pages are fixed sequences of photograph ids (stable within the cache window);
\* every photograph is eligible; a photograph's identity is its origin key; "blocked" (ProviderBlocks) is
\* modelled as a transient failure of that request; a permanent failure (not configured) is sticky.
\*
\* The code is the model with all four flags TRUE (the Fixed*.cfg configurations). The flags stay so that the earlier
\* designs can be checked again and their counterexamples read:
\*   StallFresh   - a transient failure stalls a fresh round too, not only a resumed one
\*   PermFinishes - a permanent failure finishes a resumed round from the providers that answered
\*                  (otherwise any provider of a resumed round that does not answer stalls it, permanent included)
\*   PermEnds     - a permanently failed provider counts as ended in the cursor (cursorPositionOf)
\*   SkipByIds    - the cursor's resumed round names the origin keys it showed (`shown`), not a count
EXTENDS Naturals, Sequences, FiniteSets

CONSTANTS
  Layout,        \* "aligned": the shared photograph is on the same provider page index; "misaligned": not;
                 \* "three": three providers, "x" listed by all three on their first pages
  PageSize,      \* scan.pageSize
  Budget,        \* REQUEST_BUDGET (rounds per search)
  MaxTrans,      \* total transient failures (unavailable, rate limited, blocked) over the whole run
  MaxPerm,       \* how many providers may break permanently
  StallFresh, PermFinishes, PermEnds, SkipByIds

Order == IF Layout = "three" THEN <<"commons", "openverse", "flickr">>   \* track order = answer order = merge order
         ELSE <<"commons", "openverse">>
P == {Order[i] : i \in 1..Len(Order)}

\* Each provider's pages; "x" is listed by both providers.
Pages ==
  IF Layout = "three"
  THEN [p \in P |-> CASE p = "commons"   -> << <<"x", "c1">>, <<"c2">> >>
                       [] p = "openverse" -> << <<"o1", "x">> >>
                       [] p = "flickr"    -> << <<"f1", "x">>, <<"f2">> >>]
  ELSE IF Layout = "aligned"
  THEN [p \in P |-> IF p = "commons" THEN << <<"x", "c1">>, <<"c2">> >>
                                      ELSE << <<"o1", "x">> >>]
  ELSE [p \in P |-> IF p = "commons" THEN << <<"x", "c1">>, <<"c2">> >>
                                      ELSE << <<"o1">>, <<"x">> >>]

Ended(p) == Len(Pages[p]) + 1           \* position 'ended'
Ids == UNION {UNION {{pg[i] : i \in 1..Len(pg)} : pg \in {Pages[p][j] : j \in 1..Len(Pages[p])}} : p \in P}
IdsOf(p) == UNION {{Pages[p][j][i] : i \in 1..Len(Pages[p][j])} : j \in 1..Len(Pages[p])}
Shared == {id \in Ids : Cardinality({p \in P : id \in IdsOf(p)}) > 1}

VARIABLES
  cursor,     \* the cursor the client holds: positions, resumed round, skipped (or skipped keys), more
  phase,      \* "idle" (client between pages) | "scan" (a searchSnapshots call is running)
  sPos, sFail, sRound, sSkip, sSkipIds, sKept, sRounds, sStalled,   \* the Scan
  broken,     \* providers that fail permanently from now on
  transLeft,  \* transient failures still possible
  shownOn     \* per photograph, on how many pages it was shown (capped at 2)

vars == <<cursor, phase, sPos, sFail, sRound, sSkip, sSkipIds, sKept, sRounds, sStalled, broken, transLeft, shownOn>>
Outcomes == {"ok", "trans", "perm"}

TypeOK ==
  /\ phase \in {"idle", "scan"}
  /\ sPos \in [P -> Nat] /\ sFail \in [P -> {"none", "trans", "perm"}]
  /\ sRound \subseteq P /\ sSkip \in Nat /\ sSkipIds \subseteq Ids /\ sKept \subseteq Ids
  /\ broken \subseteq P /\ transLeft \in 0..MaxTrans /\ shownOn \in [Ids -> 0..2]

Init ==
  /\ cursor = [pos |-> [p \in P |-> 1], round |-> {}, skip |-> 0, skipIds |-> {}, more |-> TRUE]
  /\ phase = "idle"
  /\ sPos = [p \in P |-> 1] /\ sFail = [p \in P |-> "none"] /\ sRound = {} /\ sSkip = 0
  /\ sSkipIds = {} /\ sKept = {} /\ sRounds = 0 /\ sStalled = FALSE
  /\ broken = {} /\ transLeft = MaxTrans /\ shownOn = [i \in Ids |-> 0]

Done == ~cursor.more

\* snapshot-scan.ts: isActive, isAsked, isScanDone
IsActive(p) == sPos[p] < Ended(p) /\ sFail[p] = "none"
IsAsked(p) == IsActive(p) /\ (sRound = {} \/ p \in sRound)
Asked == {p \in P : IsAsked(p)}
ScanDone ==
  /\ sRounds > 0
  /\ \/ Cardinality(sKept) >= PageSize
     \/ ~\E p \in P : IsActive(p)
     \/ sRounds >= Budget
     \/ sStalled

\* dedupeSnapshots: first occurrence keeps its place
RECURSIVE Dedupe(_, _)
Dedupe(s, acc) == IF s = <<>> THEN acc
                  ELSE Dedupe(Tail(s), IF \E i \in 1..Len(acc) : acc[i] = Head(s) THEN acc ELSE Append(acc, Head(s)))
RECURSIVE Concat(_, _)
Concat(ps, i) == IF i > Len(ps) THEN <<>> ELSE ps[i] \o Concat(ps, i + 1)

\* takeCandidates / takeInto: judged in order until full; a photograph already kept merges its origins
RECURSIVE Take(_, _, _)
Take(k, c, n) == IF c = <<>> \/ Cardinality(k) >= PageSize THEN <<k, n>>
                 ELSE Take(k \cup {Head(c)}, Tail(c), n + 1)

Range(s) == {s[i] : i \in 1..Len(s)}
SeqDrop(s, n) == IF n >= Len(s) THEN <<>> ELSE SubSeq(s, n + 1, Len(s))

\* searchSnapshots: the client asks for the page after its cursor (firstScan); applyBlocks is folded into Round
Request ==
  /\ phase = "idle" /\ cursor.more
  /\ phase' = "scan"
  /\ sPos' = cursor.pos /\ sFail' = [p \in P |-> "none"] /\ sRound' = cursor.round
  /\ sSkip' = cursor.skip /\ sSkipIds' = cursor.skipIds /\ sKept' = {} /\ sRounds' = 0 /\ sStalled' = FALSE
  /\ UNCHANGED <<cursor, broken, transLeft, shownOn>>

\* scanProviders + askProvider + takeAnswers: one round, each asked provider answers or fails
Round ==
  /\ phase = "scan" /\ ~ScanDone
  /\ \E out \in [Asked -> Outcomes] :
     LET TransIn == {p \in Asked : out[p] = "trans"}
         PermIn  == {p \in Asked : out[p] = "perm"}
         Answered == {p \in Asked : out[p] = "ok"}
         AnsSeq == SelectSeq(Order, LAMBDA p : p \in Answered)
         Merged == Dedupe(Concat([i \in 1..Len(AnsSeq) |-> Pages[AnsSeq[i]][sPos[AnsSeq[i]]]], 1), <<>>)
         Stall ==
           \/ /\ sRound # {}
              /\ IF PermFinishes THEN TransIn # {} ELSE ~(sRound \subseteq Answered)
           \/ StallFresh /\ sRound = {} /\ TransIn # {}
         Cands == IF SkipByIds THEN SelectSeq(Merged, LAMBDA id : id \notin sSkipIds) ELSE SeqDrop(Merged, sSkip)
         R == Take(sKept, Cands, 0)
         taken == R[2]
     IN /\ \A p \in Asked : p \in broken => out[p] = "perm"
        /\ Cardinality(TransIn) <= transLeft
        /\ Cardinality(broken \cup PermIn) <= MaxPerm
        /\ broken' = broken \cup PermIn
        /\ transLeft' = transLeft - Cardinality(TransIn)
        /\ sFail' = [p \in P |-> IF p \in Asked /\ out[p] # "ok" THEN out[p] ELSE sFail[p]]
        /\ sRounds' = sRounds + 1
        /\ IF Stall
           THEN /\ sStalled' = TRUE
                /\ UNCHANGED <<sPos, sRound, sSkip, sSkipIds, sKept>>
           ELSE /\ sStalled' = FALSE
                /\ sKept' = R[1]
                /\ IF taken < Len(Cands)
                   THEN \* the page ends inside the round: providers stay, the cursor counts what was taken
                        /\ sRound' = Answered
                        /\ sSkip' = sSkip + taken
                        /\ sSkipIds' = sSkipIds \cup Range(SubSeq(Cands, 1, taken))
                        /\ UNCHANGED sPos
                   ELSE \* finishRound: answering providers move on to their continuation
                        /\ sPos' = [p \in P |-> IF p \in Answered THEN sPos[p] + 1 ELSE sPos[p]]
                        /\ sRound' = {} /\ sSkip' = 0 /\ sSkipIds' = {}
  /\ UNCHANGED <<cursor, phase, shownOn>>

\* searchSnapshots ends: fails when every provider failed, else pageOf / nextCursorField
Finish ==
  /\ phase = "scan" /\ ScanDone
  /\ phase' = "idle"
  /\ IF \A p \in P : sFail[p] # "none"
     THEN UNCHANGED <<cursor, shownOn>>      \* the search fails; the client retries the same cursor
     ELSE LET pos == [p \in P |-> IF PermEnds /\ sFail[p] = "perm" THEN Ended(p) ELSE sPos[p]]
              resumed == IF SkipByIds THEN sSkipIds # {} ELSE sSkip # 0
          IN /\ shownOn' = [i \in Ids |-> IF i \in sKept THEN IF shownOn[i] < 2 THEN shownOn[i] + 1 ELSE 2 ELSE shownOn[i]]
             /\ cursor' = [pos |-> pos,
                           round |-> IF resumed THEN sRound ELSE {},
                           skip |-> IF resumed THEN sSkip ELSE 0,
                           skipIds |-> IF resumed THEN sSkipIds ELSE {},
                           more |-> ~\A p \in P : pos[p] = Ended(p)]
  /\ UNCHANGED <<sPos, sFail, sRound, sSkip, sSkipIds, sKept, sRounds, sStalled, broken, transLeft>>

Next == Request \/ Round \/ Finish

Spec == Init /\ [][Next]_vars /\ WF_vars(Request) /\ WF_vars(Round) /\ WF_vars(Finish)

\* ---- Properties ----
NoRepeat == \A i \in Ids \ Shared : shownOn[i] <= 1
MergedOnce == \A i \in Shared : shownOn[i] <= 1
\* At the end, every photograph of a provider that kept answering was shown.
NoSkip == Done => \A p \in P \ broken : \A i \in IdsOf(p) : shownOn[i] >= 1
Terminates == <>Done
====
