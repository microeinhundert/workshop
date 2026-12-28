# Triage Labels

The skills speak in terms of five triage roles, and the tracker's labels carry the same names: `needs-triage`, `needs-info`, `ready-for-agent` (the role a skill calls "AFK-ready"), `ready-for-human` and `wontfix` (will not be done). What each means here and who moves next is in [The states of an issue](loop.md#the-states-of-an-issue).

## Project labels

Beside its triage role, every issue carries one project label, so one tracker serves unrelated projects: `project:<project>` for work inside `projects/<project>/` (`GLOSSARY-MAP.md` lists the projects), or `project:shared` for the shared packages, tooling, CI and the repository's structure. A new project adds its label (`gh api R/labels -f name=project:<project>`, `R` as in [Issue tracker](issue-tracker.md)) with its folder.

## Where a ticket runs

A ticket that can only be built on the owner's Mac carries `runs-on-mac`; every other ticket runs in the cloud ([Work tracking](work-tracking.md)).

## Who holds an issue

`in-progress` says that a session holds the issue; an issue assigned to the owner needs the owner ([The loop](loop.md)).
