# Naming

## Predicates and boolean values

- The name says what holds of the argument, with a verb in the present tense first, so that a condition reads as a sentence (`if (namesFiles(linter))`):
  - `is`, `has`, `can`, `may` or `should`, and `are` or `have` where it asks about several things at once (`areSameReviewers`, `haveChanged`);
  - another verb in the third person, where it says more than `is` or `has` would: `namesFiles`, `misplacesFiles`, `holdsOnlyUnfinished`, `startsWithSlash`, `matchesGlob`.
- No other word comes first. A past tense or a participle reads as an event (`wasEnded` is `hasTimedOut`, `rejectedIn` is `isRejectedIn`), an adjective, an adverb or a preposition as a value (`sameLine` is `isSameLine`, `onlyFails` is `failsOnly`, `inScope` is `isInScope`), a noun as a thing (`listContainsNode` is `listsNode`) and the base form of a verb as a command (`holdOnOne` is `holdsOnOne`).
- A hook, which React names `use…`, says it after the `use`: `useIsNear`, not `useNear`.
- `house/predicate-name` reports a named function that the file shows to be a predicate, or to build one, and a predicate a module joins from others. Review looks for what the rule cannot see: a boolean value, a function whose result only the type checker knows, and a plural noun before the verb (`manifestsMatch`), which ends in `s` like a verb.
- Left out: an `Equivalence` (`sameTexts`), which is a relation handed to other functions; an effect that answers with a boolean, which is named as any effect is; and the key of an object that other code or a stored shape fixes.

## Data fields

- Data fields are camelCase on the domain and on every wire and storage shape the code owns: every field of a `Schema` Type (domain values, records, views, inputs, error fields), of a plain data value built from one and of the MCP tool parameters and results, RPC payloads, HTTP JSON bodies, query and route parameters, form fields, stored database records and log annotations uses one camelCase name (`apiVersion`, `unpackedSize`, `sampleRate`), so an own boundary maps no keys.
  - A field has one name on both sides; a wire never renames a field only to describe it.
  - Foreign contracts keep the names their owner defines (a third-party API's bodies such as Sentry's `trace_id` and `sample_rate`, a foreign tool's line format, `_meta` and `openai/*` keys, MCP/JSON-RPC protocol fields, OAuth and HTTP standard names, R2 `httpMetadata`, `effect/rpc` frames) and are mapped only in their adapter: `Schema.encodeKeys` appears only at such a foreign seam (`encodeKeys({ sampleRate: 'sample_rate', traceId: 'trace_id', … })` in `dynamic-sampling-context.ts` of `@microeinhundert/sentry`).
  - Variables, parameters, functions and the members of services, ports and option bags are camelCase too.

## Type parameters

- Type parameters are words too, since `eslint/id-length` rejects one-letter names outside its exceptions (`$`, `_`, `h`, `x`, `y`, `z`): the parameters of an effect are `Value`, `Failure` and `Requirements` (`<Value, Failure, Requirements>(effect: Effect.Effect<Value, Failure, Requirements>)`, as in `withFreshMetrics` of `@microeinhundert/test-kit`), and any other names the role it plays (`Item`, `Key`, `Owner`).

## Names that clash

- Modules that must export one name (every React Router route module exports `loader`) are handed out through a barrel as one named wrapper function per module (`sitemapLoader` in `apps/docs/tests/helpers/loaders/sitemap.ts`), never as `export { loader as sitemapLoader }` (`house/no-rename-alias`) or `import * as` (`import/no-namespace`): the wrapper is a function with a name of its own, not an alias. The docs shell keeps them because its consumers test a route's loader in process, which includes answers (the Markdown route's 404 for any path) that the built site's static files and `builtSiteLayer` cannot reach; the routes' served output is covered over HTTP by the built-site tests.
- A wrapper of a kit component whose natural name clashes with the kit's own keeps its module's head and adds a word for its role, which `house/component-name-prefix` says in its message.
