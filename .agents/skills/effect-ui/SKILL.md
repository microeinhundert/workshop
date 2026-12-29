---
name: effect-ui
description: Playbook for writing, reviewing or refactoring a frontend on Effect UI (@effect/ui, @effect/ui-kit) - components, messages and commands, queries, server rendering and hydration, loading placeholders, testing with TestHost. A project's own skill adds its pages, its primitives and its exemplars.
---

# Effect UI playbook

What this repository decided about Effect UI, and the traps met with it. No workspace builds an application on it at present; `packages/test-kit` holds the view test helpers, and the rules in `packages/oxlint-config/src/app/lint/registry/ui-rules.ts` hold an application to most of what is decided.

Read the installed documentation first, which wins over this file: `node_modules/@effect/ui/AGENTS.md`, `node_modules/@effect/ui/ai-docs/src/10_ui/` (`index.md`, then the example of your topic) and `node_modules/@effect/ui-kit/AGENTS.md`. Which kit component to build a widget on is in [`.agents/rules/effect-ui.md`](../../rules/effect-ui.md); the Effect side is the [`effect`](../effect/SKILL.md) playbook.

There is no JSX: code is plain `.ts` view functions, and a `.tsx` file does not compile. `strict` and `exactOptionalPropertyTypes` are required.

## Components and commands

- **A stateful component is a directory** of file kinds (`<c>.ts`, `<c>-messages.ts` with every schema, `-state`, `-queries`, `-commands`, …; `house/component-file-kind`). That departs on purpose from the documentation's one file per route. When a module outgrows its length limit, move a kind out, never fold several Commands into one.
- **Pages** follow the URL, in `src/pages/`: only the app shell and the tests import one, and no page imports another.
- **A write two components issue** is one options value and one save function in the slice's `client/` folder, with a Command per issuer that answers with its own messages.
- **A Command that reaches a service**, or declares `invalidates`, `optimistic` or `writes`, is a `Command.Service`; `Command.make` allows framework services alone. Its body maps every typed failure to a message.
- **A Command's args are a struct.** Args shaped as a tagged union type `invalidates` as `unknown` and cannot be grouped: wrap the union in one field.
- **Invalidation**: one `Query.Tag` per kind of change. A query lists every tag it shows; a Command invalidates its own, or the query itself where exactly one shows the change.
- **A correction that follows from fetched data** comes from a `Subscription` keyed on the value, never from a query's `onChange`: a Command issued from `update` fails the server's render (`Command.ServerCommandIssued`).
- **A message to a `Component.Shared` provider** is sent only from a component below the provider. Nothing checks it before run time.
- **A page writes its own search** with `Router.patchSearch` on its own route, patching only the filter that changed, so that two changes issued before the route comes back both land.
- **A download** is an anchor with `download`, since the kit's `Form` prevents the native submit.

## Forms

- A form keeps its `action` and `method`, so that it submits without JavaScript, unless it lives in a dialog that JavaScript opens.
- The kit's `Form` logs every named field of a submit unredacted. A form with a secret stays a plain `h.form` with `novalidate`, holds the value as `Schema.Redacted`, and is exempted from `house/prefer-kit-form` with that reason.
- Validation reuses the domain's schema, and the server refuses with the same words. A union no member of which matches reports its input, so a secret is never judged by a union.
- `debounce` also waits out the first args that follow `undefined`, since only the args at mount start at once.

## Server rendering

- `Stream.tick(interval)` emits at once, so a polling subscription would fetch again right after hydration: add `Stream.drop(1)`.
- Declare what differs on the server (`server: false` on a layer) instead of branching. A mount does not run there.
- The entry waits for the first paint, then imports the hydrating program as a chunk of its own. That import can fail when a deploy retired the chunk: reload the page once, with a mark that stops a loop, and read `sessionStorage` inside an `Effect.try`, since its getter throws where a browser blocks site data.
- Root props the URL cannot give back are shipped with `includeProps`.
- A router history made at module scope is shared by every build of its layer, one per test: build it inside the layer.

## Loading

A component draws its own loaded markup from stand-in values while it loads, so that nothing moves when the data arrives; there are no skeleton components. `Placeholder.make` builds the values from the query's success schema. While loaded content is fetched again, the region is busy but live. A typed failure shows only while nothing was ever loaded.

## Tests

Logic is a `Story`, a view an `HtmlScene`, a tree on a host an `HtmlPlay`, each in a file of its kind (`house/effect-ui-test-file-kind`).

- **`TestHost.layer()` goes beneath the app layers** with `Layer.provideMerge`. Beside them, their fibers run on another scheduler and `settle` can return before they do.
- **Mounts do not run in `TestHost`**: assert one with `expectMount`, and its absence with `assertNoMount` of `@microeinhundert/test-kit/views`. The mounts of a headless kit child are its own to acknowledge.
- **Subscriptions run in no `Story` or scene**: assert their keys and deliver a message with `.subscription(key, message)`.
- **State in flight** (a disabled button) is read in a scene, where a Command stays pending until a step resolves it. A play settles before each step returns and never sees it.
- **A Command that dies** needs a play whose service layer dies; a scene can only resolve or fail one.
- **`expectNone()`** asserts that nothing at all is pending, not that the last step issued nothing. A step that sends a message while a Command is pending throws unless `keepPending` names it, and `keepPending` knows only the scene's own queries.
- **A scene does not apply `optimistic` patches**: test the patch with `Query.applyPatches`.
- **A view that throws** renders only its fallback under `ssr` and prints nothing. `renderedView` of test-kit fails with what the view threw.
- **`childEmit(Child, key, event)`** takes an untyped key: import it from the module the component takes it from. A scene cannot read the props a child is given, so test the function that builds them.
- **A control is found by role and name** (`HtmlLocator.role`): `Locator.text` matches every ancestor that contains the text.
- **A play whose component runs an `HtmlCommand`** (`focus`, `measure`) needs `inertHtmlHost` of test-kit, or a recording `Html.Host`; `TestHost` has none.
- **happy-dom finishes every image with a width of 0.** Give it a `src` from `loadedImageSource` or `erroredImageSource` of `@microeinhundert/test-kit/images`.
