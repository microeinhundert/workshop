---
name: remix-playbook
description: Studio's playbook for writing, reviewing or refactoring the Remix 3.2.0 web layer (remix/router, remix/routes, remix/middleware/*, remix/response/*, remix/headers) on Cloudflare Workers together with Effect 4.
---

# Remix 3 playbook (Studio)

Installed version: `remix@3.2.0`. Read the vendored [`remix`](../remix/SKILL.md) skill first, then `node_modules/remix/INDEX.md`, the guides in `node_modules/remix/guides/` and the package `.d.ts` files under `node_modules/@remix-run/*/dist/lib/`. Everything below was verified against those files; the `.d.ts` files win when a README disagrees. [ARCHITECTURE.md](../../../ARCHITECTURE.md) ("Web layer") describes how Studio composes these pieces.

## Routing

- One route map (`studioRoutes`, `src/shared/routes/studio-routes.ts`) built with `route`, `get`, `post` from `remix/routes`. A string leaf (`mcp: '/mcp'`) matches any method. Params are named (`get('/image/:draftId/:requestId')`), wildcards too (`get('/assets/*file')`); a `:param` stops at `/` **and** `.`, so a whole file name needs a wildcard (or `:name.js`); optional segments use parentheses (`post('/rpc(/)')`).
- Group leaves by controller. `createController(map, { middleware, actions })` owns only the **direct** leaves of `map`, and controller middleware is the only way to get typed action context: inside `createController`, an action object's own `middleware` is typed with `readonly AnyMiddleware[]`, so its context additions (`context.formData`, narrowed `context.auth`) are lost. Put `requireChatGptUser`/`formData()` on the controller, or register single routes with `router.map(route, action)`, which does infer action middleware.
- `router.map(studioRoutes.pages, controller)` per group; `createRouter({ defaultHandler, middleware })` sets the 404. Remix answers a wrong method with `405 Method Not Allowed: <METHOD>` and an `Allow` header, and serves `HEAD` from `GET` routes with the body stripped.
- Typed context: derive it from the middleware tuple (`createMiddleware(...)` + `MiddlewareContext<typeof tuple>`) and register it with `declare module 'remix' { interface RouterTypes { context: StudioContext } }` so `createController` defaults to it.
- The request context has no matched-route property; pass the route (`route.pattern.source`) explicitly when logs need it.
- `router.fetch` takes only the request. Per-request values that are not in the request (Worker `env`) need a router built per request, or a middleware closure over them; Studio builds the router per request (cheap: no I/O).

## Middleware (all Workers-safe; `compression()` and `staticFiles()` need Node and are not used)

- `logger({ format, log, colors: false })`: format tokens are substituted raw. A JSON template of `%method`, `%status`, `%duration` decoded with `Schema.fromJsonString` gives structured, URL-free Effect logs. Never use `%path`, `%url`, `%query` or `%referer` (privacy).
- `cop({ onDeny })`: checks only unsafe original methods; allows `Sec-Fetch-Site: same-origin|none`, otherwise compares `Origin` with the host; allows requests with neither header (server-to-server). `csrf()` needs sessions.
- `csp({ policy: ({ nonce }) => directives })`: base64 nonce, policy only on `text/html` (never on `304`). Directive keys are checked against `ContentSecurityPolicyInit` (`styleSrcAttr`, `frameAncestors`, ... exist). Read the nonce in an action with `context.get(CspNonce)` (typed `string` after `csp()`); `getCspNonce` returns `string | undefined`.
- `auth({ schemes })` + `requireAuth<Identity>({ onFailure })`: a scheme returns `null` (anonymous), `{ status: 'success', identity }` or `{ status: 'failure', code, message }`. `onFailure(context, auth)` sees `auth.error` only for scheme failures, which lets Studio map "missing" to 401 and "malformed" to 400.
- `formData({ suppressErrors: true })`: GET/HEAD and non-form bodies get an empty `FormData`; malformed bodies become empty instead of throwing (multipart limit errors still throw). Decode with `Schema.fromFormData(...)`, adding `Schema.toCodecStringTree` for numbers; repeated keys decode as arrays.
- `render({ assets, onError })`: `assets.getScriptEntry` is consulted only for client entry ids starting with `file:`; any other id is used verbatim as the module URL. Studio's `clientEntry(studioClientEntry('Gallery'), ...)` ids resolve to the versioned bundle URL. An empty `importMap: { imports: {} }` emits no import map.

## Components

