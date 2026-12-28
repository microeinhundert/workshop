import { Array, HashSet, Option, pipe, Predicate, String } from 'effect';
import { defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { isAnswer, isPredicateFunction, isPredicateType } from '../../shared/lib/effect/boolean-answers.ts';
import { enclosingBoundary } from '../../shared/lib/function-boundary.ts';
import { packageAndGlobalReferences, type References } from '../../shared/lib/references.ts';

/**
 * The verbs of a predicate's name that do not end in the `s` of the third person: `are` and `have` say something of
 * several things at once.
 */
const VERBS = HashSet.make('are', 'can', 'have', 'may', 'should');

/**
 * The words that end in `s` and are no verb in the present tense.
 */
const NO_VERBS = HashSet.make('ours', 'was');

/**
 * A verb in the third person: a word that ends in `s`, but in none of `access`, `process` or `status`.
 */
const THIRD_PERSON = /[^su]s$/u;

/**
 * The first word of a camelCase name; none for a name in capitals, which a constant that holds data has.
 */
const firstWord = (name: string): Option.Option<string> => {
  return Option.flatMap(String.match(name, /^[a-z]+/u), Array.head);
};

/**
 * The first word after the `use` of a hook's name, in lower case and an acronym as one word (`String.kebabCase`: `url`
 * of `useURLReady`); none for a name that is no hook's, such as `usesTabs`. As for React, a capital or a digit after
 * `use` makes a hook's name.
 */
const hookWord = (name: string): Option.Option<string> => {
  const match = String.match(name, /^use([A-Z0-9].*)$/u);

  return Option.map(Option.flatMap(match, Array.get(1)), (rest) => {
    return pipe(rest, String.kebabCase, String.split('-'), Array.headNonEmpty);
  });
};

/**
 * Whether a word is a verb in the present tense, as far as its spelling tells: a plural noun reads as one.
 */
const isPresentVerb = (word: string): boolean => {
  if (HashSet.has(NO_VERBS, word)) {
    return false;
  }

  return HashSet.has(VERBS, word) || THIRD_PERSON.test(word);
};

/**
 * The word of a name that has to be a verb and is none, with the message that says so.
 */
const misnaming = (name: string) => {
  const hook = hookWord(name);
  const messageId = Option.isSome(hook) ? 'hookName' : 'predicateName';

  const judged = Option.orElse(hook, () => {
    return firstWord(name);
  });

  return Option.map(Option.filter(judged, Predicate.not(isPresentVerb)), (word) => {
    return {
      messageId,
      word,
    };
  });
};

/**
 * Whether a binding is annotated with the type of a predicate.
 */
const isAnnotatedPredicate = (references: References, { id }: ESTree.VariableDeclarator): boolean => {
  return Option.exists(Option.fromNullishOr(id.typeAnnotation), ({ typeAnnotation }) => {
    return isPredicateType(references, typeAnnotation);
  });
};

/**
 * Whether what a binding is given is a predicate: a function that is one, or, in a module, a predicate joined or built
 * from others. What a function binds to such a call is mostly the answer itself.
 */
const isGivenPredicate = (references: References, declarator: ESTree.VariableDeclarator): boolean => {
  return Option.exists(Option.fromNullOr(declarator.init), (init) => {
    if (isPredicateFunction(references, init)) {
      return true;
    }

    return enclosingBoundary(declarator).type === 'Program' && isAnswer(references, init);
  });
};

/**
 * Whether a binding is a predicate, by its type or by what it is given.
 */
const isPredicateBinding = (references: References, declarator: ESTree.VariableDeclarator): boolean => {
  return isAnnotatedPredicate(references, declarator) || isGivenPredicate(references, declarator);
};

/**
 * Requires a predicate's name to say, with a verb in the present tense, what it says of its argument: `isOpen`,
 * `hasRoom`, `canWrite`, `namesFiles`, `startsWithSlash`, so that a branch reads as a sentence (`if
 * (namesFiles(linter))`). A name that starts with another word (`wasEnded`, `ranOutOfTime`, `onlyFiles`, `sameLine`,
 * `inScope`) reads as an event, a value or a command. A hook is judged by its name after `use`: `useIsNear`.
 *
 * It reports a function bound to a name whose return type is `boolean`, a type predicate or a predicate type, or, where
 * it has no return type, whose every returned value is an answer as written; a binding annotated `Predicate.Predicate`
 * or `Predicate.Refinement`; and a predicate a module builds from others (`pipe(isOpen, Predicate.and(isKnown))`). A
 * member of an object is left alone, since what reads the object often fixes its keys.
 */
export const predicateName = defineRule({
  create: (context) => {
    const references = packageAndGlobalReferences(context.sourceCode, 'effect');

    /**
     * Reports the name of a predicate that starts with no verb in the present tense.
     */
    const checkName = (id: ESTree.BindingIdentifier) => {
      const { name } = id;

      const misnamed = misnaming(name);

      if (Option.isSome(misnamed)) {
        context.report({
          data: {
            name,
            word: misnamed.value.word,
          },
          messageId: misnamed.value.messageId,
          node: id,
        });
      }
    };

    return {
      FunctionDeclaration: (node) => {
        if (Predicate.isNotNull(node.id) && isPredicateFunction(references, node)) {
          checkName(node.id);
        }
      },
      VariableDeclarator: (node) => {
        if (node.id.type === 'Identifier' && isPredicateBinding(references, node)) {
          checkName(node.id);
        }
      },
    };
  },
  meta: {
    docs: {
      description: 'Require the name of a predicate to start with a verb in the present tense: `isOpen`, `hasRoom`, `namesFiles`.',
    },
    messages: {
      hookName:
        '`{{name}}` is a hook whose name after `use` starts with `{{word}}`, which is no verb in the present tense. Keep the `use` and name what the answer says: `useIs…`, `useHas…`, `useCan…`, `useMay…`, `useShould…`, or `use` and another verb in the third person (`useMatches`). So `useNear` is `useIsNear`.',
      predicateName:
        '`{{name}}` starts with `{{word}}`, which is no verb in the present tense. Name a predicate for what it says of its argument: `is…`, `has…`, `can…`, `may…`, `should…`, or another verb in the third person (`namesFiles`, `startsWithSlash`). So `inScope` is `isInScope`, `sameLine` is `isSameLine`, `wasEnded` is `hasEnded` and `onlyFiles` is `holdsOnlyFiles`.',
    },
    type: 'suggestion',
  },
});
