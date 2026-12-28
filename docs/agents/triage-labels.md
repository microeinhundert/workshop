# Triage Labels

The skills speak in terms of five canonical triage roles. This file maps those roles to the actual label strings used in this repo's issue tracker.

| Label in mattpocock/skills | Label in our tracker | Meaning                                  |
| -------------------------- | -------------------- | ---------------------------------------- |
| `needs-triage`             | `needs-triage`       | Maintainer needs to evaluate this issue  |
| `needs-info`               | `needs-info`         | Waiting on reporter for more information |
| `ready-for-agent`          | `ready-for-agent`    | Fully specified, ready for an AFK agent  |
| `ready-for-human`          | `ready-for-human`    | Requires human implementation            |
| `wontfix`                  | `wontfix`            | Will not be actioned                     |

When a skill mentions a role (e.g. "apply the AFK-ready triage label"), use the corresponding label string from this table.

Edit the "Label in our tracker" column to match whatever vocabulary you actually use.

## Project labels

Beside its triage role, every issue carries one project label, so one tracker serves unrelated projects: `project:<project>` for work inside `projects/<project>/` (`GLOSSARY-MAP.md` lists the projects), or `project:shared` for the shared packages, tooling, CI and the repository's structure. A new project adds its label (`gh api repos/{owner}/{repo}/labels -f name=project:<project>`) with its folder.

## Where a ticket runs

A ticket that can only be built on the owner's Mac carries `runs-on-mac`; every other ticket runs in the cloud ([Work tracking](work-tracking.md)).

## Who holds an issue

`in-progress` says that a session holds the issue; an issue assigned to the owner needs the owner ([The loop](loop.md)).
