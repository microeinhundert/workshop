import { Array } from 'effect';
import type { ReactElement, ReactNode } from 'react';

import type { Token } from '#.storybook/token-groups.ts';

/**
 * Props of {@link TokenList}.
 */
interface TokenListProps {
  /**
   * What shows the token, over its name.
   */
  readonly show: (token: Token) => ReactNode;
  readonly tokens: readonly Token[];
}

/**
 * Tokens one below the other, each with its name, what the stylesheet writes, and what shows it.
 */
export const TokenList = ({ show, tokens }: TokenListProps): ReactElement => {
  return (
    <ul className="sheet-tokens">
      {Array.map(tokens, (token) => {
        return (
          <li className="sheet-token" key={token.name}>
            <div className="sheet-token-words">
              <code className="sheet-token-name">{token.name}</code>
              <code className="sheet-token-value">{token.value}</code>
            </div>
            {show(token)}
          </li>
        );
      })}
    </ul>
  );
};
