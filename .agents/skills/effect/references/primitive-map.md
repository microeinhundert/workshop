# Primitive map: where to look before hand-writing

A map from the task a piece of code performs to the modules of the installed Effect packages that may already do it. Use it before writing a helper, a loop or a re-implementation, and when reviewing one, as the `effect-auditor` does. It points; it is not evidence. The authority is the installed source and documentation, which the search procedure below reads.

Installed: `effect@4.2.2`, `@effect/ui`, `@effect/ui-kit`, `@effect/vitest@4.2.2`, `@effect/platform-node@4.2.2` (with `@effect/platform-node-shared`) and `@effect/ai-anthropic@4.2.2`.

## Reading the map

Each task lists, after "Modules to check", its module specifiers, one backticked specifier per module. A specifier `<package>/<Path>` is the source file `node_modules/<package>/src/<Path>.ts` (or `node_modules/<package>/src/<Path>/index.ts` for a subpath such as `effect/http`), and the package's `exports` map in its `package.json` admits it (`./*`, or the subpath itself). A bare package name is its `src/index.ts`. "Where" holds the directories that carry the documentation and the neighbouring modules. The `primitive-map` Check of `@microeinhundert/repository-checks` (`packages/repository-checks/src/features/agents/lib/primitive-map-constructor.ts`) checks every specifier and every `node_modules/` path of this file against the installed packages, and that every command in its fenced blocks is a single read-only `grep`, `find` or `sed -n`.

- **Arrays, records, maps, sets, iterables, sorting, grouping, deduplication**
  - Modules to check: `effect/Array`, `effect/Record`, `effect/Iterable`, `effect/Chunk`, `effect/HashMap`, `effect/HashSet`, `effect/MutableHashMap`, `effect/MutableHashSet`, `effect/MutableList`, `effect/Trie`, `effect/Graph`
  - Where: `node_modules/effect/src/`
- **Strings, numbers, comparing and ordering values**
  - Modules to check: `effect/String`, `effect/Number`, `effect/BigInt`, `effect/BigDecimal`, `effect/Boolean`, `effect/Order`, `effect/Ordering`, `effect/Equivalence`, `effect/Equal`, `effect/Hash`, `effect/Combiner`, `effect/Reducer`, `effect/RegExp`, `effect/SemVer`
  - Where: `node_modules/effect/src/`
- **Byte sizes: limits, file sizes, read lengths, size labels, configured sizes**
  - Modules to check: `effect/ByteSize`, `effect/Schema`, `effect/FileSystem`
  - Where: `node_modules/effect/src/ByteSize.ts`
- **Optional values, absence, type guards and refinements, fallible pure results**
  - Modules to check: `effect/Option`, `effect/UndefinedOr`, `effect/Predicate`, `effect/Result`, `effect/Filter`, `effect/Function`
  - Where: `node_modules/effect/ai-docs/src/10_predicate`
  - Gotcha: `filterMap` and every helper that takes a `Filter` (`Array.filterMap`, `Array.partition`, `Record.filterMap`, `Stream.filterMap`, `Effect.filterMap`, ...) want a function returning a `Result` (`Result.succeed(value)` keeps, `Result.failVoid` drops), not an `Option` as in Effect 3.
    - An `Option` there is TS2345, and where a cast, an `any` or a file outside the type check lets one through, it reads as no success and raises no error: the helpers that keep a value on `Result.isSuccess` (`Array`, `Chunk`, `Iterable`, `Record`, `HashMap`, `Trie` and `Option.filterMap`, `Effect.filterMap`, `Stream.filterMap`) drop every element (`Array.filterMap(['a'], Option.some)` returns `[]`), while those that drop on `Result.isFailure` (`Channel.filterMap`, `Effect.filterMapOrElse`, `Effect.filterMapOrFail`) pass `undefined` on as the value; `house/no-option-in-filter-map` reports a filter the syntax shows returning an `Option`.
    - For a lookup that already returns an `Option`, write `Array.filterMap(items, Filter.fromPredicateOption(lookup))`, or `Array.getSomes(Array.map(items, lookup))`, or return `Result.fromOption(lookup(item), Function.constVoid)` from the callback.
    - Only the `filterMap` of `effect/cli` (`Argument`, `Flag`, `Param`) takes an `Option`.
    - The playbook's "v3 to v4 pitfalls" (`SKILL.md`) has more on the conversion.
