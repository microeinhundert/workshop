import { assert, describe, it } from '@effect/vitest';

import { componentNamePrefix } from '#src/app/lint/component-name-prefix.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';
import { messageOf } from '#tests/helpers/message-of.ts';

/**
 * The import of the HTML component constructor.
 */
const HTML = "import { Html } from '@effect/ui/html';\n";

describe('house/component-name-prefix', () => {
  it('names the form of a kit wrapper whose name would clash: the module head plus a role word', () => {
    const message = messageOf(componentNamePrefix, 'foreignPrefix');

    assert.include(message, 'kit component');
    assert.include(message, '`{{head}}Control`');
  });
});

ruleTester.run('house/component-name-prefix', componentNamePrefix, {
  invalid: [
    {
      code: `${HTML}export default Html.component({ name: 'Other' }).make({ view });`,
      errors: [
        {
          data: {
            head: 'ConnectionCard',
            name: 'Other',
          },
          messageId: 'foreignName',
        },
      ],
      filename: 'src/ui/connection-card/connection-card.ts',
      name: 'a component in the default export',
    },
    {
      code: `${HTML}export const cards = { card: Html.component({ name: 'Other' }).make({ view }) };`,
      errors: [
        {
          data: {
            head: 'ConnectionCard',
            name: 'Other',
          },
          messageId: 'foreignName',
        },
      ],
      filename: 'src/ui/connection-card/connection-card.ts',
      name: 'a component in an object property',
    },
    {
      code: 'const CardTop = (h, view) => { return h.div.class(styles.top); };',
      errors: [
        {
          data: {
            head: 'ConnectionCard',
            name: 'CardTop',
          },
          messageId: 'foreignPrefix',
        },
      ],
      filename: 'src/ui/connection-card/connection-card.ts',
    },
    {
      code: 'export const ViewerStages = (h) => { return h.div; };\nfunction Strip(h) { return h.ul; }',
      errors: [
        {
          data: {
            head: 'ViewerStage',
            name: 'ViewerStages',
          },
          messageId: 'foreignPrefix',
        },
        {
          data: {
            head: 'ViewerStage',
            name: 'Strip',
          },
          messageId: 'foreignPrefix',
        },
      ],
      filename: 'src/ui/viewer-stage/viewer-stage.ts',
    },
    {
      code: `${HTML}export const ConnectionPageNoDeps = Html.component({ name: 'ConnectionPage' }).make({ view });`,
      errors: [
        {
          data: {
            head: 'Connection',
            name: 'ConnectionPage',
          },
          messageId: 'foreignName',
        },
      ],
      filename: 'src/ui/connection/connection.ts',
    },
    {
      code: `${HTML}const NAME = 'ConnectionPage';\nexport const ConnectionNoDeps = Html.component({ name: NAME }).make({ view });`,
      errors: [
        {
          data: {
            head: 'Connection',
            name: 'ConnectionPage',
          },
          messageId: 'foreignName',
        },
      ],
      filename: 'src/ui/connection/connection.ts',
      name: 'a name bound to a const',
    },
    {
      code: `${HTML}const NAME = 'ConnectionPage' as const;\nexport const ConnectionNoDeps = Html.component({ name: NAME }).make({ view });`,
      errors: [
        {
          data: {
            head: 'Connection',
            name: 'ConnectionPage',
          },
          messageId: 'foreignName',
        },
      ],
      filename: 'src/ui/connection/connection.ts',
      name: 'a name bound to a const with as const',
    },
    {
      code: `${HTML}export const ConnectionNoDeps = Html.component({ name: 'ConnectionPage' } as Definition).make({ view });`,
      errors: [
        {
          data: {
            head: 'Connection',
            name: 'ConnectionPage',
          },
          messageId: 'foreignName',
        },
      ],
      filename: 'src/ui/connection/connection.ts',
      name: 'a definition object wrapped in as',
    },
    {
      code: `${HTML}export const ConnectionNoDeps = Html.component({ name: \`ConnectionPage\` } satisfies Definition).make({ view });`,
      errors: [
        {
          data: {
            head: 'Connection',
            name: 'ConnectionPage',
          },
          messageId: 'foreignName',
        },
      ],
      filename: 'src/ui/connection/connection.ts',
      name: 'a template name in a definition object wrapped in satisfies',
    },
    {
      code: 'const ToneMark = (h, tone) => { return Match.value(tone).pipe(Match.orElse(() => { return Spinner(h); })); };',
      errors: [
        {
          data: {
            head: 'Toasts',
            name: 'ToneMark',
          },
          messageId: 'foreignPrefix',
        },
      ],
      filename: 'src/shared/ui/toasts/toasts.ts',
    },
    {
      code: 'export const OtherPart = (h) => { return h.div; };',
      errors: [
        {
          data: {
            head: 'GroupPageContent',
            name: 'OtherPart',
          },
          messageId: 'foreignPrefix',
        },
      ],
      filename: 'src/pages/groups/group-page/group-page-content.ts',
    },
    {
      code: 'export const GroupPageViewer = (h) => { return h.div; };',
      errors: [
        {
          data: {
            head: 'ResultViewer',
            name: 'GroupPageViewer',
          },
          messageId: 'foreignPrefix',
        },
      ],
      filename: 'src/ui/result-viewer.ts',
    },
  ],
  valid: [
    {
      code: `${HTML}const NAME = 'Connection';\nexport const ConnectionNoDeps = Html.component({ name: NAME } as Definition).make({ view });`,
      filename: 'src/ui/connection/connection.ts',
    },
    {
      code: `${HTML}let name = 'ConnectionPage';\nexport const ConnectionNoDeps = Html.component({ name }).make({ view });`,
      filename: 'src/ui/connection/connection.ts',
    },
    {
      code: 'export const ViewerStage = (h) => { return h.div; };\nconst ViewerStageArrow = (h, options) => { return h.button; };',
      filename: 'src/ui/viewer-stage/viewer-stage.ts',
    },
    {
      code: `${HTML}export const GroupPageNoDeps = Html.component({ name: 'GroupPage' }).make({ view });\nexport const GroupPage = GroupPageNoDeps.pipe(provide);`,
      filename: 'src/pages/groups/group-page/group-page.ts',
    },
    {
      code: 'export const GroupPageViewer = (h) => { return h.div; };\nconst GroupPageViewerImage = (h) => { return h.img; };',
      filename: 'src/pages/groups/group-page/group-page-viewer.ts',
    },
    {
      code: 'const viewerLabel = (h) => { return []; };\nconst ConnectionCardTop = (h) => { return h.div; };',
      filename: 'src/ui/connection-card/connection-card.ts',
    },
    {
      code: 'const Other = (view) => { return view.title; };',
      filename: 'src/ui/connection-card/connection-card.ts',
    },
  ],
});
