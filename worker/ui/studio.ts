import { Effect, Ref } from 'effect';
import { postJSON, callTool } from './api.ts';
import { listen, mountPage, elementById } from './lifecycle.ts';
mountPage(
  Effect.gen(function* () {
    const status = elementById('status', 'p'),
      state = elementById('connection-state', 'span'),
      form = elementById('connection-form', 'form'),
      connect = elementById('connect', 'button'),
      disconnect = elementById('disconnect', 'button'),
      row = elementById('disconnect-row', 'div'),
      field = elementById('key', 'input');
    const busy = yield* Ref.make(false),
      changed = yield* Ref.make(false);
    const connectionState = (connected: boolean) =>
      Effect.sync(() => {
        state.textContent = connected ? 'Connected' : 'Not connected';
        state.dataset.state = connected ? 'ready' : 'idle';
        row.hidden = !connected;
        connect.textContent = connected ? 'Update connection' : 'Connect BFL';
      });
    const notice = (message: string, error = false) =>
      Effect.sync(() => {
        status.textContent = message;
        status.dataset.state = error ? 'error' : 'success';
      });
    const perform = (
      operation: Effect.Effect<unknown, import('./api.ts').StudioRequestError>,
      connected: boolean,
      message: string,
    ) =>
      Effect.gen(function* () {
        if (yield* Ref.getAndSet(busy, true)) return;
        yield* Ref.set(changed, true);
        yield* Effect.sync(() => {
          connect.disabled = disconnect.disabled = true;
        });
        yield* operation.pipe(
          Effect.andThen(connectionState(connected)),
          Effect.andThen(notice(message)),
          Effect.catchTag('StudioRequestError', (error) => notice(error.message, true)),
          Effect.ensuring(
            Ref.set(busy, false).pipe(
              Effect.andThen(
                Effect.sync(() => {
                  connect.disabled = disconnect.disabled = false;
                }),
              ),
            ),
          ),
        );
      });
    yield* listen(form, 'submit', (event) =>
      Effect.gen(function* () {
        event.preventDefault();
        if (yield* Ref.get(busy)) return;
        const key = field.value;
        field.value = '';
        yield* notice('Verifying your connection…');
        yield* perform(
          postJSON('/api/connect', { key }, 'Connection failed'),
          true,
          'You’re connected. Return to your ChatGPT conversation to continue.',
        );
      }),
    );
    yield* listen(disconnect, 'click', () =>
      perform(
        postJSON('/api/disconnect', {}, 'Connection failed'),
        false,
        'Saved key removed. You can reconnect at any time.',
      ),
    );
    yield* Effect.forkScoped(
      callTool('compose_status').pipe(
        Effect.flatMap((value) =>
          Ref.get(changed).pipe(
            Effect.flatMap((hasChanged) =>
              hasChanged ? Effect.void : connectionState(value.connected),
            ),
          ),
        ),
        Effect.catchTag('StudioRequestError', () =>
          Ref.get(changed).pipe(
            Effect.andThen((hasChanged) =>
              Effect.sync(() => {
                if (!hasChanged) state.textContent = 'Status unavailable';
              }),
            ),
          ),
        ),
      ),
    );
  }),
);
