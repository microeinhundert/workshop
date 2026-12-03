import type { Schema } from 'effect';

/**
 * A union of two messages told apart by `kind`, the second one's `fix` a property neither may have.
 */
export const TAGGED: Schema.Json = {
  anyOf: [
    {
      properties: {
        fix: {
          not: {},
        },
        kind: {
          enum: ['Allow'],
        },
      },
      type: 'object',
    },
    {
      properties: {
        kind: {
          enum: ['Deny'],
        },
        reason: {
          description: 'Why it is refused.',
          type: 'string',
        },
      },
      type: 'object',
    },
  ],
};

/**
 * An object with a required name, an optional count bounded below, and a record of labels by name.
 */
export const OPTIONS: Schema.Json = {
  properties: {
    count: {
      description: 'How many to keep; all of them when absent.',
      minimum: -9_007_199_254_740_991,
      type: 'integer',
    },
    labels: {
      additionalProperties: {
        examples: ['red'],
        type: 'string',
      },
      examples: [{ urgent: 'blue' }],
      type: 'object',
    },
    name: {
      description: "The step's name.",
      examples: ['lint'],
      type: 'string',
    },
    size: {
      exclusiveMinimum: 0,
      type: 'number',
    },
  },
  type: 'object',
};

/**
 * A recursive tree, whose children are trees, defined under a name its references escape (`/` as `~1`).
 */
export const TREE: Schema.Json = {
  $defs: {
    'trees/Tree': {
      properties: {
        children: {
          items: {
            $ref: '#/$defs/trees~1Tree',
          },
          type: 'array',
        },
        label: {
          description: 'The label.',
          type: 'string',
        },
      },
      type: 'object',
    },
  },
  $ref: '#/$defs/trees~1Tree',
};
