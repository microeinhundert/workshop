---- MODULE Erasure ----
\* A user's erasure against one concurrent submission. The user's work is one draft that is created, claimed by a
\* submission (the draft names its request) and then recorded (the generation row exists, the work is paid for).
\* Guarded = TRUE models the batch of `SqlUserErasure.eraseRecords`: one atomic step that deletes only while no work is
\* claimed or recorded. Guarded = FALSE models the first design: a fence step, then an unguarded deletion of the records.
EXTENDS Naturals

CONSTANT Guarded

VARIABLES draft, fenced, lost

vars == <<draft, fenced, lost>>

Init == draft = "none" /\ fenced = FALSE /\ lost = FALSE

Create == draft = "none" /\ draft' = "open" /\ UNCHANGED <<fenced, lost>>

\* A claim needs its draft.
Claim == draft = "open" /\ draft' = "claimed" /\ UNCHANGED <<fenced, lost>>

Record == draft = "claimed" /\ draft' = "recorded" /\ UNCHANGED <<fenced, lost>>

\* The atomic guarded batch.
EraseGuarded == Guarded /\ draft \in {"none", "open"} /\ draft' = "none" /\ UNCHANGED <<fenced, lost>>

\* The first design: the fence deletes the draft only while nothing is claimed ...
Fence == ~Guarded /\ ~fenced /\ draft \in {"none", "open"} /\ draft' = "none" /\ fenced' = TRUE /\ UNCHANGED lost

\* ... and the records go afterwards, whatever happened between.
EraseRecords == ~Guarded /\ fenced /\ draft' = "none" /\ lost' = (lost \/ draft \in {"claimed", "recorded"}) /\ UNCHANGED fenced

Next == Create \/ Claim \/ Record \/ EraseGuarded \/ Fence \/ EraseRecords

Spec == Init /\ [][Next]_vars

\* The erasure never deletes work that was claimed or recorded.
NothingPaidLost == ~lost
====
