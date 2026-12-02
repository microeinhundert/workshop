# Browser references

`npm run browser-tests -- capture` (in `projects/studio/apps/browser-tests/`, see its README) writes this folder and `verify` holds the Site to it:

- `screenshots/<state>/`: the screenshot of every page of the state at every capture width.
- `performance/budget/`: the budget, in `bundle.json` the gzipped totals of all scripts (`jsGzipBytes`) and all stylesheets (`cssGzipBytes`) a page loads, and in `states/<state>.json` the Web Vitals of every page load and interaction of the state, one file per state so that two branches that capture different states merge without a conflict.
- `performance/bundle-modules.json`: the size of every module of the browser bundle, by its path below `node_modules/` or relative to the Site: the length of the final code of the chunks, tree-shaken and minified, that their source maps trace to it. It is no budget: `verify` compares with it to list the modules that grew.

## Budget policy

The bundle totals are exact, with no allowance: they are what the last capture measured, so a change that adds one byte to the scripts fails `verify`. An allowance would let small growths add up unnoticed, and `verify` names the modules that grew, which makes an exact budget cheap to act on.

When the scripts or stylesheets are over their budget:

1. Read the lines `verify` prints under "Modules that grew since the capture": the modules that grew, the largest growth first.
2. Take the growth back where it is not needed: a module the browser does not need stays out of the bundle (the Site's `BROWSER_KEPT_OUT` in `tooling/vite/browser-bundle.ts` fails the build of the pages and of the MCP Apps widget when one is in it, as `effect/ByteSize` is), and a table nothing reads is dropped once its constructor is free of side effects (`PURE_CONSTRUCTORS` of `@microeinhundert/studio-vite-plugins`). `npm run browser-tests -- bundle-leftovers` lists the top-level statements the bundle keeps while nothing reads them, each by its module: the calls the bundler could not prove free of side effects are the candidates.
3. Where the growth is intended, recapture with `capture --bundle-only` in a commit of its own whose message names the modules that grew, by how much and why.

A change that shrinks the bundle recaptures too, so the budget follows the bundle down and the next growth is measured from there.

A change to the scripts or stylesheets alone recaptures with `capture --bundle-only`: it writes the measured totals to `performance/budget/bundle.json` and `performance/bundle-modules.json`, and leaves the screenshots and the budget of every state as they are, so the timings of an earlier capture on a quiet machine stay. `capture --state <state>` also rewrites that state's screenshots and timings, measured on the machine at hand; it is for a change to what a state looks like or how fast it loads.
