import type { AdfNode } from '#src/features/jira/model/adf-markdown.ts';

/**
 * A text node with the given marks.
 */
export const text = (value: string, marks: AdfNode['marks'] = []): AdfNode => {
  return {
    marks,
    text: value,
    type: 'text',
  };
};

/**
 * A paragraph of the given inline nodes.
 */
export const paragraph = (...content: readonly AdfNode[]): AdfNode => {
  return {
    content,
    type: 'paragraph',
  };
};

/**
 * A document of the given blocks.
 */
export const doc = (...content: readonly AdfNode[]): AdfNode => {
  return {
    content,
    type: 'doc',
  };
};

/**
 * A list item holding one paragraph of the given text and the given nested blocks.
 */
export const item = (value: string, ...nested: readonly AdfNode[]): AdfNode => {
  return {
    content: [paragraph(text(value)), ...nested],
    type: 'listItem',
  };
};
