---- MODULE GroupClaim ----
\* Models: src/features/generations/api/sql-generations.ts (`claim`),
\*         src/features/generations/lib/generation-submission.ts (`claimedFirst` and `isGroupAtCap`)
\*
\* Concurrent submissions that each claim a place in one generation group, beside the deletion of its members: every
\* request has its own request id, and `claim` inserts its member only while the group holds fewer than
\* `MAX_GROUP_MEMBERS` live members (the members that were not deleted).
\*
\* `live` counts the live members. A submitter reads the count and inserts its member (`Check`, `Insert`), or does both
\* in one step (`Claim`). A claim that finds the group at the cap inserts nothing and is refused; the submitter then
\* reads the group again (`Recheck`, `claimedFirst`) and answers a full group when that read still finds it at the
\* cap, or a storage conflict to retry when a member was deleted meanwhile and there is room. A member is deleted at
\* any time (`DeleteMember`).
\*
\* Two knobs switch the design to the discarded ones:
\*   Atomic = TRUE:  the count and the insert are one statement, `INSERT ... SELECT ... WHERE COUNT(*) < cap` (the
\*                   design); FALSE: the count is read first and the member inserted after it, as two statements.
\*   Reread = TRUE:  a refused claim answers from a fresh read of the group (the design); FALSE: it answers a full group
\*                   without that read, so a deletion between the refusal and the answer is missed.
\*
\* What is modelled: the cap on live members, the refusal and the answer after it. Narrowed: a submitter claims once
\* and its run ends with the claim, a full answer or a conflict (the retry of a conflict is a new run), a repeated
\* request id, which `ON CONFLICT DO NOTHING` refuses, is left out, the submission that follows a claim is left out, and
\* the database serialises its statements, which is how D1 runs them.
EXTENDS Naturals

CONSTANTS Submitters, Cap, Atomic, Reread

VARIABLES live, pc, seen

vars == <<live, pc, seen>>

Init == /\ live = 0
        /\ pc = [p \in Submitters |-> "idle"] /\ seen = [p \in Submitters |-> 0]

\* The claim of one statement: it inserts the member only while the group has room.
Claim(p) == /\ Atomic /\ pc[p] = "idle"
            /\ IF live < Cap
               THEN /\ live' = live + 1 /\ pc' = [pc EXCEPT ![p] = "claimed"]
               ELSE /\ live' = live /\ pc' = [pc EXCEPT ![p] = "refused"]
            /\ UNCHANGED seen

\* The claim of two statements: the count is read.
Check(p) == /\ ~Atomic /\ pc[p] = "idle"
            /\ seen' = [seen EXCEPT ![p] = live]
            /\ pc' = [pc EXCEPT ![p] = IF live < Cap THEN "room" ELSE "refused"]
            /\ UNCHANGED live

\* ... and the member is inserted on what was read.
Insert(p) == /\ ~Atomic /\ pc[p] = "room"
             /\ live' = live + 1 /\ pc' = [pc EXCEPT ![p] = "claimed"]
             /\ UNCHANGED seen

\* A refused claim reads the group again: it answers full while the group is at the cap and a conflict when there is
\* room.
Recheck(p) == /\ pc[p] = "refused"
              /\ pc' = [pc EXCEPT ![p] = IF ~Reread \/ live >= Cap THEN "full" ELSE "conflict"]
              /\ UNCHANGED <<live, seen>>

\* A member of the group is deleted, whenever.
DeleteMember == /\ live > 0 /\ live' = live - 1
                /\ UNCHANGED <<pc, seen>>

Next == \/ DeleteMember
        \/ \E p \in Submitters : Claim(p) \/ Check(p) \/ Insert(p) \/ Recheck(p)

Spec == Init /\ [][Next]_vars

\* The group never holds more live members than the cap.
CapHolds == live <= Cap

\* A submitter is told the group is full only by a read that found it at the cap.
FullMeansAtCap == [][\A p \in Submitters : (pc[p] = "refused" /\ pc'[p] = "full") => live >= Cap]_vars

\* A submitter is told to retry only by a read that found room.
ConflictMeansRoom == [][\A p \in Submitters : (pc[p] = "refused" /\ pc'[p] = "conflict") => live < Cap]_vars
====
