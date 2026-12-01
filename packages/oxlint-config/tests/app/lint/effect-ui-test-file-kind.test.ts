import { effectUiTestFileKind } from '#src/app/lint/effect-ui-test-file-kind.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

/**
 * A play driven outside a play file.
 */
const PLAY_ERROR = {
  data: {
    suffix: '.play.test.ts',
  },
  messageId: 'misplacedTest',
};

/**
 * A scene rendered outside a scene file.
 */
const SCENE_ERROR = {
  data: {
    suffix: '.scene.test.ts',
  },
  messageId: 'misplacedTest',
};

/**
 * A story run outside a story file.
 */
const STORY_ERROR = {
  data: {
    suffix: '.story.test.ts',
  },
  messageId: 'misplacedTest',
};

/**
 * A layer opened in a file of a kind that takes none.
 */
const LAYER_ERROR = {
  messageId: 'layerInLayerlessFile',
};

/**
 * The imports of the drivers.
 */
const DRIVERS = "import { HtmlPlay, HtmlScene, ssr } from '@effect/ui/html/testing';\nimport { Story } from '@effect/ui/testing';\n";

/**
 * The options of a configuration that lists `libraryScene` as a scene helper.
 */
const HELPER_OPTIONS = [
  {
    sceneHelpers: ['libraryScene'],
  },
];

ruleTester.run('studio/effect-ui-test-file-kind', effectUiTestFileKind, {
  invalid: [
    {
      code: "import { layer } from '@effect/vitest';\nlayer(TestLayer)('story', (it) => {});",
      errors: [LAYER_ERROR],
      filename: 'tests/ui/card/card.story.test.ts',
    },
    {
      code: "import { it } from '@effect/vitest';\nit.layer(TestLayer)('scene', (it) => {});",
      errors: [LAYER_ERROR],
      filename: 'tests/ui/card/card.scene.test.ts',
    },
    {
      code: `${DRIVERS}HtmlPlay.make(Card, props);`,
      errors: [PLAY_ERROR],
      filename: 'tests/ui/card/card.test.ts',
    },
    {
      code: `${DRIVERS}HtmlScene.make(Card, props);`,
      errors: [SCENE_ERROR],
      filename: 'tests/ui/card/card.play.test.ts',
    },
    {
      code: `${DRIVERS}Story.make(Card, props);`,
      errors: [STORY_ERROR],
      filename: 'tests/ui/card/card.scene.test.ts',
    },
    {
      code: "import { HtmlScene as Scene } from '@effect/ui/html/testing';\nScene.make(Card, props);",
      errors: [SCENE_ERROR],
      filename: 'tests/ui/card/card.test.ts',
    },
    {
      code: "import * as Testing from '@effect/ui/html/testing';\nTesting.HtmlPlay.make(Card, props);",
      errors: [PLAY_ERROR],
      filename: 'tests/ui/card/card.scene.test.ts',
    },
    {
      code: 'libraryScene(page);',
      errors: [SCENE_ERROR],
      filename: 'tests/ui/page/page.test.ts',
      options: HELPER_OPTIONS,
    },
    {
      code: `${DRIVERS}HtmlPlay.make(Card, props);\nHtmlScene.make(Card, props);`,
      errors: [SCENE_ERROR],
      filename: 'tests/ui/card/card.play.test.ts',
    },
  ],
  valid: [
    {
      code: "import { layer } from '@effect/vitest';\nlayer(TestLayer)('play', (it) => {});",
      filename: 'tests/ui/card/card.play.test.ts',
    },
    {
      code: "import { describe, it } from '@effect/vitest';\ndescribe('scene', () => {});",
      filename: 'tests/ui/card/card.scene.test.ts',
    },
    {
      code: `${DRIVERS}HtmlPlay.make(Card, props);`,
      filename: 'tests/ui/card/card.play.test.ts',
    },
    {
      code: `${DRIVERS}HtmlScene.make(Card, props);`,
      filename: 'tests/ui/card/card.scene.test.ts',
    },
    {
      code: `${DRIVERS}Story.make(Card, props);`,
      filename: 'tests/ui/card/card.story.test.ts',
    },
    {
      code: `${DRIVERS}ssr(Card, props);`,
      filename: 'tests/ui/card/card.test.ts',
    },
    {
      code: `${DRIVERS}HtmlScene.make(Card, props);`,
      filename: 'tests/helpers/card-scenes.ts',
    },
    {
      code: 'libraryScene(page);',
      filename: 'tests/ui/page/page.scene.test.ts',
      options: HELPER_OPTIONS,
    },
    {
      code: 'libraryScene(page);',
      filename: 'tests/ui/page/page.test.ts',
    },
    {
      code: 'const Story = { make: () => 1 };\nStory.make(Card, props);',
      filename: 'tests/ui/card/card.test.ts',
    },
  ],
});
