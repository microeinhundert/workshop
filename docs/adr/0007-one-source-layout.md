# One source layout for every package

Every workspace package lays out its TypeScript in the same fixed folders, and the house rule `house/package-layout` rejects any module outside them. The Site's layers and segments are the model: other packages take the same names instead of inventing their own (`rules/`, `views/`, `primitives/`, `commands/`, `bfl/`, ...), so a module's path says what it is in any package, and a reader learns one layout instead of fourteen.

## The layout

```
<package>/
  *.config.ts                     configuration files, the only modules at the package root
  scripts/[<folder>/]<module>.ts  commands that package.json scripts run
  tooling/[<folder>/]<module>.ts  modules the configuration files import
  tests/…                         tests mirroring src/, scripts/ and tooling/, plus tests/helpers/
  src/
    app/<module>.ts               the composition root and entry points (worker.ts, cli.ts, plugin.ts)
    app/<adapter>/[<folder>/]…    inbound adapters and the app shell, one folder per kind
    pages/<url>/<page>/…          pages, placed by their route (house/page-placement)
    features/<slice>/<segment>/[<folder>/]<module>.ts
    shared/<segment>/[<folder>/]<module>.ts
```

- **Layers**, lowest first: `shared` (what no single slice owns), `features/<slice>` (one domain concept per slice, named as a kebab-case noun), `pages` and `app`. A package uses only the layers it needs. A library with no entry point has no `app/`, and only Effect UI applications have `pages/`. `shared/` and every slice hold segments only, never a loose module.
- **Segments**, the only folders directly below `shared/` and a slice:
  - `model`: types, schemas, tagged failures, ports and pure functions.
  - `lib`: Effect services, use cases and programs over ports.
  - `api`: outbound adapters, such as the filesystem, network, child processes and storage.
  - `ui`: Effect UI components and their stylesheets.
  - `client`: Effect UI queries and commands.
- **Adapters**, the only folders directly below `app/`:
  - `cli`: command-line commands.
  - `http`, `mcp`, `rpc`: the inbound endpoints.
  - `lint`: lint rules and plugins.
  - `vite`: Vite plugins.
  - `views`: the views a use case answers with.
  - `ui`: the app shell.
  - `lib`: services that compose the use cases.

  Entry modules sit directly in `app/`.

- **Depth**: below a segment or an adapter, a module sits directly or in exactly one folder: a concept folder, or a component's directory below `ui/`. Nothing nests deeper. `scripts/` and `tooling/` follow the same rule.
- **Names**: every folder and module name is kebab-case.

The rule checks paths only. What belongs in which segment is checked by each package's architecture (`@microeinhundert/architecture-lint`) where it declares one, and otherwise in review.

## Considered options

- **Keep each package's own layout and enforce only `src/`, `tests/`, `scripts/` and `tooling/`** (the earlier `house/package-layout`). Rejected: the same kind of module sat in `rules/`, `commands/`, `views/`, `primitives/` or at the root, depending on the package.
- **Segments without layers in small packages.** Rejected: two layouts again, and a package that grows a second concept would have to be reorganised.
- **Re-export short public paths** (`@microeinhundert/studio-ui/button` for `src/shared/ui/button/button.ts`). Rejected: package exports keep mapping `./*` to `src/*`, so a specifier is the module's path.

## Consequences

- Wildcard-exported packages change their specifiers. For example, `@microeinhundert/studio-ui/primitives/button/button.ts` becomes `@microeinhundert/studio-ui/shared/ui/button/button.ts` and `@microeinhundert/test-kit/recorded-console.ts` becomes `@microeinhundert/test-kit/features/logs/lib/recorded-console.ts`. Packages with named exports change only their `exports` map.
- In the Site:
  - `src/shared/routes/` moves to `src/shared/model/routes/`.
  - The RPC contract moves to `src/shared/model/rpc/`, and its browser client to `src/shared/client/rpc/`.
  - The database migrations become `src/shared/api/migrations/`.
- Tests follow their modules, since `tests/` mirrors `src/`.
