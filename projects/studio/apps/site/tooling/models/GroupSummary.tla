---- MODULE GroupSummary ----
\* Models: src/features/generations/lib/group-records.ts, src/features/generations/model/generation-transitions.ts,
\*         src/features/generations/model/group-projection.ts, src/features/generations/api/sql-generations.ts
\*
\* Concurrent changes to the members of one generation group, each followed by the projection of the group's summary
\* (`projectGroup` behind `keepingGroup`, `keepingGroupOf` and `settleGroupOf`: two polls of one group, a poll beside a
\* member's deletion, a repeat beside a poll).
\*
\* `member` counts the changes made to the members so far, which stands for their statuses: every change makes the
\* summary projected before it out of date. `summary` is the member state the stored summary was projected from. A
\* changer changes a member (`Change`), reads the members (`Load`) and saves the summary projected from them (`Save`).
\* The save of a group replaces every stored summary but a tombstone's (`predecessorsOf`), so the last save wins,
\* whatever it read.
\*
\* One knob switches the design to the discarded one:
\*   Verify = TRUE:  after its save a projection reads the members again and saves again while they project to another
\*                   summary than the one it saved (the design);
\*            FALSE: a projection saves once.
\*
\* Narrowed: each changer changes once; the group's deletion and a save the storage fails are left out; the code ends
\* its rounds at `MAX_PROJECTION_ROUNDS` with a `group_summary_unsettled` warning, which no interleaving of this model
\* reaches with as many changers as rounds.
EXTENDS Naturals

CONSTANTS Changers, Verify

VARIABLES member, summary, pc, seen

vars == <<member, summary, pc, seen>>

Init == /\ member = 0 /\ summary = 0
        /\ pc = [p \in Changers |-> "idle"] /\ seen = [p \in Changers |-> 0]

\* A member changes: a check stores its result, a deletion writes its tombstone, a repeat adds a member.
Change(p) == /\ pc[p] = "idle" /\ member' = member + 1 /\ pc' = [pc EXCEPT ![p] = "changed"]
             /\ UNCHANGED <<summary, seen>>

\* The projection reads the members.
Load(p) == /\ pc[p] = "changed" /\ seen' = [seen EXCEPT ![p] = member] /\ pc' = [pc EXCEPT ![p] = "loaded"]
           /\ UNCHANGED <<member, summary>>

\* The projection saves the summary of the members it read, over whatever is stored.
Save(p) == /\ pc[p] = "loaded" /\ summary' = seen[p]
           /\ pc' = [pc EXCEPT ![p] = IF Verify THEN "saved" ELSE "done"]
           /\ UNCHANGED <<member, seen>>

\* The projection reads the members again: it is done when they still project to what it saved, and saves again
\* otherwise.
Check(p) == /\ pc[p] = "saved"
            /\ IF member = seen[p]
               THEN /\ pc' = [pc EXCEPT ![p] = "done"] /\ UNCHANGED seen
               ELSE /\ seen' = [seen EXCEPT ![p] = member] /\ pc' = [pc EXCEPT ![p] = "loaded"]
            /\ UNCHANGED <<member, summary>>

Next == \E p \in Changers : Change(p) \/ Load(p) \/ Save(p) \/ Check(p)

Spec == Init /\ [][Next]_vars

\* Nothing is in flight.
Quiet == \A p \in Changers : pc[p] \in {"idle", "done"}

\* Once nothing is in flight, the stored summary is the one the members project to.
SummaryCurrent == Quiet => summary = member
====
