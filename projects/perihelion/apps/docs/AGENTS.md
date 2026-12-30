# Perihelion docs: agent instructions

These instructions add to the root [`AGENTS.md`](../../../../AGENTS.md), the project's [`AGENTS.md`](../../AGENTS.md) and [what every project's docs hold to](../../../../apps/docs/AGENTS.md#what-every-projects-docs-hold-to), read before any change here.

## What keeps the docs true to the stage

- **The reference**: `content/docs/reference/` has a page per function, read from `STAGE_FUNCTIONS` of the client's `./stage-reference`: each field's meaning, range, default and values come from its schema. `cli.mdx` comes from the commands `packages/stage-cli/tooling/reference/print-reference.ts` prints.
  - A field of which the reference cannot tell all its schema says, one of a kind the reader does not name included, fails the generation (`StageFieldUnread`): teach the client's reader (`stage-fields.ts`, and `untold-fields.ts`, which names the kinds) and `takesText` the check or the kind, or write it as a check of the whole struct. The reader passes over such a check without a word, so say it in the `description` of the fields it reads. The only other check it passes over is one whose `toJsonSchema` annotation answers a bare `{}`, which says that it constrains nothing.
- **A field is described in one place.** What a field is stands in the `description` of its schema in the client; write no table of fields, ranges or defaults by hand. `src/shared/model/reference/` holds only what a schema cannot: the order the fields are read in, a moving head's and a layer's topics, what each word of a set means (typed by the client's words, so a new word fails the type check) and the guide each function links to.
- **Requests and answers are real.** Every JSON file of `examples/` is one a running stage was sent or gave, as [`docs/remote-control-sessions.md`](../../docs/remote-control-sessions.md) records it, value for value, and every call passes the client's schemas, extra fields refused (`tests/files/examples.test.ts`). That test fails for a request until a running stage was sent it and the record has it.
  - A request the stage refuses is `examples/refused/<name>.json` with its answer in `examples/answers/refused-<name>.json`, and the record has the two one after the other. A page shows both as JSON, the answer right below, then the **Fix:** (`tests/files/refused-examples.test.ts`).
- **Client programs send what the JSON shows.** `tests/files/client-examples.test.ts` runs the program of every Client tab that has a JSON tab beside it, from its table `PROGRAMS`, and compares the bodies; `connect.ts`, `wait-for-the-forecast.ts` and `watch.ts` start a program of their own, so only the type check covers them.
- **Shell commands send what the JSON shows, and print what the page says.** `tests/files/shell-examples.test.ts` runs every `unreal:remote` command line of the guides (but `watch` and `--websocket`) through `packages/stage-cli/tooling/reference/print-requests.ts`, against a stand-in that answers as the recorded stage did, and compares what a Shell tab sends with its JSON tab.
  - A block titled `Output` stands right below the block of its command lines, and is compared with what they print.
  - The test also fails where a guide shows a request outside a block of JSON, Client and Shell tabs, or a block without one of them. Where the command line has no form of a request, the Shell tab says why in a line instead of a command. `remote-control/requests.mdx`, about how the JSON is written, shows the JSON alone and says so.
- **Names are checked.** `tests/files/docs-names.test.ts` fails when a guide writes in code a command, flag, npm script, function, field or value that neither the stage nor its client has.

## The guides

- **One task each**, with a link to the reference for ranges.
- **Not built yet.** A feature with an open issue and no code has a short page in the last section of the sidebar: what it will do in two sentences, its issue, and what to do until then. When it lands, write its guide, move the page into its section of `content/docs/(guides)/meta.json`, and its fields come into the reference by themselves. Describe nothing else that does not exist.

## Updating the docs with the stage

A change to a field, a function, a behaviour a page states, an example or a picture follows the order of [Updating the docs with the stage](docs/agents/updating-with-the-stage.md): read it before the first edit, and before the tests after a merge.
