import { NodeServices } from '@effect/platform-node';
import { Effect, Option, pipe, String } from 'effect';

import { projectTerms } from '#src/shared/lib/project-glossary.ts';
import { linkFirstUses, linkUsesPerSection, type MarkdownNode } from '#src/shared/model/glossary-links.ts';
import { GLOSSARY_FILE } from '#src/shared/model/glossary.ts';

/**
 * The folder of a docs app the pages lie in, as a page's path holds it.
 */
const CONTENT_FOLDER = '/content/docs/';

/**
 * The file a remark plugin transforms, as far as it reads it: its path.
 */
interface TransformedFile {
  readonly path?: string;
}

/**
 * A page's syntax tree with the terms of its project's glossary linked to the Glossary page: each where the page first
 * uses it, and on the Glossary page itself where each entry does. A file outside a content folder is left alone.
 */
const linkTerms = Effect.fn('linkTerms')(function* (tree: MarkdownNode, file: string) {
  const position = pipe(file, String.lastIndexOf(CONTENT_FOLDER));

  if (Option.isNone(position)) {
    return tree;
  }

  const terms = yield* projectTerms(pipe(file, String.slice(0, position.value + CONTENT_FOLDER.length)));

  if (pipe(file, String.endsWith(String.concat(CONTENT_FOLDER, GLOSSARY_FILE)))) {
    return linkUsesPerSection(tree, terms);
  }

  return linkFirstUses(tree, terms);
});

/**
 * The remark plugin that links the terms of a project's `GLOSSARY.md`, which it finds from the path of the page.
 */
export const remarkGlossaryLinks = () => {
  return (tree: MarkdownNode, file: TransformedFile) => {
    return linkTerms(tree, file.path ?? '').pipe(Effect.provide(NodeServices.layer), Effect.runPromise);
  };
};
