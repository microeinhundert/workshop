# Documentation

The code is the single source of truth. Prefer self-explanatory code over a comment, a comment over a document, and no document over a redundant one: the aim is the smallest footprint that loses no meaningful context.

## Where a fact goes

Take the first that fits:

1. **The code shows it** (a name, a type, a test's title, `--help`, a configuration): write nothing.
2. **It explains one place in the code** (a quirk, a workaround, a constraint, a choice that looks wrong): a [comment](../conventions.md#comments-and-citations) there that says why.
3. **It is reasoning that keeps a later change from a specific mistake**, such as a rejected way that looks right, and it belongs to no one place in the code: an [ADR](../agents/domain.md#adrs).
4. **It cannot be read off the code and belongs to no one place in it** (domain knowledge, an outside system's behaviour, an operational step, a rule for contributors): the one document that owns the topic, as briefly as it can be said.

Status, plans and progress go on the issue, never into a document.

## Keeping it small

- **Before you add to a document**, look for the line it makes redundant. A new file needs a reader and a question that no existing file answers.
- **Delete rather than rewrite** what repeats the code or another document, has gone stale, or describes what is not built. Git keeps the old text.
- **Before you delete**, move each reason, constraint or measurement that stands nowhere else to its place above, and mend what cites the document.
- **A research note serves an open decision.** Once that lands, its conclusions stand in the ADR, the design or a comment, and the note goes. It stays only while its sources or measurements are still needed and would be costly to find again.
- **What is read together stands in one file.** A document is cut by the task it serves, not by its topics: the reader of one task opens one file and is done. Say a short fact where it is needed instead of linking to it, and link only for a case that most readers skip. Split a document only where its parts serve different tasks.
- **The length limit** of the `document-length` Check (2,500 words) is a ceiling and no target. A document over it retells the code or serves two tasks; one that must stay longer, such as a tool's input, is recorded in the baseline.

## The parts of a README

A `README.md` is for the person who uses what its folder holds. **A workspace's README** (a package or an app) has these parts, in this order, each only where it has something to say, and no other second-level heading:

1. `# <name>`, the `name` of its manifest. Then one paragraph that opens with "This package" or "This app", says what it does, and ends with "The package is private." or "The package is published to npm." (for an app, "The app is private.").
2. `## Usage`: the install, the import or the command, with one real example. A package whose npm page is a file of its own (`npm-readme.md`) has them there alone, and links to it here.
3. `## Documentation`: the link to its docs site, for a package that has one. Such a README stops at a quick start.
4. `## Reference`: what a user must know that types, a Schema or `--help` do not say.
5. `## Limits`: what it leaves out on purpose that a user would otherwise expect.
6. `## Development`: commands that differ from `npm run <lint|typecheck|test> --workspace=<name>`. It ends with the sentence "Contributors read `AGENTS.md`.", whose file name is a link.
7. `## License`: for a published package.

**A project's README** (`projects/<project>/README.md`, and the root's) has the project's name as its title and what it is, then `## Workspaces`, `## Usage`, `## Development` and `## Knowledge`, under the same rule. A README of any other folder has no fixed parts.

A README names none of its package's consumers.

### The language of a README

A README is written in simple technical English, so that a reader who learned English as a second language understands it at the first reading:

- **One idea per sentence**, at most 25 words, and 20 in an instruction. No semicolon joins two sentences; three or more items become a list, and cases with one property each become a table.
- **Active voice and present tense.** An instruction starts with its verb ("Run", "Set"). A condition comes before its instruction: "If the build is old, run …".
- **One word for one meaning**, the glossary's where it has one: "if" for a condition and "when" for a time, "contains", "because", "old" for a build that is stale. No idiom, no contraction, no image.
- **Say who acts**: "you" for the reader, the name of the command or the package for the rest.
- **A warning stands before the step it is about**, in bold.

## AGENTS.md

A workspace's `AGENTS.md` (with a `CLAUDE.md` symlink to it), or its project's where that covers the workspace, holds what a contributor needs and cannot find by looking: a trap, a difference from these conventions, the reason behind a choice. It follows the `writing-for-agents` skill.
