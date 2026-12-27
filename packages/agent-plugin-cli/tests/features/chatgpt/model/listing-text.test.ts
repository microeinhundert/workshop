import { describe, it } from '@effect/vitest';
import { Array, Effect } from 'effect';

import { expectInterface, repeated } from '#tests/helpers/chatgpt-interface.ts';

describe('Listing', () => {
  describe('listing texts', () => {
    it.effect('reports missing and empty required texts', () => {
      return expectInterface({
        expected: ['plugin_display_name_empty', 'plugin_short_description_missing', 'plugin_long_description_empty', 'plugin_developer_name_empty'],
        fields: {
          developerName: null,
          displayName: '',
          longDescription: null,
          shortDescription: null,
        },
      });
    });

    it.effect('limits the texts of a package', () => {
      return expectInterface({
        expected: ['plugin_display_name_too_long', 'plugin_short_description_too_long', 'plugin_long_description_too_long', 'plugin_developer_name_too_long'],
        fields: {
          developerName: repeated('d', 121),
          displayName: repeated('n', 81),
          longDescription: repeated('l', 4001),
          shortDescription: repeated('s', 241),
        },
        unexpected: ['submission_display_name_too_long'],
      });
    });

    it.effect('limits the texts of a submission more strictly', () => {
      return expectInterface({
        expected: ['submission_display_name_too_long', 'submission_subtitle_too_long', 'submission_developer_name_too_long'],
        fields: {
          developerName: repeated('d', 81),
          displayName: repeated('n', 31),
          shortDescription: repeated('s', 31),
        },
        target: 'submission',
        unexpected: ['plugin_display_name_too_long'],
      });
    });

    it.effect('does not repeat the submission limits on a text already refused', () => {
      return expectInterface({
        expected: ['plugin_display_name_too_long'],
        fields: {
          displayName: repeated('n', 81),
        },
        target: 'submission',
        unexpected: ['submission_display_name_too_long'],
      });
    });

    it.effect('allows several lines only in the long description', () => {
      return expectInterface({
        expected: ['plugin_display_name_character_unsupported'],
        fields: {
          displayName: 'two\nlines',
          longDescription: 'two\nlines',
        },
        unexpected: ['plugin_long_description_character_unsupported'],
      });
    });
  });

  describe('listing category', () => {
    it.effect('accepts a known category and none in a package', () => {
      return Effect.gen(function* () {
        yield* expectInterface({
          fields: {
            category: 'Finance',
          },
          unexpected: ['plugin_category_unknown'],
        });
        yield* expectInterface({
          fields: {
            category: null,
          },
          unexpected: ['plugin_category_unknown', 'submission_category_required'],
        });
      });
    });

    it.effect('reports an unknown category', () => {
      return Effect.gen(function* () {
        yield* expectInterface({
          expected: ['plugin_category_unknown'],
          fields: {
            category: 'Gardening',
          },
        });
        yield* expectInterface({
          expected: ['plugin_category_wrong_type'],
          fields: {
            category: 3,
          },
        });
      });
    });

    it.effect('requires a category at submission', () => {
      return expectInterface({
        expected: ['submission_category_required'],
        fields: {
          category: null,
        },
        target: 'submission',
      });
    });
  });

  describe('listing capabilities', () => {
    it.effect('accepts no capabilities and a short list', () => {
      return Effect.gen(function* () {
        yield* expectInterface({
          fields: {
            capabilities: null,
          },
          unexpected: ['plugin_capabilities_wrong_type'],
        });
        yield* expectInterface({
          fields: {
            capabilities: ['Read', 'Write'],
          },
          unexpected: ['plugin_capability_wrong_type'],
        });
      });
    });

    it.effect('reports capabilities that are no list', () => {
      return expectInterface({
        expected: ['plugin_capabilities_wrong_type'],
        fields: {
          capabilities: 'Read',
        },
      });
    });

    it.effect('reports more than twenty capabilities', () => {
      return Effect.gen(function* () {
        const many = Array.makeBy(21, (index) => {
          return `Capability ${index}`;
        });

        yield* expectInterface({
          expected: ['plugin_capabilities_too_many'],
          fields: {
            capabilities: many,
          },
        });
      });
    });

    it.effect('reports a capability that is no short line', () => {
      return Effect.gen(function* () {
        yield* expectInterface({
          expected: ['plugin_capability_wrong_type'],
          fields: {
            capabilities: [1],
          },
        });
        yield* expectInterface({
          expected: ['plugin_capability_too_long'],
          fields: {
            capabilities: [repeated('x', 121)],
          },
        });
      });
    });
  });
});
