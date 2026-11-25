import { beforeEach, vi } from '@effect/vitest';
import { Array, Option, Predicate, String } from 'effect';

/**
 * A rule wrapped in a cascade layer block, with the rules inside it as its first group.
 */
const LAYER_BLOCK = /^@layer[^{]+\{(?<rules>[\s\S]*)\}\s*$/u;

/**
 * The rules inside a cascade layer block, or the rule itself when it stands in no layer.
 */
const unlayered = (rule: string) => {
  return String.match(LAYER_BLOCK)(rule).pipe(
    Option.flatMap((match) => {
      return Array.get(match, 1);
    }),
    Option.getOrElse(() => {
      return rule;
    }),
  );
};

/**
 * Lets happy-dom take the styles Remix's UI kit inserts for every test that renders into a document: happy-dom's
 * stylesheet parser rejects a cascade layer block (`@layer name { … }`), which the kit wraps each inserted rule in, so
 * a rule it rejects is inserted without its layer. Tests outside a document are left alone; Vitest restores the
 * native stylesheet after each test.
 */
beforeEach(() => {
  if (!Predicate.hasProperty(globalThis, 'CSSStyleSheet')) {
    return;
  }

  vi.stubGlobal(
    'CSSStyleSheet',
    class extends CSSStyleSheet {
      /**
       * Inserts the rule, or the rules inside its cascade layer when happy-dom cannot parse the layer.
       */
      override insertRule(rule: string, index?: number) {
        try {
          return super.insertRule(rule, index);
        } catch {
          return super.insertRule(unlayered(rule), index);
        }
      }
    },
  );
});