- **Branching on a value or a tag**
  - Modules to check: `effect/Match`, `effect/Predicate`
  - Where: `node_modules/effect/src/Match.ts`
- **Data and struct helpers, tagged data, immutable updates, lenses**
  - Modules to check: `effect/Data`, `effect/Struct`, `effect/Tuple`, `effect/Brand`, `effect/Newtype`, `effect/Optic`, `effect/Types`
  - Where: `node_modules/effect/src/`
- **Dates, time zones, durations, the clock, retries, repetition, cron**
  - Modules to check: `effect/DateTime`, `effect/Duration`, `effect/Clock`, `effect/Schedule`, `effect/Cron`, `effect/Effect`
  - Where: `node_modules/effect/ai-docs/src/06_schedule`, `node_modules/effect/ai-docs/src/07_datetime`
- **Pseudo-randomness, structural hashing, consistent hashing; ids (secure randomness, UUID check)**
  - Modules to check: `effect/Random`, `effect/Hash`, `effect/HashRing`, `effect/crypto/SecureRandom`, `effect/Schema`
  - Where: `node_modules/effect/src/Random.ts`, `node_modules/effect/src/crypto/SecureRandom.ts`
- **Forking, joining, racing, interrupting, concurrency limits, timeouts**
  - Modules to check: `effect/Effect`, `effect/Fiber`, `effect/FiberHandle`, `effect/FiberSet`, `effect/FiberMap`, `effect/Scheduler`, `effect/Semaphore`, `effect/PartitionedSemaphore`, `effect/Latch`, `effect/Deferred`
  - Where: `node_modules/effect/ai-docs/src/01_effect`
- **Queues, broadcast, single flight, caching, pooling**
  - Modules to check: `effect/Queue`, `effect/PubSub`, `effect/Effect`, `effect/Cache`, `effect/ScopedCache`, `effect/Pool`, `effect/Resource`, `effect/RcRef`, `effect/RcMap`
  - Where: `node_modules/effect/ai-docs/src/01_effect/07_pubsub`
- **Resources, scopes, layers, runtimes, running a program**
  - Modules to check: `effect/Scope`, `effect/Layer`, `effect/LayerMap`, `effect/LayerRef`, `effect/ManagedRuntime`, `effect/Runtime`, `effect/ScopedRef`, `effect/Context`, `effect/Effect`
  - Where: `node_modules/effect/ai-docs/src/01_effect/05_resources`, `node_modules/effect/ai-docs/src/04_integration`
- **Mutable state, shared state, observable state, transactions**
  - Modules to check: `effect/Ref`, `effect/SynchronizedRef`, `effect/SubscriptionRef`, `effect/MutableRef`, `effect/TxRef`, `effect/TxHashMap`, `effect/TxQueue`, `effect/TxSemaphore`
  - Where: `node_modules/effect/src/`
- **Requests, batching, deduplication of lookups**
  - Modules to check: `effect/Request`, `effect/RequestResolver`, `effect/Cache`
  - Where: `node_modules/effect/ai-docs/src/05_batching`
- **Streams, sinks, channels, pulling, take**
  - Modules to check: `effect/Stream`, `effect/Sink`, `effect/Channel`, `effect/Pull`, `effect/Take`, `effect/ChannelSchema`
  - Where: `node_modules/effect/ai-docs/src/03_stream`
- **Errors, causes, exits, error reporting**
  - Modules to check: `effect/Cause`, `effect/Exit`, `effect/Effect`, `effect/ErrorReporter`, `effect/PlatformError`
  - Where: `node_modules/effect/ai-docs/src/01_effect/04_errors`
