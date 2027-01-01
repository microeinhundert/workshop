# Dashboard

The terms of the Dashboard, the owner's private page about the work in this repository (`projects/owner-dashboard/apps/page`, `@microeinhundert/owner-dashboard-page`).

## Language

**Appointment**:
When the **Owner** is likely to be needed next, and for which **Merge** or **Task**. It is an estimate of a session.
_Avoid_: Deadline, due date

**Collection**:
The **Documents** of one kind, stored under one name. The page follows it: it is loading, loaded or, once the store gives it no longer, failed.
_Avoid_: Table, list

**Decision**:
What a session decided without the **Owner**, and why. It stands unless the owner objects.
_Avoid_: Choice, ruling

**Document**:
What a session stores for the page: fields under an ID that the session chose. It is written by hand, so any field can be missing or wrong.
_Avoid_: Record, row, entry (a **Log** has entries)

**Gate**:
A **Merge** or a **Task** that stands behind a **Session** on the **Map**: the work goes on there only once the **Owner** has done it.
_Avoid_: Blocker, milestone

**Headline**:
The first words of the page: how much waits for the **Owner** now, or why the page cannot say so.
_Avoid_: Title, summary

**Log**:
What happened, the newest first. What somebody still has to do is no part of it.
_Avoid_: History, feed

**Line**:
The **Sessions** that take the engine one after another, since only one at a time can use it. Another one stands beside the line.
_Avoid_: Queue, lane

**Map**:
All planned **Sessions**, by their **Stream**, with what follows on what and where the **Owner** comes in.
_Avoid_: Board, graph, timeline

**Merge**:
A pull request that only the **Owner** merges, as it stands on the page: ready, or later in its order. One that publishes a version is a release.
_Avoid_: PR, approval

**Objection**:
The **Owner**'s mark on a **Decision** they find wrong. A session reads it at its next look at the page, and the owner can take it back until then.
_Avoid_: Veto, rejection

**Owner**:
The person the page is for, and its only reader.
_Avoid_: User, reader (outside of a story)

**Reference**:
A link to an issue or a pull request of this repository. A link to anywhere else is none, and the page leaves it out.
_Avoid_: URL, source

**Session**:
One run of an agent on a piece of work of this repository, at work now or still to come.
_Avoid_: Agent, job

**Status**:
The one **Document** about the work as a whole: when a session last checked it, when its line is done and how much of the weekly budget is used.
_Avoid_: Health, overview

**Stream**:
Tickets that end in one **Merge**, with the **Sessions** that build them. The code calls it a work stream, since a stream is something else in Effect.
_Avoid_: Epic, milestone, track

**Task**:
What only the **Owner** can do, beside a **Merge**, with the steps and the commands it takes. The page calls it a step to the owner.
_Avoid_: To-do, action

**Tick**:
The **Owner**'s word that something is done. A session checks it, and then takes the entry from the page.
_Avoid_: Completion, check-off
