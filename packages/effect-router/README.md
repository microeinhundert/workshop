# @microeinhundert/effect-router

Effect on [React Router](https://reactrouter.com): a route's loader, action and middleware are Effects with typed failures, run with the services of the program that serves the routes. It joins the two and adds nothing else: routing, forms, revalidation and error boundaries stay React Router's own, in framework mode. It knows nothing of the program that uses it, and is private.

## Usage

Make the routes' helpers once, for the services the program has:

```ts
// src/shared/lib/routes.ts
import { effectRoutes } from '@microeinhundert/effect-router';

export const routes = effectRoutes<Seats>();
```

A route's `loader` and `action` are handlers. A handler reads its input with a reader made of a Schema, and may declare the failures its component shows:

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

The component reads `{ kind: 'done', value }` or `{ kind: 'failed', failure }` from `actionData`, both typed.

The program serves the routes from React Router's server build, in its own scope and with its own services:

```ts
const serving = Effect.gen(function* () {
  const answer = yield* routes.requestHandler(build);

  return yield* listen(answer); // answer: (request: Request) => Promise<Response>
});
```

## Reference

### Handlers

- `routes.handler(handle)` makes a `loader` or an `action`. A handler that needs a service the program does not have is a type error, and so is a failure that is neither turned into an outcome nor one of the three below.
- `routes.middleware(handle)` makes one entry of a route's `middleware`; `next` is the rest of the chain as an Effect.
- `routes.live(event, handle)` makes the `loader` of a route that answers with a stream's values as they come, one JSON value a line. The stream cannot fail: what a reader should know is a value.
- `routes.requestHandler(build)` answers requests. Ask for it once.

A handler is interrupted when its visitor leaves, and every handler and live route when the scope of `requestHandler` closes. The scope waits until each has ended, its finalizers included, so the program's services are released after the last use of them. A handler that ends the program must therefore only ask for it (complete a `Deferred` the program waits for): one that closes the scope itself waits for its own end.

### Input

`paramsOf(schema)`, `searchOf(schema)` and `formOf(schema)` each make a reader of one part of a request. Input the schema refuses fails with `RouteInputInvalid`. Its `cause` says why, for a handler that catches it; the package neither logs nor reports it, since it may repeat what the visitor sent.

### Failures

- `RouteRedirect`, `RouteNotFound` and `RouteInputInvalid` need no declaration: React Router answers them with a redirect, a 404 and a 400, the last two in the error boundary.
- `outcomeOf(schema)` turns the failures the schema describes into data for the component.
- A defect a handler or a middleware ends with, thrown before it returned its Effect or raised by a finalizer included, is reported to Effect's `ErrorReporter`, and the error boundary receives a 500 that says nothing of its cause. A defect a live route ends with, or a value its schema cannot write, is reported too and breaks the answer off. A defect in a fiber whose end Effect itself drops, such as the loser of `Effect.race`, reaches nobody.
- An error React Router catches by itself, such as the crash of a component as its page is rendered, is reported too, unless the build's server entry has a `handleError` of its own.
- Effect has no error reporter by default, and without one a defect leaves no trace but the 500: provide `ErrorReporter.layer([reporter])` to the effect that asks for `requestHandler`.

### `./client`

`useFollowed(event, url, initial)` follows a live route while the component is mounted and gives its `latest` value and whether it `isLive`; it asks the route again a second after it ended, broke off or crashed the follower, and `isLive` is false until the next value, as it is after a change of `url`. It logs values the page cannot read as a warning, without the values, and a crash as an error; a route that cannot be reached is logged at the debug level, which Effect hides by default. It is an entry of its own so that the page loads none of the server half.
