import type { OxlintConfig } from 'vite-plus/lint';

/**
 * The sorting rules of `eslint-plugin-perfectionist` the preset enables, every one an error.
 */
export const PERFECTIONIST_RULES: NonNullable<OxlintConfig['rules']> = {
  'perfectionist/sort-array-includes': 'error',
  'perfectionist/sort-classes': 'error',
  'perfectionist/sort-decorators': 'error',
  'perfectionist/sort-enums': 'error',
  'perfectionist/sort-export-attributes': 'error',
  // A re-export carries no documentation of its own, so a block comment above one heads the module or a group of
  // re-exports; as a partition it stays where it is, where the fix would otherwise move an entry's header comment down
  // with the first re-export it sorts.
  'perfectionist/sort-exports': [
    'error',
    {
      partitionByComment: {
        block: true,
      },
    },
  ],
  'perfectionist/sort-heritage-clauses': 'error',
  'perfectionist/sort-import-attributes': 'error',
  'perfectionist/sort-interfaces': 'error',
  'perfectionist/sort-intersection-types': 'error',
  'perfectionist/sort-named-exports': 'error',
  'perfectionist/sort-named-imports': 'error',
  'perfectionist/sort-object-types': 'error',
  // An object whose documentation (the comment right above its declaration) says `Key order matters.` is left as
  // written, since its fix would reorder keys whose order carries meaning, such as a ranked role map; every other
  // object is sorted. The first options whose `useConfigurationIf` matches apply.
  'perfectionist/sort-objects': [
    'error',
    {
      type: 'unsorted',
      useConfigurationIf: {
        declarationCommentMatchesPattern: 'Key order matters\\.',
      },
    },
    {},
  ],
  'perfectionist/sort-switch-case': 'error',
  'perfectionist/sort-union-types': 'error',
  'perfectionist/sort-variable-declarations': 'error',
};
