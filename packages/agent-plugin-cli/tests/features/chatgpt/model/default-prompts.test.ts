import { describe, it } from '@effect/vitest';
import { Effect } from 'effect';

import { expectInterface, repeated } from '#tests/helpers/chatgpt-interface.ts';

describe('default prompts', () => {
  it.effect('accepts no prompt, one string and a short list', () => {
    return Effect.gen(function* () {
      yield* expectInterface({
        exact: true,
        fields: {
          defaultPrompt: null,
        },
      });
      yield* expectInterface({
        exact: true,
        fields: {
          defaultPrompt: 'Save my work',
        },
      });
      yield* expectInterface({
        exact: true,
        fields: {
          defaultPrompt: ['One', 'Two', 'Three'],
        },
      });
    });
  });

  it.effect('reports a prompt that is no string or list', () => {
    return expectInterface({
      expected: ['plugin_default_prompt_wrong_type'],
      fields: {
        defaultPrompt: 3,
      },
    });
  });

  it.effect('reports more than three prompts', () => {
    return expectInterface({
      expected: ['plugin_default_prompt_too_many'],
      fields: {
        defaultPrompt: ['A', 'B', 'C', 'D'],
      },
    });
  });

  it.effect('reports an entry that is no string, empty, too long or multi-line', () => {
    return Effect.gen(function* () {
      yield* expectInterface({
        expected: ['plugin_default_prompt_entry_wrong_type'],
        fields: {
          defaultPrompt: [1],
        },
      });
      yield* expectInterface({
        expected: ['plugin_default_prompt_empty'],
        fields: {
          defaultPrompt: [' '],
        },
      });
      yield* expectInterface({
        expected: ['plugin_default_prompt_too_long'],
        fields: {
          defaultPrompt: [repeated('x', 513)],
        },
      });
      yield* expectInterface({
        expected: ['plugin_default_prompt_character_unsupported'],
        fields: {
          defaultPrompt: ['a\nb'],
        },
      });
    });
  });

  it.effect('limits a prompt to 512 characters in a package and 128 at submission', () => {
    return Effect.gen(function* () {
      const prompt = repeated('x', 200);

      yield* expectInterface({
        fields: {
          defaultPrompt: [prompt],
        },
        unexpected: ['plugin_default_prompt_too_long'],
      });
      yield* expectInterface({
        expected: ['plugin_default_prompt_too_long'],
        fields: {
          defaultPrompt: [prompt],
        },
        target: 'submission',
      });
    });
  });

  it.effect('refuses @mentions only at submission', () => {
    return Effect.gen(function* () {
      yield* expectInterface({
        expected: ['plugin_default_prompt_mention'],
        fields: {
          defaultPrompt: ['Ask @images now'],
        },
        target: 'submission',
      });
      yield* expectInterface({
        expected: ['plugin_default_prompt_mention'],
        fields: {
          defaultPrompt: ['@images go'],
        },
        target: 'submission',
      });
      yield* expectInterface({
        fields: {
          defaultPrompt: ['Mail me@example.com'],
        },
        target: 'submission',
        unexpected: ['plugin_default_prompt_mention'],
      });
      yield* expectInterface({
        fields: {
          defaultPrompt: ['Ask @images now'],
        },
        unexpected: ['plugin_default_prompt_mention'],
      });
    });
  });

  it.effect('refuses repeated prompts only at submission, comparing them as the host does', () => {
    return Effect.gen(function* () {
      yield* expectInterface({
        expected: ['plugin_default_prompt_duplicate'],
        fields: {
          defaultPrompt: ['Save work', 'SAVE   work'],
        },
        target: 'submission',
      });
      yield* expectInterface({
        fields: {
          defaultPrompt: ['Save work', 'Other'],
        },
        target: 'submission',
        unexpected: ['plugin_default_prompt_duplicate'],
      });
      yield* expectInterface({
        fields: {
          defaultPrompt: ['Save work', 'Save work'],
        },
        unexpected: ['plugin_default_prompt_duplicate'],
      });
    });
  });

  it.effect('skips the submission checks while an entry has a problem of its own', () => {
    return expectInterface({
      expected: ['plugin_default_prompt_entry_wrong_type'],
      fields: {
        defaultPrompt: ['Same', 'Same', 1],
      },
      target: 'submission',
      unexpected: ['plugin_default_prompt_duplicate'],
    });
  });
});
