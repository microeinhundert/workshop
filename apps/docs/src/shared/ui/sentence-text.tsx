import { Array } from 'effect';
import { createElement, Fragment, type ReactElement, type ReactNode } from 'react';

import { inlineCodeParts } from '#src/shared/model/inline-code.ts';

/**
 * The pieces of a text one after the other. A piece is known by its place alone, since the same words may stand twice,
 * and it never moves, so React takes each as a child of its own and needs no key.
 */
export const inOrder = (pieces: readonly ReactNode[]): ReactElement => {
  return createElement(Fragment, null, ...pieces);
};

/**
 * Props of {@link SentenceText}: a sentence of the project, with what it quotes as code between backticks.
 */
interface SentenceTextProps {
  readonly text: string;
}

/**
 * A sentence of the project outside a page's body, such as one of the
 * landing page or a page's description, what it quotes as code set as code.
 */
export const SentenceText = ({ text }: SentenceTextProps): ReactElement => {
  return inOrder(
    Array.map(inlineCodeParts(text), ({ isCode, text: part }) => {
      if (isCode) {
        return <code className="font-mono text-[0.9em] text-fd-foreground">{part}</code>;
      }

      return part;
    }),
  );
};
