import { defineRule } from 'vite-plus/lint/plugins';

import { EFFECT_UI } from '../../shared/lib/effect-ui/component-constructions.ts';
import { isReferenceTo, packageReferences } from '../../shared/lib/references.ts';

/**
 * The scene starters below the package, which render a scene without the end check of its scope.
 */
const SCENE_STARTERS: readonly string[] = ['html.testing.HtmlScene.start', 'testing.Scene.start', 'testing.Story.start'];

/**
 * Bans `HtmlScene.start`, `Scene.start` and `Story.start` in tests (the preset enables it for `tests/**`): a started
 * scene has no scope, so its end check never runs, and a mount the test did not acknowledge or a Command still pending
 * passes unnoticed (a started `Story` also skips its checks for pending work, queries without a result and events or
 * sends nobody acknowledged). A scene test builds its scene with `HtmlScene.make` inside `it.effect`, whose scope runs
 * the check when the case ends.
 */
export const noSceneStart = defineRule({
  create: (context) => {
    const references = packageReferences(context.sourceCode, EFFECT_UI);

    return {
      CallExpression: (node) => {
        if (!isReferenceTo(references, node.callee, SCENE_STARTERS)) {
          return;
        }

        context.report({
          messageId: 'sceneStart',
          node: node.callee,
        });
      },
    };
  },
  meta: {
    docs: {
      description: 'Disallow `HtmlScene.start`, `Scene.start` and `Story.start` in tests; build the scene with `HtmlScene.make` inside `it.effect`.',
    },
    messages: {
      sceneStart:
        'A started scene never runs its end check, so a mount the test did not acknowledge, a pending Command, a query without a result or an event or send nobody acknowledged passes unnoticed. Build the scene with `yield* HtmlScene.make(…)` (`Scene.make` or `Story.make`) inside `it.effect`, whose scope checks it when the case ends.',
    },
    type: 'problem',
  },
});
