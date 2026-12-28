# Perihelion docs: agent instructions

These instructions add to the root [`AGENTS.md`](../../../../AGENTS.md) and the project's [`AGENTS.md`](../../AGENTS.md). How a docs app plugs into the shell (the contribution module, `vite.config.ts`, the base path, the shared suites) is the shell's [README](../../../../apps/docs/README.md). The guides follow the `writing-user-docs` skill and the words of [`GLOSSARY.md`](../../GLOSSARY.md).

## What keeps the docs true to the stage

- **The reference is generated and not committed.** `content/docs/reference/` has a page per function, read from `STAGE_FUNCTIONS` of the client's `./stage-reference`: each field's meaning, range, default and values come from its schema. `command-line.mdx` comes from the commands the stage's `tooling/reference/print-reference.ts` prints. `npm run build` and `npm run dev` run the generation first. A field of which the reference cannot tell all its schema says, one of a kind the reader does not name included, fails the generation (`StageFieldUnread`): teach the client's reader (`stage-fields.ts`, and `untold-fields.ts`, which names the kinds) and `takesText` the check or the kind, or write it as a check of the whole struct. The reader passes over such a check without a word, so say it in the `description` of the fields it reads. The only other check it passes over is one whose `toJsonSchema` annotation answers a bare `{}`, which says that it constrains nothing.
- **A field is described in one place.** What a field is stands in the `description` of its schema in the client; write no table of fields, ranges or defaults by hand. `src/shared/model/reference/` holds only what a schema cannot: the order the fields are read in, a moving head's and a layer's topics, what each word of a set means (typed by the client's words, so a new word fails the type check) and the guide each function links to.
- **Requests and answers are real.** Every JSON file of `examples/` is one a running stage was sent or gave, as [`docs/remote-control.md`](../../docs/remote-control.md) records it, value for value, and every call passes the client's schemas, extra fields refused (`tests/files/examples.test.ts`). That test fails for a request until a running stage was sent it and the record has it.
- **Client programs send what the JSON shows.** `tests/files/client-examples.test.ts` runs each program of `examples/client/` that has a JSON tab beside it and compares the bodies; `connect.ts`, `wait-for-the-forecast.ts` and `watch.ts` start a program of their own, so only the type check covers them.
- **Names are checked.** `tests/files/docs-names.test.ts` fails when a guide writes in code a command, flag, npm script, function, field or value that neither the stage nor its client has.

## The guides

Two tabs, as in every contribution: **Guides** (`content/docs/(guides)/`, hand-written) and **API reference** (generated). A guide teaches one task and links to the reference for ranges.

- **Not built yet.** A feature with an open issue and no code has a short page in the last section of the sidebar: what it will do in two sentences, its issue, and what to do until then. When it lands, write its guide, move the page into its section of `content/docs/(guides)/meta.json`, and its fields come into the reference by themselves. Describe nothing else that does not exist.

## Updating the docs with the stage

A change to a field, a function, a behaviour a page states, an example or a picture follows the order of [Updating the docs with the stage](docs/agents/updating-with-the-stage.md): read it before the first edit, and before the tests after a merge.
