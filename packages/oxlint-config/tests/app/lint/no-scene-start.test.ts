import { noSceneStart } from '#src/app/lint/no-scene-start.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

/**
 * The diagnostic of a started scene.
 */
const ERROR = {
  messageId: 'sceneStart',
};

ruleTester.run('studio/no-scene-start', noSceneStart, {
  invalid: [
    {
      code: "import { HtmlScene } from '@effect/ui/html/testing';\nconst scene = HtmlScene.start(Card, props);",
      errors: [ERROR],
      name: 'HtmlScene.start',
    },
    {
      code: "import { Scene } from '@effect/ui/testing';\nconst scene = Scene.start(Card, props);",
      errors: [ERROR],
      name: 'Scene.start',
    },
    {
      code: "import { Story } from '@effect/ui/testing';\nconst story = Story.start(Card, props);",
      errors: [ERROR],
      name: 'Story.start',
    },
    {
      code: "import * as HtmlScene from '@effect/ui/html/testing/HtmlScene';\nconst scene = HtmlScene.start(Card, props);",
      errors: [ERROR],
      name: 'a namespace import of the HtmlScene module',
    },
    {
      code: "import { start } from '@effect/ui/testing/Scene';\nconst scene = start(Card, props);",
      errors: [ERROR],
      name: 'a named import of Scene.start',
    },
    {
      code: "import { HtmlScene } from '@effect/ui/html/testing';\nconst { start } = HtmlScene;\nconst scene = start(Card, props);",
      errors: [ERROR],
      name: 'a destructured HtmlScene.start',
    },
  ],
  valid: [
    {
      code: "import { HtmlScene } from '@effect/ui/html/testing';\nit.effect('renders', () => Effect.gen(function* () { const scene = yield* HtmlScene.make(Card, props); }));",
      name: 'HtmlScene.make',
    },
    {
      code: "import { Scene } from '@effect/ui/testing';\nconst scene = Scene.make(Card, props);",
      name: 'Scene.make',
    },
    {
      code: "import { Story } from '@effect/ui/testing';\nconst story = Story.make(Card, props);",
      name: 'Story.make',
    },
    {
      code: 'const scene = HtmlScene.start(Card, props);',
      name: 'an undeclared HtmlScene',
    },
    {
      code: "import { HtmlScene } from 'other';\nconst scene = HtmlScene.start(Card, props);",
      name: 'an HtmlScene of another package',
    },
  ],
});
