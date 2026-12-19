# Effect community sources (annotated)

This bibliography was compiled on 2026-11-18, for `effect@4.1.4` (the date stamp of the survey; the repository's installed Effect is 4.2.1, and the Effect versions listed below are those the surveyed repositories declare). Context for dating the sources:

- Effect 4.0 shipped stable on 30 Sep 2026, and 4.1 on 20 Oct 2026.
- The current repo is `Effect-TS/effect`. `Effect-TS/effect-smol`, the v4 beta repo, has been stale since Jul 2026.

Ratings: **A** means copy freely after translating names. **B** is good for concepts but has stale names. **C/D** are historical only.

Patterns distilled from these sources are in [community-patterns.md](community-patterns.md).

## Codebases

- **[danieljvdm/effect-cf](https://github.com/danieljvdm/effect-cf)**
  - Effect: ^4.1.0
  - Good for: **Best Workers reference**: `Worker.make` / `makeFetchHandler`, env as `ConfigProvider` + `WorkerEnvironment` service, one service per binding with typed binding errors, `WorkerContext.waitUntil`, client-abort interruption, `scopeTransferToStream`, `CloudflareOtlp` / `CloudflareTracer`, `Vitest` helpers over `cloudflare:test`
  - Key files: `packages/effect-cf/src/{Worker,R2,Binding,Vitest}.ts`, `src/internal/{Runtime,WorkerContext}.ts`
  - Rating: A (active Oct 2026, v0.59)
- **[alchemy-run/alchemy](https://github.com/alchemy-run/alchemy) (v2)**
  - Effect: ^4.1.0
  - Good for: Most careful Workers lifetime handling: isolate build with `Layer.buildWithMemoMap` + `Context.omit(Layer.CurrentMemoMap)`, cold-build pinning via `waitUntil`, retry of failed builds, abort → interrupt, background work tied to event lifetime
  - Key files: `packages/alchemy/src/Workers/{Worker,EventLifetime}.ts`, `Workers/Workerd/HttpServer.ts`, `examples/cloudflare-worker/src/Api.ts`
  - Rating: A (very active)
- **[pingdotgg/t3code](https://github.com/pingdotgg/t3code)**
  - Effect: 4.1.3
  - Good for: **Best service-module conventions doc**: errors → tag → make → layer, leaf namespace imports, `Foo['Service']` type. RPC contracts with `stream: true` + `RpcMiddleware.Service` auth, WebSocket `RpcServer`, `it.layer` tests, RPC instrumentation middleware, `Atom.family` + `withEquality`
  - Key files: `docs/internals/effect-services.md`, `packages/contracts/src/rpc.ts`, `apps/server/src/{ws.ts,auth/RpcAuthorization.ts}`, `apps/web/src/{connection/runtime.ts,state/vcs.ts}`
  - Rating: A (very active; custom command atoms instead of `AtomRpc`)
- **[anomalyco/opencode](https://github.com/anomalyco/opencode)**
  - Effect: 4.1.0
  - Good for: Large-scale service and layer organisation (`packages/{schema,core,protocol,server}`), branded ids with checks, `effect/http-api` contracts with `httpApiStatus` errors, opaque-ref error hiding, OTLP logs and traces, no-network test harness, ast-grep Effect lint rules
  - Key files: `packages/core/src/bus.ts`, `packages/protocol/src/{errors.ts,groups/session.ts}`, `packages/server/src/handlers/*`, `packages/schema/src/session-id.ts`, `packages/util/src/observability/otlp.ts`, `packages/core/test/lib/effect.ts`, `AGENTS.md`
  - Rating: A (custom `LayerNode` graph helper; bun:test, not @effect/vitest; skill doc says stale `TaggedErrorClass`)
- **[beep-effect/beep-effect](https://github.com/beep-effect/beep-effect)**
  - Effect: 4.1.4
  - Good for: **Only full `AtomRpc` loop found**: `AtomRpc.Service` + `query({ reactivityKeys })` + `runtime.fn` + `Reactivity.mutation`. Also `RpcGroup.toLayer`, Schema-first slices (`domain/use-cases/server/client`), `toTaggedUnion`, TestClock pattern docs
  - Key files: `packages/agents/{domain,use-cases,server,client}/src/**/ProviderInstance.*`, `.patterns/*.md`, `AGENTS.md`
  - Rating: A- (same version as this repository; heavy house helpers such as `$I` and `LiteralKit`)
- **[tim-smart/dfx](https://github.com/tim-smart/dfx)**
  - Effect: ^4.1.0
  - Good for: Idioms from an Effect core member: interface → `Context.Service` → `make` → `layer` / `layerConfig`, private dependencies provided inside a layer, a rate-limit store, `Schedule.min` reconnect, `retry({ while })` on `reason._tag`
  - Key files: `src/{DiscordConfig,RateLimit,DiscordREST,gateway}.ts`, `src/DiscordGateway/DiscordWS.ts`
  - Rating: A (small, canonical)
- **[dearlordylord/huly-mcp](https://github.com/dearlordylord/huly-mcp)**
  - Effect: 4.0.0 (patched)
  - Good for: Largest v4 MCP server: imperative `McpServer.addTool` with Schema-derived JSON Schema, central error → MCP-code mapping, `Schema.Defect()` causes, strict quality gates (99% coverage, tsgo `--strict`)
  - Key files: `src/mcp/{effect-ai-registry,server,error-mapping}.ts`, `src/mcp/tools/*.ts`, `src/domain/schemas/json-schema.ts`, `src/huly/errors-base.ts`, `AGENTS.md`
  - Rating: B+ (patches `effect` for unknown-tool handling)
- **[mattrax/Mattrax](https://github.com/mattrax/Mattrax)**
  - Effect: ^4.1.4
  - Good for: Production app on Workers: per-request `HttpRouter.toWebHandler` on Cloudflare (explicitly because of I/O object reuse), R2 wrapper with tagged errors, env decoded by Schema from `cloudflare:workers`
  - Key files: `apps/cloud/src/{app,env}.ts`, `packages/enterprise-core/src/r2.ts`, `apps/web/src/server/bindings.ts`
  - Rating: B (pragmatic; never disposes per-request handlers; try/catch at the edge)
- **[crosshatch/liminal](https://github.com/crosshatch/liminal)**
  - Effect: 4.0.0-beta.104
  - Good for: Durable Objects with a constructor-owned `ManagedRuntime`, `Binding.layer` for R2, OTLP proxy route, `HttpTraceContext.fromHeaders`
  - Key files: `effect-workerd/{Worker,Binding,R2}.ts`, `liminal/ActorRuntime.ts`, `observability/OtlpProxy.ts`
  - Rating: B (beta paths; clean, small)
- **[bohdanbirdie/cloudstash](https://github.com/bohdanbirdie/cloudstash)**
  - Effect: 4.0.0-beta.99
  - Good for: Heavily documented CF app; v4 migration diary (`runPromise` rejects with an empty-message error), per-request provide, OTLP-at-global-scope pitfall, "no module mocks" decision
  - Key files: `docs/todos/effect-v4-migration-progress.md`, `src/cf-worker/{runtime,tracing}.ts`, `docs/decisions/*`
  - Rating: B (Hono routing; beta)
- **[jpowersdev/effect-documents](https://github.com/jpowersdev/effect-documents)**
  - Effect: ^4.1.1
  - Good for: `effect/rpc` over WebSocket inside a Durable Object (`makeProtocolWithHttpEffectWebsocket`)
  - Key files: `site/src/content/docs/guides/cloudflare.md`
  - Rating: C (tested on workerd only; 0 stars)
- **[lucas-barake/effect-local](https://github.com/lucas-barake/effect-local) (`RULES.md`), [effect-atom-chat](https://github.com/lucas-barake/effect-atom-chat)**
  - Effect: 4.0.0 / beta
  - Good for: Strictest v4 house rules (errors, layers, atoms, tests, naming); streaming RPC into atoms, `Atom.runtime` + `runtime.fn`
  - Key files: `RULES.md`; chat client atoms
  - Rating: A (rules) / A- (beta paths)
- **lucas-barake/building-an-app-with-effect, effect-monorepo, effect-file-manager**
  - Effect: v3 (3.17)
  - Good for: Full-stack layout: shared domain package with HttpApi groups, atoms with `Atom.context({ memoMap })`, `retryTransient`
  - Key files: `packages/domain`, `packages/client`
  - Rating: B (v3 names: `@effect-atom/*`, `Effect.Service`)

## Guides, articles and talks

- **[Effect-TS/effect `MIGRATION.md` + `migration/*.md`](https://github.com/Effect-TS/effect)**
  - Effect: 4.x stable
  - Good for: **Authoritative v3 → v4 rename tables**: services, cause, error handling, forking, layer memoisation, `FiberRef` → `References`, runtime, schema; machine-applicable `v3-to-v4.md`
  - Rating: A+ (the official repo, but the community's main migration tool)
- **[kitlangton/effect-solutions](https://github.com/kitlangton/effect-solutions) / effect.solutions**
  - Effect: 4.0.0-beta.59
  - Good for: Prescriptive idioms: `Effect.fn` everywhere, `Context.Service` + static `layer`, service-driven development, branded everything, config as a service, `@effect/vitest` guidance (`it.effect` over `it.layer`), resilience recipe, SDK `use()` wrapper
  - Rating: A for idioms; translate `effect/unstable/*`, `TaggedErrorClass`, value `Schema.Defect`
- **[chrisdoc/surveybeat-next `docs/research/effect-on-workers.md`](https://github.com/chrisdoc/surveybeat-next)**
  - Effect: 4.1.2
  - Good for: Measured Workers research: module-scope `toWebHandler` + `MixedScheduler('sync')`, env passed as handler context, bundle and CPU numbers (rolldown vs esbuild barrels), upstream issues #9025 / #8038 / #9543 / #10364
  - Rating: A- (single author; numbers specific to the app)
- **[peterpme/skills `effect-v4/references/cloudflare.md`](https://github.com/peterpme/skills)**
  - Effect: 4.0.0
  - Good for: Opposite school: per-invocation `Effect.provide`, explicit config over `Config`, `Logger.consoleStructured`, "never destructure `ctx.waitUntil`", `getPlatformProxy` testing
  - Rating: B (beta-era failure reports; useful review checklist)
- **[AryaLabsHQ/bunli `effect-worker-seams.md`](https://github.com/AryaLabsHQ/bunli)**
  - Effect: 4.0.0-beta.93–98
  - Good for: Reproduced cross-request I/O leakage from module-scope runtimes and the inherited `CurrentMemoMap`; recommends `effect-platform-cloudflare` `HttpWorker.toWebHandler`
  - Rating: B (beta; re-verify on 4.1)
- **[PaulJPhilp/EffectPatterns](https://github.com/PaulJPhilp/EffectPatterns) / effecttalk.dev**
  - Effect: v3 (3.19)
  - Good for: 300+ patterns with skill levels; good for concepts and vocabulary
  - Rating: B for concepts, D as an API reference (`Effect.Service`, `catchAll`, `Either`)
- **[Ethan Niser — Effect best practices](https://ethanniser.com/blog/effect-best-practices)**
  - Effect: v3
  - Good for: Pitfalls: span placement (`withSpan` inside `result`), swallowed causes, `uninterruptibleMask`, RPC transport errors as defects, `Clock` over `Date.now`
  - Rating: A- concepts (v3 names)
- **[Sandro Maglione — "My Effect v4 beta migrations"](https://www.sandromaglione.com/newsletter/my-effect-v4-beta-migrations)**
  - Effect: 4.0 beta.5
  - Good for: Migration numbers (gzip 900→779 KiB, worker startup 589→471 ms); Schema is the biggest hurdle; AI-assisted migration workflow
  - Rating: B (beta `ServiceMap`)
- **[typeonce.dev](https://www.typeonce.dev) (Maglione)**
  - Effect: mostly v3
  - Good for: Backend with HttpApi + Postgres, RPC client wiring, JWT refresh
  - Rating: B (v3)
- **14.ai at AI Engineer World's Fair 2025 ([summary](https://www.zenml.io/llmops-database/building-reliable-ai-agent-systems-with-effect-typescript-framework))**
  - Effect: v3
  - Good for: Production lessons: DI for mocked LLMs, provider fallback, "happy path bias" in recovery, incremental adoption
  - Rating: B+
- **InfoQ, Effect 4.0 coverage (2026)**
  - Effect: 4.0
  - Good for: Benchmarks (bundle 35.6→7.1 kB, heap for 50k fibers 157.5→21.8 MB), LTS to Sep 2029
  - Rating: B (news)
- **[effect.website blog — 4.0 RC / 4.0 / 4.1 releases](https://effect.website/blog)**
  - Effect: 4.x
  - Good for: 4.1 additions: `effect/crypto`, `Glob`, `Csv`, RFC 9457 `ProblemDetails` in HttpApi
  - Rating: A (release notes only)
- **[Marve10s/awesome-effect](https://github.com/Marve10s/awesome-effect)**
  - Effect: v4-tagged
  - Good for: Discovery; tags v4-compatible libraries (`effect-query`, `KATT/raf-effect-atom`, `lucas-barake/effect-form`)
  - Rating: A for discovery (its blurb still says `effect/unstable/*`)
- **[ethanniser/effect-workshop](https://github.com/ethanniser/effect-workshop), [pigoz/effect-crashcourse](https://github.com/pigoz/effect-crashcourse)**
  - Effect: v3 (2024)
  - Good for: Onboarding only
  - Rating: C

## Not covered or not found

- **No written v4-era best-practices post by Ethan Niser, and no Vercel or Zendesk Effect case study** was found.
- **Effect Days 2024/2025 talks** were not watched; only listing summaries were read.
- **`effect-platform-cloudflare` (npm 0.2.0)** was referenced by bunli but not read. Evaluate it before adopting its `HttpWorker.toWebHandler`.
