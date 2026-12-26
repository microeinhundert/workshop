# Perihelion docs: agent instructions

These instructions add to the root [`AGENTS.md`](../../../../AGENTS.md) and the project's [`AGENTS.md`](../../AGENTS.md). How a docs app plugs into the shell (the contribution module, `vite.config.ts`, the base path, the shared suites) is the shell's [README](../../../../apps/docs/README.md). The guides follow the `writing-user-docs` skill and the words of [`GLOSSARY.md`](../../GLOSSARY.md).

## What keeps the docs true to the stage

- **The reference is generated and not committed.** `content/docs/reference/` has a page per function, read from `STAGE_FUNCTIONS` of the client's `./stage-reference`: each field's meaning, range, default and values come from its schema. `command-line.mdx` comes from the commands the stage's `tooling/reference/print-reference.ts` prints. `npm run build` and `npm run dev` run the generation first. A field of which the reference cannot tell all its schema says, one of a kind the reader does not name included, fails the generation (`StageFieldUnread`): teach the client's reader (`stage-fields.ts`, and `untold-fields.ts`, which names the kinds) and `takesText` the check or the kind, or write it as a check of the whole struct. The reader passes over such a check without a word, so say it in the `description` of the fields it reads. The only other check it passes over is one whose `toJsonSchema` annotation answers a bare `{}`, which says that it constrains nothing.
- **A field is described in one place.** What a field is stands in the `description` of its schema in the client; write no table of fields, ranges or defaults by hand. `src/shared/model/reference/` holds only what a schema cannot: the order the fields are read in, a moving head's and a layer's topics, what each word of a set means (typed by the client's words, so a new word fails the type check) and the guide each function links to.
- **Requests and answers are real.** Every JSON file of `examples/` is one a running stage was sent or gave, as [`docs/remote-control.md`](../../docs/remote-control.md) records it, value for value, and every call passes the client's schemas, extra fields refused (`tests/files/examples.test.ts`).
- **Client programs send what the JSON shows.** `tests/files/client-examples.test.ts` runs each program of `examples/client/` that has a JSON tab beside it and compares the bodies; `connect.ts`, `wait-for-the-forecast.ts` and `watch.ts` start a program of their own, so only the type check covers them.
- **Names are checked.** `tests/files/docs-names.test.ts` fails when a guide writes in code a command, flag, npm script, function, field or value that neither the stage nor its client has.

## The guides

Two tabs, as in every contribution: **Guides** (`content/docs/(guides)/`, hand-written) and **API reference** (generated). A guide teaches one task and links to the reference for ranges.

- **Not built yet.** A feature with an open issue and no code has a short page in the last section of the sidebar: what it will do in two sentences, its issue, and what to do until then. When it lands, write its guide, move the page into its section of `content/docs/(guides)/meta.json`, and its fields come into the reference by themselves. Describe nothing else that does not exist.

## Updating the docs with the stage

The project's rule is that [the docs follow the stage](../../AGENTS.md#gates). What a change needs, in this order:

1. **A field or a function.** Say in the client's schema what it is (`description`, and `default` where the stage takes a value for a field left out); its range is read from its check. Give a new field its place in `READING_ORDER`, a new word its meaning in `value-meanings.ts` (one of the screens in `screen-meanings.ts`, a generator in `generator-meanings.ts`), and a new function its request in `examples/requests/` and its guide in `function-page.ts`. `npm run build` writes the reference.
2. **The pages that say it.** Search the guides for the field, the value and the behaviour (`git grep -n "<word>" -- content examples src/shared/model`), since a guide also states numbers in its prose and in `captures.ts` and `landing.ts`. Follow a changed step on a running stage as a reader would.
3. **An example or an answer.** With `npm run unreal:game -- --warned` running, send the example and keep what comes back. How it is sent depends on what its file holds:
   - **A whole request** (`examples/lights/`, `visuals/`, `remote-control/`, `requests/`) is the body as it is written. `requests/read-seconds.json` goes to `/remote/object/property` instead:

     ```sh
     curl -s -X PUT http://127.0.0.1:30010/remote/object/call -H 'Content-Type: application/json' --data @examples/lights/red-rails.json
     ```

   - **A list of calls** (`examples/landing/`) is one request per call, in the list's order: the call with the `objectPath` of any whole request and `"generateTransaction": false` added.
   - **A message** (`examples/web-socket/`) is sent as it is written, as one text message over a WebSocket connection to `ws://127.0.0.1:30020`.

   Then record both in [`docs/remote-control.md`](../../docs/remote-control.md), in the last session or one of its own with the day and the API's version: a call as its function with its parameters, any other request and a message whole, and the answer with its white space taken out and every digit as it came. `npx vp test run tests/files/examples.test.ts` names the file of each example the record lacks. An example with a client program beside it changes with it.

4. **A picture.** Capture the View and the second it names in `captures.ts` (`taken`), look at it, and write it over the old one, in the stage's folder:

   ```sh
   npm run unreal:capture -- --view floor --time 7.9 --name docs_flames --frames 60 --resolution 1920x1080
   node --input-type=module -e "import sharp from 'sharp'; await sharp('Saved/Agent/docs_flames.png').resize(1280).webp({ quality: 88 }).toFile('../docs/src/shared/assets/captures/flames.webp')"
   ```

   - A picture beside a request is taken of a stage that was sent that request ([Show what Remote Control changed](../../AGENTS.md#engine-runs)).
   - The opening's picture (`floor-wings.webp`, the Floor at 42 s) is captured at 2560 by 1440. The landing page shows it across the whole opening with the words in its crowd, so a new one needs a dark lower quarter; the words keep 4.5:1 on it (3:1 the headline), which no check measures.
   - The opening's picture is 2560 px wide, the Views' 800, the heads' 640, all of them under 300 KB; `social-card.jpg` is the opening's, 1200 by 630.
   - Its alt text in `captures.ts` says what the new picture shows, and its `taken` the View and the second the capture was given, to the digit, where the Show plays by itself: copy both from `taken` of the capture's record (`Saved/Agent/<name>.json`); a caption that says a second says the same one, rounded at most. `view-booth.webp` and `view-stage.webp` name none, since nobody wrote theirs down: choose a second for the next one, name it, and take the View off the list in `tests/shared/model/captures.test.ts`. `rig-places.ts` places the numbers on the picture of the Rig.

5. **The whole.** `npm run build`, then `npm test`, and look at each changed page at a phone's and a desktop's width.
   - After a merge, run `npm run build` before the tests too: `npm test` builds only where `dist/pages` is missing, and `npx vp test run` never does. On an older site the built-site suites fail with `SiteNotBuilt`, naming the first file of `content/`, `examples/`, `src/` or the docs shell's `src/` that differs and this command. A change to a configuration file or an installed package alone they do not notice.