- **Configuration, environment, secrets**
  - Modules to check: `effect/Config`, `effect/ConfigProvider`, `effect/Redacted`, `effect/Redactable`
  - Where: `node_modules/effect/src/Config.ts`
- **Schema, validation, codecs, JSON text, brands, transformations, JSON Schema**
  - Modules to check: `effect/Schema`, `effect/SchemaGetter`, `effect/SchemaTransformation`, `effect/SchemaIssue`, `effect/SchemaParser`, `effect/SchemaAST`, `effect/SchemaRepresentation`, `effect/JsonSchema`, `effect/JsonPatch`, `effect/JsonPointer`, `effect/schema/Model`, `effect/Arbitrary`, `effect/StandardSchema`
  - Where: `node_modules/effect/ai-docs/src/01_effect/02_schema`
- **Text formats and encodings: base64, hex, CSV, NDJSON, SSE, JSON5, YAML, TOML, JSONC, INI, tar, zip**
  - Modules to check: `effect/encoding`, `effect/encoding/Base64`, `effect/encoding/Base64Url`, `effect/encoding/Hex`, `effect/encoding/Csv`, `effect/encoding/Ndjson`, `effect/encoding/Sse`, `effect/encoding/Yaml`, `effect/encoding/Toml`, `effect/encoding/Json5`, `effect/encoding/Xml`, `effect/encoding/Jsonc`, `effect/encoding/Ini`, `effect/encoding/Tar`, `effect/encoding/Zip`
  - Where: `node_modules/effect/src/encoding`
- **Cryptography: digests, MACs, ciphers, signatures, passwords, secure randomness**
  - Modules to check: `effect/crypto`, `effect/crypto/Digest`, `effect/crypto/Mac`, `effect/crypto/Aead`, `effect/crypto/Cipher`, `effect/crypto/Signature`, `effect/crypto/Password`, `effect/crypto/SecureRandom`, `effect/crypto/Kdf`, `effect/crypto/WebCrypto`
  - Where: `node_modules/effect/src/crypto`
- **Tokens and keys: JWT, JWS, JWE, JWK**
  - Modules to check: `effect/jose`, `effect/jose/Jwt`, `effect/jose/Jws`, `effect/jose/Jwk`, `effect/jose/Jwks`
  - Where: `node_modules/effect/src/jose`
- **HTTP client and server: requests, responses, headers, cookies, URLs, multipart**
  - Modules to check: `effect/http`, `effect/http/HttpClient`, `effect/http/HttpClientRequest`, `effect/http/HttpClientResponse`, `effect/http/HttpRouter`, `effect/http/HttpServerRequest`, `effect/http/HttpServerResponse`, `effect/http/HttpEffect`, `effect/http/HttpMiddleware`, `effect/http/Headers`, `effect/http/Cookies`, `effect/http/UrlParams`, `effect/http/Url`, `effect/http/Multipart`, `effect/http/HttpBody`, `effect/http/HttpIncomingMessage`, `effect/http/HttpStatus`, `effect/http/HttpMethod`, `effect/http/Mime`, `effect/http/Etag`, `effect/http/FetchHttpClient`
  - Where: `node_modules/effect/ai-docs/src/50_http-client`, `node_modules/effect/ai-docs/src/51_http-server`
- **Typed HTTP APIs, OpenAPI, Swagger**
  - Modules to check: `effect/http-api`, `effect/http-api/HttpApi`, `effect/http-api/HttpApiBuilder`, `effect/http-api/HttpApiClient`, `effect/http-api/HttpApiEndpoint`, `effect/http-api/HttpApiGroup`, `effect/http-api/OpenApi`, `effect/http-api/HttpApiSwagger`, `effect/http-api/HttpApiScalar`
  - Where: `node_modules/effect/src/http-api`
