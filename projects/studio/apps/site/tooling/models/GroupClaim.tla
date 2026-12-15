---- MODULE GroupClaim ----
\* Models: src/features/generations/api/sql-generations.ts (`claim`),
\*         src/features/generations/lib/generation-submission.ts (`claimedFirst`)
\*
\* Concurrent submissions that each claim a place in one generation group: every request has its own request id, and
\* `claim` inserts its member only while the group holds fewer than `MAX_GROUP_MEMBERS` live members (the members that
\* were not deleted).
\*
\* `live` counts the live members. A submitter reads the count and inserts its member (`Check`, `Insert`), or does both
\* in one step (`Claim`). A claim that finds the group at the cap inserts nothing and the submitter answers a full
\* group (`claimedFirst`).
\*
\* One knob switches the design to the discarded one:
\*   Atomic = TRUE:  the count and the insert are one statement, `INSERT … SELECT … WHERE COUNT(*) < cap` (the design);
\*            FALSE: the count is read first and the member inserted after it, as two statements.
\*
\* Narrowed: the members are never deleted while the claims run (a deletion only makes room, which a later claim may
\* fill, and the count stays under the cap); a repeated request id, which `ON CONFLICT DO NOTHING` refuses, is left
\* out; the database serialises its statements, which is how D1 runs them.
EXTENDS Naturals

CONSTANTS Submitters, Cap, Atomic

VARIABLES live, pc, seen

vars == <<live, pc, seen>>

Init == /\ live = 0
        /\ pc = [p \in Submitters |-> "idle"] /\ seen = [p \in Submitters |-> 0]

\* The claim of one statement: it inserts the member only while the group has room.
Claim(p) == /\ Atomic /\ pc[p] = "idle"
            /\ IF live < Cap
               THEN /\ live' = live + 1 /\ pc' = [pc EXCEPT ![p] = "claimed"]
               ELSE /\ live' = live /\ pc' = [pc EXCEPT ![p] = "full"]
            /\ UNCHANGED seen

\* The claim of two statements: the count is read.
Check(p) == /\ ~Atomic /\ pc[p] = "idle"
            /\ seen' = [seen EXCEPT ![p] = live]
            /\ pc' = [pc EXCEPT ![p] = IF live < Cap THEN "room" ELSE "full"]
            /\ UNCHANGED live

\* ... and the member is inserted on what was read.
Insert(p) == /\ ~Atomic /\ pc[p] = "room"
             /\ live' = live + 1 /\ pc' = [pc EXCEPT ![p] = "claimed"]
             /\ UNCHANGED seen

Next == \E p \in Submitters : Claim(p) \/ Check(p) \/ Insert(p)

Spec == Init /\ [][Next]_vars

\* The group never holds more live members than the cap.
CapHolds == live <= Cap

\* A submitter that was told the group is full found it at the cap: the group still holds that many members.
FullMeansAtCap == \A p \in Submitters : pc[p] = "full" => live = Cap
====
