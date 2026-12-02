import { ClipboardRefused } from '@microeinhundert/studio-ui/shared/model/clipboard-failures.ts';
import { Clipboard } from '@microeinhundert/studio-ui/shared/ui/clipboard/clipboard.ts';
import { scriptedEffect, type ScriptedOperation } from '@microeinhundert/test-kit/shared/lib/scripted-operation.ts';
import { Context, Effect, Layer } from 'effect';

/**
 * A scripted clipboard write: by default it succeeds; its calls record the texts written, and a test queues a refusal
 * with `answerNext`.
 */
export type ScriptedClipboardWrite = ScriptedOperation<readonly [string], Effect.Effect<void, ClipboardRefused>>;

/**
 * The clipboard writes the recording clipboard of the same layer build took, which a test reads and scripts.
 */
export class ClipboardWrites extends Context.Service<ClipboardWrites, ScriptedClipboardWrite>()('@microeinhundert/studio-site/tests/helpers/clipboard-fixture/ClipboardWrites') {}

/**
 * A scripted clipboard write that succeeds until a test scripts it otherwise.
 */
export const scriptedClipboardWrite = (): ScriptedClipboardWrite => {
  return scriptedEffect((_text: string) => {
    return Effect.void;
  });
};

/**
 * The refusal a browser gives a page that may not write to the clipboard.
 */
export const refusedClipboardWrite = (_text: string) => {
  return Effect.fail(ClipboardRefused.make({}));
};

/**
 * A clipboard that records its writes in {@link ClipboardWrites}; every build of the layer, so every test that builds
 * it, gets its own recording and its own queue of scripted answers.
 */
export const recordingClipboard = Layer.unwrap(
  Effect.sync(() => {
    const write = scriptedClipboardWrite();

    return Layer.merge(
      Layer.succeed(
        Clipboard,
        Clipboard.of({
          writeText: write.run,
        }),
      ),
      Layer.succeed(ClipboardWrites, write),
    );
  }),
);
