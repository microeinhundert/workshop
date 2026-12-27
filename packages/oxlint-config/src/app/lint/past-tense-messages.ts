import { Array, Function, Match, Option, pipe, Predicate, String } from 'effect';
import { defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { EFFECT_UI } from '../../shared/lib/effect-ui/component-constructions.ts';
import { identifierName } from '../../shared/lib/identifier-name.ts';
import { isNodeOfType } from '../../shared/lib/node-types.ts';
import { isReferenceTo, packageReferences, type References } from '../../shared/lib/references.ts';
import { staticKeyName } from '../../shared/lib/static-name.ts';
import { outermostTypedWrapper } from '../../shared/lib/typed-wrappers.ts';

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
  'Ate',
  'Became',
  'Began',
  'Bent',
  'Bit',
  'Blew',
  'Bought',
  'Broke',
  'Brought',
  'Built',
  'Came',
  'Caught',
  'Chose',
  'Dealt',
  'Did',
  'Drew',
  'Drove',
  'Dug',
  'Fell',
  'Felt',
  'Fled',
  'Flew',
  'Forgot',
  'Fought',
  'Found',
  'Froze',
  'Gave',
  'Got',
  'Grew',
  'Heard',
  'Held',
  'Hid',
  'Hung',
  'Kept',
  'Knew',
  'Laid',
  'Left',
  'Lent',
  'Lost',
  'Made',
  'Meant',
  'Met',
  'Paid',
  'Ran',
  'Rode',
  'Rose',
  'Said',
  'Sang',
  'Sat',
  'Saw',
  'Sent',
  'Shook',
  'Shown',
  'Slept',
  'Sold',
  'Spent',
  'Spoke',
  'Spun',
  'Stood',
  'Stole',
  'Struck',
  'Swept',
  'Taught',
  'Thought',
  'Threw',
  'Told',
  'Took',
  'Tore',
  'Understood',
  'Went',
  'Woke',
  'Won',
  'Wore',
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
 * The tag a property of the union names, written as an identifier, a string or a template without substitutions.
 */
const tagName = (property: ESTree.ObjectExpression['properties'][number]): Option.Option<string> => {
  return Match.value(property).pipe(
    Match.discriminator('type')('Property', staticKeyName),
    Match.orElse(() => {
      return Option.none();
    }),
  );
};

/**
 * Whether a tag starts with a word that does not read as past tense.
 */
const isInstruction = (tag: string): boolean => {
  return pipe(
    tag,
    String.match(FIRST_WORD),
    Option.match({
      onNone: Function.constTrue,
      onSome: ([word]) => {
        return !isPastTense(word);
      },
    }),
  );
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
 * `Messages` or `Events`, also through a type assertion or `satisfies`.
 */
const isMessageUnion = (references: References, node: ESTree.CallExpression): boolean => {
  return isReferenceTo(references, node.callee, [TAGGED_ENUM]) && Option.exists(Option.fromNullishOr(outermostTypedWrapper(node).parent), isMessagesBinding);
};

/**
 * Requires every tag of a component's messages and events to start with a past-tense verb, since a message is a fact
 * about what happened, never an instruction: `ClickedDiscard`, `SucceededSaveNote`, `RequestedClose`, `KeptGroup`.
 */
export const pastTenseMessages = defineRule({
  create: (context) => {
    const references = packageReferences(context.sourceCode, EFFECT_UI);

    return {
      CallExpression: (node) => {
        const members = Option.filter(Array.head(node.arguments), isNodeOfType('ObjectExpression'));

        if (!isMessageUnion(references, node) || Option.isNone(members)) {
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
