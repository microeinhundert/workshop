# Naming

## Data fields

- Data fields are camelCase on the domain and on every wire and storage shape the code owns: every field of a `Schema` Type (domain values, records, views, inputs, error fields), of a plain data value built from one (a storage `Page`, a link context) and of the MCP tool parameters and results, RPC payloads, HTTP JSON bodies, query and route parameters, form fields, stored database records and log annotations uses one camelCase name (`draftId`, `requestId`, `submittedPrompt`, `imageNumber`, `hasPerson`), so an own boundary maps no keys.
  - A field has one name on both sides; a wire never renames a field only to describe it.
  - Foreign contracts keep the names their owner defines (a third-party API's bodies such as `polling_url` and `aspect_ratio`, a foreign tool's line format, `_meta` and `openai/*` keys, MCP/JSON-RPC protocol fields, OAuth and HTTP standard names, R2 `httpMetadata`, `effect/rpc` frames) and are mapped only in their adapter: `Schema.encodeKeys` appears only at such a foreign seam (`encodeKeys({ providerId: 'id', pollingUrl: 'polling_url' })` in an adapter).
  - Variables, parameters, functions and the members of services, ports and option bags are camelCase too.

## Type parameters

- Type parameters are words too, since `eslint/id-length` rejects one-letter names outside its exceptions (`$`, `_`, `h`, `x`, `y`, `z`): the parameters of an effect are `Value`, `Failure` and `Requirements` (`<Value, Failure, Requirements>(effect: Effect.Effect<Value, Failure, Requirements>)`, as in `withFreshMetrics` of `@microeinhundert/test-kit`), and any other names the role it plays (`Item`, `Key`, `Owner`).

## Names that clash

- Modules that must export one name (every React Router route module exports `loader`) are handed out through a barrel as one named wrapper function per module (`sitemapLoader` in `apps/docs/tests/helpers/loaders/sitemap.ts`), never as `export { loader as sitemapLoader }` (`house/no-rename-alias`) or `import * as` (`import/no-namespace`): the wrapper is a function with a name of its own, not an alias. The docs shell keeps them because its consumers test a route's loader in process, which includes answers (the Markdown route's 404 for any path) that the built site's static files and `builtSiteLayer` cannot reach; the routes' served output is covered over HTTP by the built-site tests.
- A wrapper of a kit component whose natural name clashes with the kit's own keeps its module's head and adds a word for its role (`SelectControl` in `select.ts`, `ButtonLink`), which `house/component-name-prefix` says in its message.
