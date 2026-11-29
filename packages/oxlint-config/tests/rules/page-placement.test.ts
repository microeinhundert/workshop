import { ruleTester } from '#src/rule-tester.ts';
import { pagePlacement } from '#src/rules/page-placement.ts';

/**
 * The import of the HTML component constructor.
 */
const HTML = "import { Html } from '@effect/ui/html';\n";

ruleTester.run('studio/page-placement', pagePlacement, {
  invalid: [
    {
      code: `${HTML}export const GroupFolderNoDeps = Html.component({ name: 'GroupFolder' }).make({ view });`,
      errors: [
        {
          messageId: 'missingPage',
        },
      ],
      filename: 'src/features/generations/pages/groups-page/groups-page.ts',
    },
    {
      code: "import { GroupPage } from '#src/features/results/pages/group-page/group-page.ts';",
      errors: [
        {
          data: {
            source: '#src/features/results/pages/group-page/group-page.ts',
          },
          messageId: 'pageImport',
        },
      ],
      filename: 'src/features/results/ui/group-composition/group-composition.ts',
    },
    {
      code: "import { groupPageProps } from '../pages/group-page/group-page-props.ts';",
      errors: [
        {
          messageId: 'pageImport',
        },
      ],
      filename: 'src/features/results/lib/group-route.ts',
    },
    {
      code: `${HTML}export const StudioPage = (h) => { return h.main; };\nexport const ResultPageNoDeps = Html.component({ name: 'ResultPage' }).make({ view });`,
      errors: [
        {
          data: {
            name: 'StudioPage',
          },
          messageId: 'pageInUi',
        },
        {
          data: {
            name: 'ResultPage',
          },
          messageId: 'pageInUi',
        },
      ],
      filename: 'src/app/ui/studio-app/studio-app.ts',
    },
  ],
  valid: [
    {
      code: `${HTML}export const GroupsPageNoDeps = Html.component({ name: 'GroupsPage' }).make({ view });`,
      filename: 'src/features/generations/pages/groups-page/groups-page.ts',
    },
    {
      code: "import { GroupPageMessage } from '#src/features/results/pages/group-page/group-page-messages.ts';\nexport const GroupPageContent = (h) => { return h.div; };",
      filename: 'src/features/results/pages/group-page/group-page-content.ts',
    },
    {
      code: "import { GroupPage } from '#src/features/results/pages/group-page/group-page.ts';",
      filename: 'src/app/ui/studio-app/studio-app.ts',
    },
    {
      code: "import { GroupPage } from '#src/features/results/pages/group-page/group-page.ts';",
      filename: 'tests/features/results/pages/group-page/group-page.test.ts',
    },
    {
      code: 'export const PageInset = (h) => { return h.div; };',
      filename: 'src/shared/ui/page-inset/page-inset.ts',
    },
  ],
});
