# READMEs

A `README.md` is written for the person who uses what its folder holds, and says what that person cannot read off the code's surface. Contributors read the `AGENTS.md` beside it.

## The parts of a README

**A workspace's README** (a package or an app) has these parts, in this order, each only where it has something to say, and no other second-level heading:

1. `# <name>`, the `name` of its manifest, then what it is, who uses it and whether it is private or published, in a paragraph or two.
2. `## Usage`: how to get it and use it (the install, the import or the command), with one real example.
3. `## Documentation`: the link to its docs site, for a package that has one. Such a README stops at a quick start; the guide lives on the site alone.
4. `## Reference`: what it provides (exports, commands, options, rules, settings), each with what it does and what it guarantees. Subsections are free.
5. `## Limits`: what it leaves out on purpose that a user would otherwise expect.
6. `## Development`: the commands that run its gates where they differ from `npm run <lint|typecheck|test> --workspace=<name>`, what they need installed, and a link to its `AGENTS.md`.
7. `## License`: for a published package.

**A project's README** (`projects/<project>/README.md`, and the root's) has the project's name as its title and what it is, then `## Workspaces`, `## Usage` (running or installing the product), `## Development` and `## Knowledge` (its glossary, decisions, agent instructions and docs), under the same rule.

**A folder's README** anywhere else (a model, fixtures, a folder of generated or special files) says what the folder holds and how to use it, with no fixed parts.

## What goes elsewhere

**What a README leaves out**:

- What the code states: a module-by-module file table, a signature or option list that the types, a Schema or `--help` already give, a walk through the implementation. Name an export and say what it answers and guarantees; leave how to the code.
- Internals a user never meets: paths into `src/` or `tests/`, how the tests are organised, lint workarounds, build plumbing, the history of a decision. A decision a user is bound by is stated as the behaviour, with a link to its ADR.
- Its consumers: it names no project, kit or other consumer and does not list who calls an export; where a consumer needs words about its use, they go into the consumer's own documents.

**What goes into `AGENTS.md`** (the workspace's own, with a `CLAUDE.md` symlink to it, or its project's where that already covers the workspace): what a contributor needs and cannot find by looking, such as where new code goes, the differences from these conventions, a test's or a tool's trap and the reason behind a choice. It follows the `writing-for-agents` skill: one place per meaning, nothing the code or a command's output states.
