# Domain docs

The repository holds one context per project, and one of its own:

- **The words.** [`GLOSSARY-MAP.md`](../../GLOSSARY-MAP.md) lists the glossaries: the root [`GLOSSARY.md`](../../GLOSSARY.md) holds the terms every project shares, and `projects/<project>/GLOSSARY.md` those of one project.
- **The decisions.** `projects/<project>/docs/adr/` holds the ADRs of one project. The repository itself has none now; one would lie in the same folder of the root `docs/`.

Before you explore or change an area, read its glossary and the ADRs that touch it. A project without one of them needs none yet: go on without a word, since the `domain-modeling` skill writes them once a term or a decision is settled.

## The glossary's words

Whatever names a domain concept (an issue's title, a proposal, a hypothesis, a test's name, code) uses the term as the glossary defines it, never a synonym it rules out. A concept the glossary lacks is a sign: either the word is not the project's, or the glossary has a gap, which the `domain-modeling` skill closes.

## ADRs

- **Only an essential decision has one**: its reasoning keeps you from a specific mistake that the code, a Check or a comment would not. Name that mistake before you write one. A decision that only tells what was chosen, or that the code or a Check already holds, gets none.
- **It goes when it stops being essential**: once the code or a Check holds the point, or the choice is replaced, delete the ADR with every reference to it, and move a reason still needed to a comment at the code. Git keeps the history.
- **The number** is unique across the repository: a new ADR takes the next one after the highest of every project's. The `adr-numbers` Check fails on a number two decisions take, which shows when a branch merges `main` after another session took the same number. The Check reads the checkout alone, so look at `main` yourself when you take a number and again before you open the pull request: `git fetch origin main`, then `git ls-tree -r --name-only origin/main | grep '/adr/[0-9]'`.
- **It holds the decision**: the reason, the rejected alternatives and what follows from it. How it is built is in the code.
- **A conflict** with an ADR is said, never passed over: "Contradicts ADR 0032 (…), but worth reopening because …".
