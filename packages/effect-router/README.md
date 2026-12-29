# @microeinhundert/effect-router

This package connects Effect to [React Router](https://reactrouter.com) in framework mode. The loader, action and middleware of a route are Effects with typed failures. They run with the services of the program that serves the routes. Routing, forms, revalidation and error boundaries stay as React Router has them. The package is private.

## Usage

Make the helpers of the routes once, for the services that the program has:

```ts
// src/shared/lib/routes.ts
import { effectRoutes } from '@microeinhundert/effect-router';

export const routes = effectRoutes<Seats>();
```

The `loader` and the `action` of a route are handlers. A handler reads its input with a reader made of a Schema. It can declare the failures that the component shows:

```ts
const readForm = formOf(Schema.Struct({ row: Schema.FiniteFromString }));
const seatOutcome = outcomeOf(SeatTaken);

export const action = routes.handler((args) => {
  return seatOutcome(
    Effect.gen(function* () {
      const { row } = yield* readForm(args);
      const seats = yield* Seats;

      return yield* seats.reserve(row); // fails with SeatTaken
    }),
  );
});
```

The component reads `{ kind: 'done', value }` or `{ kind: 'failed', failure }` from `actionData`. Both are typed.

The program serves the routes from React Router's server build, in its own scope and with its own services:

```ts
const serving = Effect.gen(function* () {
  const answer = yield* routes.requestHandler(build);

  return yield* listen(answer); // answer: (request: Request) => Promise<Response>
});
```

## Reference

### Handlers

- `routes.handler` makes a `loader` or an `action`.
- `routes.middleware` makes one entry of the `middleware` of a route.
- `routes.live` makes a `loader` that sends the values of a stream as they come.

Two mistakes are type errors: a handler that needs a service that the program does not have, and a failure that is not handled. Turn a failure into an outcome, or use one of the three [failures](#failures) that need no declaration.

A handler is interrupted when its visitor leaves. When the scope of `requestHandler` closes, every handler and live route is interrupted. The scope waits until each has ended, with its finalizers. Thus the program releases its services after their last use.

A handler must not close that scope itself, because it then waits for its own end. To end the program, complete a `Deferred` that the program waits for.

### Input

If the schema of a reader refuses the input, the handler fails with `RouteInputInvalid`. The package does not log or report its `cause`, because it can repeat what the visitor sent.

### Failures

- **Failures without a declaration.** React Router answers `RouteRedirect` with a redirect, `RouteNotFound` with a 404 and `RouteInputInvalid` with a 400. The last two show in the error boundary.
- **A defect of a handler or a middleware** goes to Effect's `ErrorReporter`. The error boundary gets a 500 that does not say the cause. This includes a defect that is thrown before the Effect is returned, or by a finalizer.
- **A defect of a live route** is reported too, and it breaks the answer off. The same happens for a value that the schema cannot write.
- **An error that React Router catches**, such as a component that crashes while its page renders, is also reported. If the server entry of the build has its own `handleError`, that function gets the error instead.
- **A defect in a fiber whose end Effect drops**, such as the loser of `Effect.race`, is not reported.

Effect has no error reporter by default. Without one, a defect leaves no trace but the 500. Provide `ErrorReporter.layer([reporter])` to the effect that asks for `requestHandler`.

### `./client`

`useFollowed(event, url, initial)` follows a live route while the component is mounted. It gives the `latest` value and `isLive`.

- If the route ends, breaks off or crashes the follower, the hook asks again after one second.
- `isLive` is false until the next value comes, also after a change of `url`.
- A value that the page cannot read is logged as a warning, without the value. A crash is logged as an error. A route that cannot be reached is logged at the debug level, which Effect hides by default.

It is a separate entry, so the page loads none of the server code.
