# Updating the docs with the stage

Due with a change to the stage's API (a function, a field, a range, a default), to behaviour a page states, or to the look a picture shows, and done when no page says or shows what the stage no longer does. What it needs, in this order:

1. **A field or a function.** Say in the client's schema what it is (`description`, and `default` where the stage takes a value for a field left out); its range is read from its check. Give a new field its place in `READING_ORDER`, a new word its meaning in `value-meanings.ts` (one of the screens in `screen-meanings.ts`, a Screen generator in `screen-generator-meanings.ts`), and a new function its request in `examples/requests/` and its guide in `function-page.ts`. `npm run build` writes the reference.
2. **The pages that say it.** Search the guides for the field, the value and the behaviour (`git grep -n "<word>" -- content examples src/shared/model`), since a guide also states numbers in its prose and in `show-captures.ts`, `programmed-captures.ts` and `landing.ts`. Follow a changed step on a running stage as a reader would.
3. **An example or an answer.** With `npm run unreal:game -- --warned` running, send the example and keep what comes back. How it is sent depends on what its file holds:
   - **A whole request** (`examples/lights/`, `visuals/`, `remote-control/`, `requests/`) is the body as it is written. `requests/read-seconds.json` goes to `/remote/object/property` instead:

     ```sh
     curl -s -X PUT http://127.0.0.1:30010/remote/object/call -H 'Content-Type: application/json' --data @examples/lights/red-rails.json
     ```

   - **A list of calls** (`examples/landing/`) is one request per call, in the list's order: the call with the `objectPath` of any whole request and `"generateTransaction": false` added.
   - **A message** (`examples/web-socket/`) is sent as it is written, as one text message over a WebSocket connection to `ws://127.0.0.1:30020`.

   Then record both in [`docs/remote-control-sessions.md`](../../../../docs/remote-control-sessions.md), in the last session or one of its own with the day and the API's version: a call as its function with its parameters, any other request and a message whole, and the answer with its white space taken out and every digit as it came. `npx vp test run tests/files/examples.test.ts` names the file of each example the record lacks. An example with a client program beside it changes with it.

4. **A picture.** Its recipe (View, second, requests, size) is in [`@microeinhundert/perihelion-docs-pictures`](../../../../packages/docs-pictures/README.md), whose `npm run due` lists what a change made due and whose `npm run take -- <name>` takes it again and writes it here. Look at each on the sheet it prints, before and after:

   - Its alt text in `show-captures.ts` or `programmed-captures.ts` still says what it shows; a caption that says a second says the recipe's, rounded at most. `rig-places.ts` places the numbers on the picture of the Rig.
   - The landing page shows the opening's picture (`floor-wings`) across the whole opening with the words in its crowd, so a new one needs a dark lower quarter; the words keep 4.5:1 on it (3:1 the headline), which no check measures.

5. **The whole.** `npm test`, and look at each changed page at a phone's and a desktop's width. A change to a configuration file or an installed package alone does not make the site stale: run `npm run build` after one.
