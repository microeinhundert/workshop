import { Effect, Fiber, Scope } from 'effect';
/** Native DOM events are the only browser runtime entry points. All work is scoped. */
export function listen<K extends keyof HTMLElementEventMap>(
  target: HTMLElement,
  event: K,
  action: (event: HTMLElementEventMap[K]) => Effect.Effect<unknown, never>,
) {
  return Effect.gen(function* () {
    const scope = yield* Effect.scope;
    const listener = (event: Event) => {
      Effect.runFork(
        Effect.forkIn(
          Effect.suspend(() => action(event as HTMLElementEventMap[K])),
          scope,
          { startImmediately: true },
        ),
      );
    };
    yield* Effect.acquireRelease(
      Effect.sync(() => target.addEventListener(event, listener)),
      () => Effect.sync(() => target.removeEventListener(event, listener)),
    );
  });
}
export function mountPage(program: Effect.Effect<unknown, never, Scope.Scope>) {
  const start = () =>
    Effect.runFork(Effect.scoped(program.pipe(Effect.andThen(Effect.never))));
  let fiber = start();
  window.addEventListener('pagehide', () => {
    Effect.runFork(Fiber.interrupt(fiber));
  });
  window.addEventListener('pageshow', (event) => {
    if (event.persisted) fiber = start();
  });
}
export function elementById<K extends keyof HTMLElementTagNameMap>(
  id: string,
  tag: K,
): HTMLElementTagNameMap[K] {
  const node = document.getElementById(id);
  if (!node || node.tagName.toLowerCase() !== tag)
    throw new TypeError(`Missing Studio ${tag}: ${id}`);
  return node as HTMLElementTagNameMap[K];
}
