# Updating the docs with the stage

The project's rule is that [the docs follow the stage](../../../../docs/agents/gates.md). What a change needs, in this order:

1. **A field or a function.** Say in the client's schema what it is (`description`, and `default` where the stage takes a value for a field left out); its range is read from its check. Give a new field its place in `READING_ORDER`, a new word its meaning in `value-meanings.ts` (one of the screens in `screen-meanings.ts`, a generator in `generator-meanings.ts`), and a new function its request in `examples/requests/` and its guide in `function-page.ts`. `npm run build` writes the reference.
2. **The pages that say it.** Search the guides for the field, the value and the behaviour (`git grep -n "<word>" -- content examples src/shared/model`), since a guide also states numbers in its prose and in `captures.ts` and `landing.ts`. Follow a changed step on a running stage as a reader would.
3. **An example or an answer.** With `npm run unreal:game -- --warned` running, send the example and keep what comes back. How it is sent depends on what its file holds:
   - **A whole request** (`examples/lights/`, `visuals/`, `remote-control/`, `requests/`) is the body as it is written. `requests/read-seconds.json` goes to `/remote/object/property` instead:

     ```sh
     curl -s -X PUT http://127.0.0.1:30010/remote/object/call -H 'Content-Type: application/json' --data @examples/lights/red-rails.json
     ```

   - **A list of calls** (`examples/landing/`) is one request per call, in the list's order: the call with the `objectPath` of any whole request and `"generateTransaction": false` added.
   - **A message** (`examples/web-socket/`) is sent as it is written, as one text message over a WebSocket connection to `ws://127.0.0.1:30020`.

   Then record both in [`docs/remote-control.md`](../../../../docs/remote-control.md), in the last session or one of its own with the day and the API's version: a call as its function with its parameters, any other request and a message whole, and the answer with its white space taken out and every digit as it came. `npx vp test run tests/files/examples.test.ts` names the file of each example the record lacks. An example with a client program beside it changes with it.

4. **A picture.** Capture the View and the second it names in `captures.ts` (`taken`), look at it, and write it over the old one, in the stage's folder:

   ```sh
   npm run unreal:capture -- --view floor --time 7.9 --name docs_flames --frames 60 --resolution 1920x1080
   node --input-type=module -e "import sharp from 'sharp'; await sharp('Saved/Agent/docs_flames.png').resize(1280).webp({ quality: 88 }).toFile('../docs/src/shared/assets/captures/flames.webp')"
   ```

   - A picture beside a request is taken of a stage that was sent that request ([Show what Remote Control changed](../../../../docs/agents/captures.md)).
   - The opening's picture (`floor-wings.webp`, the Floor at 42 s) is captured at 2560 by 1440. The landing page shows it across the whole opening with the words in its crowd, so a new one needs a dark lower quarter; the words keep 4.5:1 on it (3:1 the headline), which no check measures.
   - The opening's picture is 2560 px wide, the Views' 800, the heads' 640, all of them under 300 KB; `social-card.jpg` is the opening's, 1200 by 630.
   - Its alt text in `captures.ts` says what the new picture shows, and its `taken` the View and the second the capture was given, to the digit, where the Show plays by itself: copy both from `taken` of the capture's record (`Saved/Agent/<name>.json`); a caption that says a second says the same one, rounded at most. `rig-places.ts` places the numbers on the picture of the Rig.

5. **The whole.** `npm test`, and look at each changed page at a phone's and a desktop's width.
   - `npm test` builds the site first where it is missing or a file of `content/`, `examples/`, `src/` or the docs shell's `src/` changed since the build; `npx vp test run` never does. On an older site the built-site suites then fail with `SiteNotBuilt`, naming the first file that differs and the command that builds it.
   - A change to a configuration file or an installed package alone neither notices: run `npm run build` after one.