- **RPC: procedures, clients, servers, serialization, middleware, tests**
  - Modules to check: `effect/rpc`, `effect/rpc/Rpc`, `effect/rpc/RpcGroup`, `effect/rpc/RpcClient`, `effect/rpc/RpcServer`, `effect/rpc/RpcSerialization`, `effect/rpc/RpcMiddleware`, `effect/rpc/RpcTest`, `effect/rpc/RpcSchema`
  - Where: `node_modules/effect/src/rpc`
- **Reactive state, atoms, cache invalidation by key**
  - Modules to check: `effect/reactivity`, `effect/reactivity/Reactivity`, `effect/reactivity/Atom`, `effect/reactivity/AtomRegistry`, `effect/reactivity/AtomRpc`, `effect/reactivity/AtomHttpApi`, `effect/reactivity/AsyncResult`, `effect/reactivity/Hydration`
  - Where: `node_modules/effect/src/reactivity`
- **AI: language models, tools, chat, MCP servers and clients**
  - Modules to check: `effect/ai`, `effect/ai/LanguageModel`, `effect/ai/Tool`, `effect/ai/Toolkit`, `effect/ai/Chat`, `effect/ai/McpServer`, `effect/ai/McpClient`, `effect/ai/McpSchema`, `effect/ai/McpTest`, `effect/ai/Prompt`, `effect/ai/Response`, `@effect/ai-anthropic`
  - Where: `node_modules/effect/ai-docs/src/71_ai`
- **SQL: clients, statements, schemas, resolvers, migrations**
  - Modules to check: `effect/sql`, `effect/sql/SqlClient`, `effect/sql/Statement`, `effect/sql/SqlSchema`, `effect/sql/SqlResolver`, `effect/sql/SqlModel`, `effect/sql/Migrator`, `effect/sql/SqlError`
  - Where: `node_modules/effect/ai-docs/src/40_sql`
