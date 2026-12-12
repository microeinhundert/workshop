import { assert, layer } from '@effect/vitest';
import { withEnvironment } from '@microeinhundert/test-kit';
import { Array, Effect, Function, Option, Schema } from 'effect';

import { makeProjectResolver } from '#src/features/project/lib/configured-resolver.ts';
import { PolicyRoot } from '#src/features/project/model/policy-root.ts';
import { ProjectResolver } from '#src/features/project/model/project-resolver.ts';
import { Tracker } from '#src/features/tracker/model/tracker.ts';
import { RegExpTextSchema } from '#src/shared/model/regexp-text.ts';
import { recordingTracker } from '#tests/helpers/fake-tracker.ts';
import { clonedRepository } from '#tests/helpers/git-repositories.ts';
import { handOffRule, stopWith, touchBranch } from '#tests/helpers/hand-off-checks.ts';
import { catalogSettings, placedAt } from '#tests/helpers/project-repositories.ts';
import { SESSION_STATE_LAYER } from '#tests/helpers/session-state.ts';
import { blockText } from '#tests/helpers/stop-answers.ts';

/**
 * Writes a transcript line as JSON text.
 */
const encodeLine = Schema.encodeEffect(Schema.fromJsonString(Schema.Json));

/**
 * A transcript line of an assistant message with the given id and text blocks.
 */
const assistantLine = (id: string, texts: readonly string[]) => {
  return encodeLine({
    message: {
      content: Array.map(texts, (text) => {
        return {
          text,
          type: 'text',
        };
      }),
      id,
      role: 'assistant',
    },
    type: 'assistant',
  });
};

/**
 * The transcript of the given assistant messages, one line each: the message's id and its text blocks.
 */
const transcriptOf = (messages: readonly (readonly [string, readonly string[]])[]) => {
  return Effect.map(
    Effect.forEach(
      messages,
      ([id, texts]) => {
        return assistantLine(id, texts);
      },
      {
        concurrency: 1,
      },
    ),
    Array.join('\n'),
  );
};

/**
 * The references check's answer to a stop in a touched working copy, with the given transcript and final reply.
 */
const referencesAnswer = Effect.fnUntraced(function* (transcript: string, reply: Option.Option<string> = Option.none(), options: Schema.Json = {}) {
  const { root } = yield* clonedRepository();
  const stop = yield* stopWith(root, transcript, reply);
  yield* touchBranch(root, 'feature/login', stop);
  const rule = yield* handOffRule('references', options);

  return yield* rule.run(stop).pipe(placedAt(root));
});

layer(SESSION_STATE_LAYER)('references check', (it) => {
  it.effect('reads only the last assistant message of the transcript: an earlier #99 passes', () => {
    return Effect.gen(function* () {
      const transcript = yield* transcriptOf([
        ['m1', ['Earlier I opened #99.']],
        ['m2', ['All done.']],
      ]);

      const decision = yield* referencesAnswer(transcript);

      assert.strictEqual(decision._tag, 'Allow');
    }).pipe(withEnvironment({}));
  });

  it.effect('reads every text block of the last message', () => {
    return Effect.gen(function* () {
      const transcript = yield* transcriptOf([
        ['m2', ['Opened the request.']],
        ['m2', ['It is #41.']],
      ]);

      const decision = yield* referencesAnswer(transcript);

      assert.strictEqual(decision._tag, 'BlockStop');
      assert.include(blockText(decision), 'Bare reference: #41.');
    }).pipe(withEnvironment({}));
  });

  it.effect('prefers last_assistant_message over the transcript', () => {
    return Effect.gen(function* () {
      const transcript = yield* transcriptOf([['m1', ['Merged #7.']]]);

      const decision = yield* referencesAnswer(transcript, Option.some('Merged [#7](https://github.com/team/app/pull/7).'));

      assert.strictEqual(decision._tag, 'Allow');
    }).pipe(withEnvironment({}));
  });

  it.effect('a missing transcript passes', () => {
    return Effect.gen(function* () {
      const { root } = yield* clonedRepository();
      const stop = yield* stopWith(root);
      yield* touchBranch(root, 'feature/login', stop);
      const rule = yield* handOffRule('references');

      const decision = yield* rule
        .run({
          ...stop,
          transcriptPath: `${root}/missing/transcript.jsonl`,
        })
        .pipe(placedAt(root));

      assert.strictEqual(decision._tag, 'Allow');
    }).pipe(withEnvironment({}));
  });

  it.effect('the reason names each bare reference and the rule document, and asks for the link alone, not a title', () => {
    return Effect.gen(function* () {
      const decision = yield* referencesAnswer('', Option.some('Merged #32.'), {
        ruleDoc: 'rules/writing.md',
      });

      assert.include(blockText(decision), 'Bare reference: #32.');
      assert.include(blockText(decision), 'rules/writing.md');
      assert.include(blockText(decision), 'not a title');
    }).pipe(withEnvironment({}));
  });

  it.effect('takes the tracker key prefixes from the repository’s project and the key pattern from the tracker', () => {
    return Effect.gen(function* () {
      const { root } = yield* clonedRepository();
      const stop = yield* stopWith(root, '', Option.some('Shipped PLAT-12, UTF-8 safe, and ZZ-3.'));
      yield* touchBranch(root, 'feature/login', stop);
      const rule = yield* handOffRule('references');

      const resolver = yield* makeProjectResolver(
        catalogSettings({
          explicit: 'api',
        }),
      );

      const { calls, tracker } = yield* recordingTracker({
        capabilities: Function.constant(
          Effect.succeed({
            cliWritePatterns: [],
            createPatterns: [],
            issueUrlTemplate: 'https://tracker.example/browse/{key}',
            keyPattern: RegExpTextSchema.make('[A-Z]+-[0-9]+'),
            mcpWriteTools: [],
            operations: [],
          }),
        ),
      });

      const decision = yield* rule.run(stop).pipe(
        Effect.provideService(Tracker, tracker),
        Effect.provideService(ProjectResolver, resolver),
        Effect.provideService(
          PolicyRoot,
          PolicyRoot.of({
            root,
          }),
        ),
      );

      assert.include(blockText(decision), 'Bare reference: PLAT-12.');
      const made = yield* calls;

      assert.deepStrictEqual(
        Array.map(made, (call) => {
          return call.method;
        }),
        ['capabilities'],
      );
    }).pipe(withEnvironment({}));
  });

  it.effect('configured key prefixes win over the project’s, and options that do not decode are refused', () => {
    return Effect.gen(function* () {
      const decision = yield* referencesAnswer('', Option.some('Shipped RS-12.'), {
        keyPrefixes: ['RS'],
      });

      const broken = yield* Effect.flip(
        referencesAnswer('', Option.some('Shipped RS-12.'), {
          kinds: ['emoji'],
        }),
      );

      assert.include(blockText(decision), 'Bare reference: RS-12.');
      assert.include(broken.message, 'hash_number');
    }).pipe(withEnvironment({}));
  });
});
