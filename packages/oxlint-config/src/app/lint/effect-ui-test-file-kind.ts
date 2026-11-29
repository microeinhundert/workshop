import { Array, Option, pipe, Predicate, String } from 'effect';
import { defineRule, type ESTree, type Options } from 'vite-plus/lint/plugins';

import { isKeyOf } from '../../shared/lib/key-of.ts';
import { packageReferences, referencePath, type References } from '../../shared/lib/references.ts';

/**
 * The package whose test drivers decide a test file's kind.
 */
const EFFECT_UI = '@effect/ui';

/**
 * The suffix of the file each driver of `@effect/ui` belongs in, by the driver's path below the package.
 */
const DRIVER_SUFFIXES = {
  'html.testing.HtmlPlay.make': '.play.test.ts',
  'html.testing.HtmlScene.make': '.scene.test.ts',
  'testing.Story.make': '.story.test.ts',
} satisfies {
  readonly [key: string]: string;
};

/**
 * The suffix of the files the rule lints.
 */
const TEST_SUFFIX = '.test.ts';

/**
 * The suffix of a scene file, which the configured scene helpers belong in.
 */
const SCENE_SUFFIX = '.scene.test.ts';

/**
 * The names of the helpers the rule options list as built on `HtmlScene.make`, such as `libraryScene`.
 */
const sceneHelpers = (option: Options[number] | undefined): readonly string[] => {
  if (!Predicate.hasProperty(option, 'sceneHelpers') || !Array.isArray(option.sceneHelpers)) {
    return [];
  }

  return Array.filter(option.sceneHelpers, Predicate.isString);
};

/**
 * The suffix of the file a call's driver belongs in: a driver of `@effect/ui` under any local name, or a configured
 * scene helper; none for any other call.
 */
const expectedSuffix = (references: References, helpers: readonly string[], callee: ESTree.Node): Option.Option<string> => {
  if (callee.type === 'Identifier' && Array.contains(helpers, callee.name)) {
    return Option.some(SCENE_SUFFIX);
  }

  return Option.flatMap(referencePath(references, callee), (path) => {
    return Option.map(Option.liftPredicate(path, isKeyOf(DRIVER_SUFFIXES)), (known) => {
      return DRIVER_SUFFIXES[known];
    });
  });
};

/**
 * Keeps each Effect UI test in the file of its kind: a file that drives `HtmlPlay.make` ends in `.play.test.ts`, one
 * that renders `HtmlScene.make` (or a scene helper the options list) ends in `.scene.test.ts`, and one that runs
 * `Story.make` ends in `.story.test.ts`; server-rendered views and plain tests stay in the module's `.test.ts`. A file
 * of one kind then needs the services of that kind only, and its name says how its tests run.
 */
export const effectUiTestFileKind = defineRule({
  create: (context) => {
    const references = packageReferences(context.sourceCode, EFFECT_UI);
    const helpers = sceneHelpers(context.options[0]);

    return {
      CallExpression: (node) => {
        const misplaced = Option.filter(expectedSuffix(references, helpers, node.callee), (suffix) => {
          return pipe(context.filename, String.endsWith(TEST_SUFFIX)) && !pipe(context.filename, String.endsWith(suffix));
        });

        if (Option.isNone(misplaced)) {
          return;
        }

        context.report({
          data: {
            suffix: misplaced.value,
          },
          messageId: 'misplacedTest',
          node: node.callee,
        });
      },
    };
  },
  meta: {
    defaultOptions: [
      {
        sceneHelpers: [],
      },
    ],
    docs: {
      description: 'Require each Effect UI play, scene and story test to live in the test file of its kind.',
    },
    messages: {
      misplacedTest: "This test belongs in a file ending in `{{suffix}}`; move it to the module's test file of that kind.",
    },
    schema: [
      {
        additionalProperties: false,
        properties: {
          sceneHelpers: {
            items: {
              type: 'string',
            },
            type: 'array',
          },
        },
        type: 'object',
      },
    ],
    type: 'problem',
  },
});
