import { Array, Function, Match, Option, pipe, Predicate, String } from 'effect';
import { defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { identifierName } from '../../shared/lib/effect-source-scope.ts';
import { EFFECT_UI } from '../../shared/lib/effect-ui-components.ts';
import { importedPath, packageImports, type PackageImports } from '../../shared/lib/module-imports.ts';

/**
 * The constructor of a union of messages or events below the package.
 */
const TAGGED_ENUM = 'UiSchema.TaggedEnum';

/**
 * The binding of a component's messages or events: `NoteEditorMessage`, `SelectEvents`.
 */
const MESSAGES_BINDING = /(?:Message|Messages|Events)$/u;

/**
 * The first word of a tag in Pascal case: `Clicked` of `ClickedDiscard`.
 */
const FIRST_WORD = /^[A-Z][a-z]*/u;

/**
 * Past-tense verbs that do not end in `-ed`, which a fact may start with.
 */
const IRREGULAR_PAST_TENSES: readonly string[] = [
  'Began',
  'Bought',
  'Brought',
  'Built',
  'Caught',
  'Chose',
  'Drew',
  'Found',
  'Gave',
  'Got',
  'Held',
  'Hid',
  'Kept',
  'Left',
  'Lost',
  'Made',
  'Met',
  'Ran',
  'Sent',
  'Saw',
  'Shown',
  'Spun',
  'Swept',
  'Took',
  'Threw',
  'Tore',
  'Won',
  'Wrote',
];

/**
 * Present-tense verbs that end in `-ed`, which read as instructions.
 */
const PRESENT_TENSES_IN_ED: readonly string[] = ['Bleed', 'Breed', 'Embed', 'Exceed', 'Feed', 'Heed', 'Need', 'Proceed', 'Seed', 'Shed', 'Shred', 'Speed', 'Succeed', 'Wed', 'Weed'];

/**
 * Whether a word ends in `ed` and is not one of the present-tense words that do.
 */
const isRegularPast: Predicate.Predicate<string> = pipe(
  String.endsWith('ed'),
  Predicate.and((word) => {
    return !Array.contains(PRESENT_TENSES_IN_ED, word);
  }),
);

/**
 * Whether a word reads as a past-tense verb.
 */
const isPastTense = (word: string): boolean => {
  return Array.contains(IRREGULAR_PAST_TENSES, word) || isRegularPast(word);
};

/**
 * The tag a property of the union names, written as an identifier or a string.
 */
const tagName = (property: ESTree.ObjectExpression['properties'][number]): Option.Option<string> => {
  if (property.type !== 'Property' || property.computed) {
    return Option.none();
  }

  return Match.value(property.key).pipe(
    Match.discriminator('type')('Identifier', (identifier) => {
      return Option.some(identifier.name);
    }),
    Match.discriminator('type')('Literal', (literal) => {
      return Option.liftPredicate(literal.value, Predicate.isString);
    }),
    Match.orElse(() => {
      return Option.none();
    }),
  );
};

/**
 * Whether a tag starts with a word that does not read as past tense.
 */
const isInstruction = (tag: string): boolean => {
  return Option.match(Option.fromNullishOr(FIRST_WORD.exec(tag)), {
    onNone: Function.constTrue,
    onSome: ([word]) => {
      return !isPastTense(word);
    },
  });
};

/**
 * Whether a node declares a name ending in `Message`, `Messages` or `Events`.
 */
const isMessagesBinding = (node: ESTree.Node): boolean => {
  return Match.value(node).pipe(
    Match.discriminator('type')('VariableDeclarator', ({ id }) => {
      return Option.exists(identifierName(id), (name) => {
        return MESSAGES_BINDING.test(name);
      });
    }),
    Match.orElse(Function.constFalse),
  );
};

/**
 * Whether a call builds a component's messages or events: `UiSchema.TaggedEnum` bound to a name ending in `Message`,
 * `Messages` or `Events`.
 */
const isMessageUnion = (imports: PackageImports, node: ESTree.CallExpression): boolean => {
  return Option.contains(importedPath(imports, node.callee), TAGGED_ENUM) && isMessagesBinding(node.parent);
};

/**
 * Requires every tag of a component's messages and events to start with a past-tense verb, since a message is a fact
 * about what happened, never an instruction: `ClickedDiscard`, `SucceededSaveNote`, `RequestedClose`, `KeptGroup`.
 */
export const pastTenseMessages = defineRule({
  create: (context) => {
    const imports = packageImports(context.sourceCode.ast, EFFECT_UI);

    return {
      CallExpression: (node) => {
        const members = Option.filter(Array.head(node.arguments), (argument): argument is ESTree.ObjectExpression => {
          return argument.type === 'ObjectExpression';
        });

        if (!isMessageUnion(imports, node) || Option.isNone(members)) {
          return;
        }

        Array.forEach(members.value.properties, (property) => {
          Option.match(Option.filter(tagName(property), isInstruction), {
            onNone: Function.constVoid,
            onSome: (tag) => {
              context.report({
                data: {
                  tag,
                },
                messageId: 'instructionTag',
                node: property,
              });
            },
          });
        });
      },
    };
  },
  meta: {
    docs: {
      description: 'Require the tags of Effect UI messages and events to start with a past-tense verb.',
    },
    messages: {
      instructionTag: '`{{tag}}` reads as an instruction. Name the fact that happened, verb first in the past tense: `ClickedDiscard`, `SucceededSaveNote`, `RequestedClose`.',
    },
    type: 'suggestion',
  },
});