- **Command line: commands, flags, arguments, prompts**
  - Modules to check: `effect/cli`, `effect/cli/Command`, `effect/cli/Flag`, `effect/cli/Argument`, `effect/cli/Prompt`, `effect/cli/CliError`, `effect/cli/GlobalFlag`, `effect/cli/HelpDoc`, `effect/cli/CommandSpec` (a command's flags and arguments as data)
  - Where: `node_modules/effect/ai-docs/src/70_cli`
  - A rule across several flags or arguments is `Command.validate`, which runs before the handler, not a check inside it.
- **Persistence, rate limiting, circuit breaking, key-value stores**
  - Modules to check: `effect/persistence`, `effect/persistence/KeyValueStore`, `effect/persistence/RateLimiter`, `effect/persistence/CircuitBreaker`, `effect/persistence/PersistedCache`, `effect/persistence/PersistedQueue`
  - Where: `node_modules/effect/src/persistence`
- **Logging, tracing, metrics, OTLP export**
  - Modules to check: `effect/Logger`, `effect/LogLevel`, `effect/Console`, `effect/Tracer`, `effect/Metric`, `effect/References`, `effect/observability`, `effect/observability/Otlp`, `effect/observability/OtlpTracer`, `effect/observability/OtlpLogger`, `effect/observability/OtlpMetrics`, `effect/observability/PrometheusMetrics`
  - Where: `node_modules/effect/ai-docs/src/08_observability`
- **Files, paths, child processes, terminals, standard streams, sockets, workers**
  - Modules to check: `effect/FileSystem`, `effect/Path`, `effect/Glob`, `effect/Stdio`, `effect/Terminal`, `effect/process`, `effect/process/ChildProcess`, `effect/process/ChildProcessSpawner`, `effect/socket`, `effect/workers`, `effect/net`
  - Where: `node_modules/effect/ai-docs/src/60_child-process`
  - Walk a folder with `filesBelow(folder, isWalked)` of `@microeinhundert/effect-kit`, and list one with the type of each entry with its `folderEntries(folder)` (`packages/effect-kit/src/shared/lib/folder-walk.ts`), never with `readDirectory` plus `stat` per entry: `stat` follows a symbolic link, so it fails on a dangling link, leaves the folder through a link and loops on a link to an ancestor, while an entry's type is the link's own. The platform's `readDirectoryEntries` may type an entry `'Unknown'`, which `folderEntries` resolves with one `lstat`; `house/no-untyped-folder-walk` reports both raw forms. `readLink` is for reading where a link points.
  - `FileSystem.make` derives six methods from the core ones: `glob` reads `readDirectoryEntries` (with `stat` and `readLink`), `exists` reads `access`, `readFileString` reads `readFile`, `stream` and `sink` read `open`, and `writeFileString` reads `writeFile`. A spread `FileSystem` (`{ ...fileSystem, readDirectoryEntries }`) keeps the derived methods on the original implementation, so they never see an overridden core method; `FileSystem.make({ ...fileSystem, readDirectoryEntries })` builds all six again over it, and so discards the original's own override of a derived method (a scripted `readFileString` failure). Rebuild only the derived methods that read the core method you override, and keep the rest a spread: `{ ...fileSystem, glob: FileSystem.make({ ...fileSystem, readDirectoryEntries }).glob, readDirectoryEntries }` (`listingUnknown` in `packages/test-kit/src/shared/lib/listing-unknown.ts`); an override of a derived method itself stays a spread or is applied after `make`.
    - In a test, `overridingFileSystem(fileSystem, { readFile })` of `@microeinhundert/test-kit` does the rebuilding for any core method (`packages/test-kit/src/shared/lib/overriding-file-system.ts`); `house/no-stale-file-system-stand-in` reports a spread that leaves a derived method behind, a derived method given to `FileSystem.make`, and a `FileSystem.make` over a spread that replaces only methods no derived one reads (`remove`, `rename`), which builds again what the spread holds.
- **Node.js implementations of those services**
  - Modules to check: `@effect/platform-node`, `@effect/platform-node/NodeServices`, `@effect/platform-node/NodeRuntime`, `@effect/platform-node/NodeFileSystem`, `@effect/platform-node/NodePath`, `@effect/platform-node/NodeChildProcessSpawner`, `@effect/platform-node/NodeHttpClient`, `@effect/platform-node/NodeHttpServer`, `@effect/platform-node/NodeStdio`, `@effect/platform-node/NodeTerminal`, `@effect/platform-node-shared`
  - Where: `node_modules/@effect/platform-node/AGENTS.md`, `node_modules/@effect/platform-node/src`
- **Tests: effects, layers, property tests, the test clock, the test console**
  - Modules to check: `@effect/vitest`, `@effect/vitest/utils`, `effect/testing`, `effect/testing/TestClock`, `effect/testing/TestConsole`, `effect/testing/TestSchema`, `effect/Arbitrary`
  - Where: `node_modules/@effect/vitest/AGENTS.md`, `node_modules/effect/ai-docs/src/09_testing`
- **Workflows, clusters, event logs, GraphQL, devtools**
  - Modules to check: `effect/workflow`, `effect/cluster`, `effect/eventlog`, `effect/graphql`, `effect/devtools`, `effect/protobuf`, `effect/chat`
  - Where: `node_modules/effect/ai-docs/src/80_cluster`, `node_modules/effect/ai-docs/src/52_graphql`
- **UI components, state, queries, commands, mounts, subscriptions**
  - Modules to check: `@effect/ui`, `@effect/ui/Component`, `@effect/ui/Command`, `@effect/ui/Query`, `@effect/ui/Mount`, `@effect/ui/Subscription`, `@effect/ui/Feature`, `@effect/ui/Renderer`, `@effect/ui/MessageLog`, `@effect/ui/UiSchema`, `@effect/ui/UiStruct`
  - Where: `node_modules/@effect/ui/AGENTS.md`, `node_modules/@effect/ui/ai-docs/src/10_ui`
- **UI routing, document head, forms and validation, views, view transitions**
  - Modules to check: `@effect/ui/Router`, `@effect/ui/Route`, `@effect/ui/Head`, `@effect/ui/Validation`, `@effect/ui/View`, `@effect/ui/html/BrowserRouter`, `@effect/ui/html/HtmlHead`
  - Where: `node_modules/@effect/ui/ai-docs/src/10_ui`
- **UI in the browser or on the server: elements, hydration, SSR, files, images, keyboard, canvas, markdown**
  - Modules to check: `@effect/ui/html`, `@effect/ui/html/Html`, `@effect/ui/html/HtmlHydrate`, `@effect/ui/html/HtmlServer`, `@effect/ui/html/HtmlServerHttp`, `@effect/ui/html/HtmlServerVite`, `@effect/ui/html/HtmlCommand`, `@effect/ui/html/HtmlSubscription`, `@effect/ui/html/HtmlScheduler`, `@effect/ui/html/HtmlFiles`, `@effect/ui/html/HtmlImages`, `@effect/ui/html/HtmlKeyboard`, `@effect/ui/html/Canvas`, `@effect/ui/html/BrowserHost`, `@effect/ui/html/Markdown`, `@effect/ui/html/MarkdownParser`, `@effect/ui/html/MarkdownVite`
  - Where: `node_modules/@effect/ui/src/html`
- **UI tests: scenes, locators, plays, stories, test hosts and queries**
  - Modules to check: `@effect/ui/testing`, `@effect/ui/testing/Case`, `@effect/ui/testing/Locator`, `@effect/ui/testing/Play`, `@effect/ui/testing/Scene`, `@effect/ui/testing/Steps`, `@effect/ui/testing/Story`, `@effect/ui/testing/TestHost`, `@effect/ui/testing/TestQuery`, `@effect/ui/html/testing`, `@effect/ui/html/testing/BrowserCase`, `@effect/ui/html/testing/HtmlLocator`, `@effect/ui/html/testing/HtmlPlay`, `@effect/ui/html/testing/HtmlScene`, `@effect/ui/html/testing/Ssr`, `@effect/ui/html/testing/TestAnimationFrames`, `@effect/ui/html/testing/TestFiles`, `@effect/ui/html/testing/TestGlobalEvents`, `@effect/ui/html/testing/TestImages`, `@effect/ui/html/testing/TestMediaQueries`
  - Where: `node_modules/@effect/ui/src/testing`, `node_modules/@effect/ui/src/html/testing`
- **UI kit: disclosure and overlays (accordion, collapsible, dialog, drawer, popover, tooltip, preview card, toast)**
  - Modules to check: `@effect/ui-kit/Accordion`, `@effect/ui-kit/AlertDialog`, `@effect/ui-kit/Collapsible`, `@effect/ui-kit/Dialog`, `@effect/ui-kit/Drawer`, `@effect/ui-kit/Popover`, `@effect/ui-kit/PreviewCard`, `@effect/ui-kit/Toast`, `@effect/ui-kit/Tooltip`, `@effect/ui-kit/Dismissal`, `@effect/ui-kit/Positioning`
  - Where: `node_modules/@effect/ui-kit/AGENTS.md`, `node_modules/@effect/ui-kit/src`
- **UI kit: menus, navigation, tabs, toolbars**
  - Modules to check: `@effect/ui-kit/Menu`, `@effect/ui-kit/Menubar`, `@effect/ui-kit/ContextMenu`, `@effect/ui-kit/NavigationMenu`, `@effect/ui-kit/NavigationLinks`, `@effect/ui-kit/Tabs`, `@effect/ui-kit/Toolbar`, `@effect/ui-kit/ListNavigation`, `@effect/ui-kit/Typeahead`
  - Where: `node_modules/@effect/ui-kit/src`
- **UI kit: form controls (field, input, select, combobox, checkbox, radio, switch, slider, date and number fields)**
  - Modules to check: `@effect/ui-kit/Form`, `@effect/ui-kit/Field`, `@effect/ui-kit/Fieldset`, `@effect/ui-kit/Input`, `@effect/ui-kit/Autocomplete`, `@effect/ui-kit/Combobox`, `@effect/ui-kit/Select`, `@effect/ui-kit/Checkbox`, `@effect/ui-kit/CheckboxGroup`, `@effect/ui-kit/RadioGroup`, `@effect/ui-kit/Switch`, `@effect/ui-kit/Toggle`, `@effect/ui-kit/ToggleGroup`, `@effect/ui-kit/Slider`, `@effect/ui-kit/NumberField`, `@effect/ui-kit/OTPField`, `@effect/ui-kit/DateField`, `@effect/ui-kit/DatePicker`, `@effect/ui-kit/Calendar`, `@effect/ui-kit/RangeCalendar`, `@effect/ui-kit/FileDrop`
  - Where: `node_modules/@effect/ui-kit/src`
- **UI kit: display and layout (avatar, meter, progress, separator, scroll area, lists, direction, keyboard)**
  - Modules to check: `@effect/ui-kit/Avatar`, `@effect/ui-kit/Meter`, `@effect/ui-kit/Progress`, `@effect/ui-kit/Separator`, `@effect/ui-kit/ScrollArea`, `@effect/ui-kit/SortableList`, `@effect/ui-kit/VirtualList`, `@effect/ui-kit/DirectionProvider`, `@effect/ui-kit/VirtualKeyboard`, `@effect/ui-kit/Button`, `@effect/ui-kit`
  - Where: `node_modules/@effect/ui-kit/ai-docs/src/10_ui`

## Search procedure

Search before concluding that no primitive exists, in this order: Effect core (`effect/<Module>`), then the first-party subpaths of `effect` (`effect/http`, `effect/rpc`, `effect/sql`, `effect/testing`, ...), then Effect UI (`@effect/ui`, `@effect/ui-kit`), then the Node.js platform (`@effect/platform-node`). Read the internal implementation (`node_modules/effect/src/internal/`) only to settle what a primitive does when its comment is silent. All commands run from the repository root and only read.

1. Find the task above and open its modules. List what a module exports:

   ```sh
   grep -n "^export" node_modules/effect/src/Array.ts
   ```

2. List the subpaths a package exposes, and the modules a subpath holds:

   ```sh
   grep -n '"\./' node_modules/effect/package.json
   grep -n '"\./' node_modules/@effect/ui/package.json
   find node_modules/effect/src/http node_modules/@effect/ui-kit/src -maxdepth 1 -name '*.ts'
   ```

   The grep also prints the `sideEffects` entries and the `null` keys such as `./internal/*`, which are not subpaths; skip them. Where `node` is allowed, `node --input-type=module -e 'import manifest from "effect/package.json" with { type: "json" }; console.log(Object.keys(manifest.exports));'` prints the keys alone. The `effect-auditor` has no shell and reads the same with Grep, Glob and Read.

3. Search the guides and the agent notes by keyword; the guides are annotated example files, one folder per topic:

   ```sh
   grep -rn -i "<keyword>" node_modules/effect/AGENTS.md node_modules/effect/ai-docs/src
   grep -rn -i "<keyword>" node_modules/@effect/ui/AGENTS.md node_modules/@effect/ui/ai-docs
   grep -rn -i "<keyword>" node_modules/@effect/ui-kit/AGENTS.md node_modules/@effect/ui-kit/ai-docs
   grep -rn -i "<keyword>" node_modules/@effect/vitest/AGENTS.md node_modules/@effect/platform-node/AGENTS.md
   ```

4. Search the JSDoc of the source by keyword, and list the files that mention it, with a synonym or two (the module may name the task differently than the code does):

   ```sh
   grep -rn -i "<keyword>" node_modules/effect/src --include=*.ts -l
   grep -rn -i "<keyword>" node_modules/@effect/ui/src node_modules/@effect/ui-kit/src --include=*.ts -l
   ```

5. Read the export's comment ("When to use", "Details", "Gotchas") before judging that it replaces the hand-written code: it must cover the code's behaviour, including its failures and its concurrency.

A finding that a primitive replaces hand-written code names the module and the export it found (the path and the export name). A search that finds nothing names the modules it checked.