- `handle.queueTask(task)` runs after commit and only in the browser; the server render never runs it. `handle.update()` throws during render and on the server, so subscriptions start in a queued task.
- A `clientEntry` keeps its instance across client navigation and receives new props; derive anything prop-dependent in the render function, not in setup.
- Client entry props must be serializable (`SerializableProps`); pass dehydrated atoms (`Hydration.DehydratedAtom[]`) and plain ids, never functions or class instances.
- Prefetch in-app links with `data-rmx-prefetch="intent"` (typed on anchors) or `prefetch(src)`; `viewport` prefetches eagerly.
- `navigate(href)` performs client navigation from code.
- Behavior that needs the host element after commit is a `createMixin` (`modal` in `src/shared/ui/modal.ts`): `handle.queueTask((node) => …)` hands the element, `{ ssr: false }` skips the server, and mixin arguments are a mutable tuple (`Types.Mutable<readonly [open: boolean]>`); type arguments are not inferred from the inner function. Mix several with `mix={[modal(open), escape]}`.
- `style` accepts typed custom properties (`style={{ '--image-width': `${width}px` }}`); CSP then needs `style-src-attr 'unsafe-inline'`.
- Styles: CSS modules (`x.module.css`, default import) with one `generateScopedName` shared by the Worker build, the browser build and Vitest (`test.css.modules.classNameStrategy: 'scoped'`; Vitest's default `stable` strategy produces different names). The browser build (`cssCodeSplit: false`) emits one stylesheet that `StudioDocument` links with the CSP nonce; server-only components reach it only when an entry imports them, so the document shell is a build entry. Vite application builds drop entry exports unless `preserveEntrySignatures: 'exports-only'` is set; the Studio entry needs its exports for hydration.
- Component context replaces drilled callbacks: a provider declares its value as the second `Handle` type parameter (`Handle<Props, Provided>`), calls `handle.context.set(value)` in setup and renders `handle.props.children`; a descendant reads `handle.context.get(Provider)`, typed through `ContextFrom`. `get` is typed non-optional but returns `undefined` outside a provider, and `set` schedules no update, so provide a stable value (programs that write atoms) and read it in the event handler. `DeletionFlow` (`deletionRequest`) is Studio's example.
- Effect's `FetchHttpClient.Fetch` reference resolves `globalThis.fetch` once per module instance, so a component test file's RPC client keeps whichever `fetch` it first sees, and per-test `vi.spyOn(globalThis, 'fetch')` spies neither reach nor observe later calls. Component tests that call RPCs use `stubStudioWorker()` (`tests/helpers/studio-worker-stub.ts`): one stub function per file, installed with `vi.stubGlobal` by `serve(answers)` at the start of every test (tests that expect no RPC included; the lint forbids setup hooks), answering each RPC tag with a typed `Exit` (a distinct Studio failure proves the request reached the stub) and recording the tags it was called with. `navigate(href)` falls back to `window.location.assign` where the Navigation API is missing (happy-dom), so spy on that to observe navigation.
- A component may be generic (`<Value,>(handle: Handle<Props<Value>>) => …`): JSX infers `Value` from the props (the `LibraryManagedAttributes` of `remix/component` unwrap `Handle`), so a render-prop such as `PageFrame`'s `content(value)` is typed without annotations. `createElement` is untyped and does not check props.
- `remix/component/test` `render(node)` needs a DOM; Studio runs those tests under `// @vitest-environment happy-dom` and drives updates with `act`.

## Responses

- `createRedirectResponse(location, { status: 303, headers })`, `context.render(node, { status, headers })`.
- `createFileResponse(file, request, options)` accepts any `FileLike` (`name`, `size`, `type`, `lastModified`, `stream()`, `arrayBuffer()`, `slice().stream()`); the type is not exported, so let it infer. `LazyFile`/`LazyContent` require `ReadableStream<Uint8Array<ArrayBuffer>>`, which R2 body streams do not satisfy without a cast. Use `etag: 'strong'` with a `digest` that returns a stored hash instead of hashing, and `lastModified: false` when no real modification time exists (otherwise `If-Modified-Since` misfires). Ranges are on by default for non-compressible types. The helper never touches `stream()` for `304`/`412`/`416`, so cancel an already opened storage stream yourself.
- Header values: `SuperHeaders` (`cacheControl: { private: true, noStore: true }`, `referrerPolicy`, `xContentTypeOptions`) and `ContentDisposition` from `remix/headers`. `remix/mime` maps types to content types but has no type-to-extension lookup; use `Mime.getExtension` from `effect/http`.
- `createHtmlResponse`/`render()` set `text/html; charset=UTF-8`; file responses use `mimeTypeToContentType` (`text/javascript; charset=utf-8`).

## Effect integration

- Actions return `Response | Promise<Response>`. Run Effect programs at that boundary only (`runStudioProgram` in `src/app/http/effect-boundary.ts`), with typed failures mapped in one exhaustive place and defects reported.
- Synchronous Remix callbacks (`logger` `log`, `render` `onError`) run Effects with the runtime's `runSync` and the request's services.
- Wrap `router.fetch` so a thrown middleware error becomes the reported 500 instead of a rejected Worker promise.
- Components never run Effects themselves: `src/shared/ui/component-atoms.ts` (`useAtom`, `useQuery`, `useState`), `load-failure.ts` (`useLoadFailure`) and `component-programs.ts` (`onEvent`, `onSubmit`, `preventDefault`, `mutate`, `navigateTo`) bind atoms and Effect programs to the `Handle`. `onEvent` wraps Remix `on`: its typed event comes from `Parameters<Parameters<typeof on<Target, Name>>[1]>[0]`, and `Target` defaults to `HTMLElement` so `'click'` type-checks without type arguments.
- A web `Response` from Remix can be extended immutably with `HttpServerResponse.raw(response)` + `setHeader` + `toWeb`.
