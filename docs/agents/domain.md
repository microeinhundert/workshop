# Domain Docs

How the engineering skills should consume this repo's domain documentation when exploring the codebase.

## Before exploring, read these

- **`GLOSSARY.md`** at the repo root, or
- **`GLOSSARY-MAP.md`** at the repo root if it exists: it points at one `GLOSSARY.md` per context. Read each one relevant to the topic.
- **`docs/adr/`**: read ADRs that touch the area you're about to work in. In multi-context repos, also check `projects/<context>/docs/adr/` for context-scoped decisions. ADR numbers are unique across the repository: a new ADR takes the next number after the highest in any `docs/adr/`, and the `adr-numbers` Check of `npm run -s workspace:check` fails on a number two decisions take, which shows when a branch merges `main` after another session took the same number. The Check reads the checkout alone, so look at `main` yourself when you take a number and again before you open the pull request: `git fetch origin main`, then `git ls-tree -r --name-only origin/main | grep '/adr/[0-9]'`; a number `main` took meanwhile is renamed then, with its citations, and not after the merge. The two decisions numbered 0028 predate the Check and keep their number, since commits, issues and pull requests cite them by it; the baseline (`workspace-checks.baseline.json`) records them.

If any of these files don't exist, **proceed silently**. Don't flag their absence; don't suggest creating them upfront. The `/domain-modeling` skill (reached via `/grill-with-docs` and `/improve-codebase-architecture`) creates them lazily when terms or decisions actually get resolved.

## File structure

Single-context repo (most repos):

```
/
├── GLOSSARY.md
├── docs/adr/
│   ├── 0001-event-sourced-orders.md
│   └── 0002-postgres-for-write-model.md
└── src/
```

Multi-context repo (presence of `GLOSSARY-MAP.md` at the root):

```
/
├── GLOSSARY-MAP.md
├── GLOSSARY.md                        ← repository-wide terms, a context of its own
├── docs/adr/                          ← system-wide decisions
└── projects/
    ├── ordering/
    │   ├── GLOSSARY.md
    │   └── docs/adr/                  ← context-specific decisions
    └── billing/
        ├── GLOSSARY.md
        └── docs/adr/
```

## Use the glossary's vocabulary

When your output names a domain concept (in an issue title, a refactor proposal, a hypothesis, a test name), use the term as defined in `GLOSSARY.md`. Don't drift to synonyms the glossary explicitly avoids.

If the concept you need isn't in the glossary yet, that's a signal: either you're inventing language the project doesn't use (reconsider) or there's a real gap (note it for `/domain-modeling`).

## Flag ADR conflicts

If your output contradicts an existing ADR, surface it explicitly rather than silently overriding:

> _Contradicts ADR-0007 (event-sourced orders), but worth reopening because…_
