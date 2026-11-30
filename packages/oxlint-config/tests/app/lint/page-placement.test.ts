import { pagePlacement } from '#src/app/lint/page-placement.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

/**
 * The import of the HTML component constructor.
 */
const HTML = "import { Html } from '@effect/ui/html';\n";

ruleTester.run('studio/page-placement', pagePlacement, {
  invalid: [
    {
      code: `${HTML}export default Html.component({ name: 'GroupFolder' }).make({ view });`,
      errors: [
        {
          messageId: 'missingPage',
        },
      ],
      filename: 'src/pages/groups/groups-page/groups-page.ts',
      name: 'a component in the default export',
    },
    {
      code: `${HTML}export const GroupFolderNoDeps = Html.component({ name: 'GroupFolder' }).make({ view });`,
      errors: [
        {
          messageId: 'missingPage',
        },
      ],
      filename: 'src/pages/groups/groups-page/groups-page.ts',
    },
    {
      code: "import { GroupPage } from '#src/pages/groups/group-page/group-page.ts';",
      errors: [
        {
          data: {
            source: '#src/pages/groups/group-page/group-page.ts',
          },
          messageId: 'pageImport',
        },
      ],
      filename: 'src/features/results/ui/group-composition/group-composition.ts',
    },
    {
      code: "import { groupPageProps } from '../../../pages/groups/group-page/group-page-props.ts';",
      errors: [
        {
          messageId: 'pageImport',
        },
      ],
      filename: 'src/features/results/lib/group-route.ts',
    },
    {
      code: "import { GroupPageMessage } from '#src/pages/groups/group-page/group-page-messages.ts';",
      errors: [
        {
          data: {
            source: '#src/pages/groups/group-page/group-page-messages.ts',
          },
          messageId: 'otherPageImport',
        },
      ],
      filename: 'src/pages/groups/groups-page/groups-page-messages.ts',
    },
    {
      code: "import { LibraryPageMessage } from '../../library/library-page/library-page-messages.ts';",
      errors: [
        {
          messageId: 'otherPageImport',
        },
      ],
      filename: 'src/pages/groups/group-page/group-page-viewer.ts',
    },
    {
      code: `${HTML}export const StudioPage = (h) => { return h.main; };\nexport const ResultPageNoDeps = Html.component({ name: 'ResultPage' }).make({ view });`,
      errors: [
        {
          data: {
            name: 'StudioPage',
          },
          messageId: 'pageOutsidePages',
        },
        {
          data: {
            name: 'ResultPage',
          },
          messageId: 'pageOutsidePages',
        },
      ],
      filename: 'src/app/ui/studio-app/studio-app.ts',
    },
    {
      code: `${HTML}export const GroupPageNoDeps = Html.component({ name: 'GroupPage' }).make({ view });`,
      errors: [
        {
          data: {
            name: 'GroupPage',
          },
          messageId: 'pageOutsidePages',
        },
      ],
      filename: 'src/features/results/pages/group-page/group-page.ts',
    },
    {
      code: "const page = import('#src/pages/groups/group-page/group-page.ts');",
      errors: [
        {
          data: {
            source: '#src/pages/groups/group-page/group-page.ts',
          },
          messageId: 'pageImport',
        },
      ],
      filename: 'src/features/results/lib/group-route.ts',
    },
    {
      code: 'const page = import(`../../../pages/groups/group-page/group-page.ts`);',
      errors: [
        {
          messageId: 'pageImport',
        },
      ],
      filename: 'src/features/results/lib/group-route.ts',
    },
    {
      code: "export { GroupPage } from '#src/pages/groups/group-page/group-page.ts';",
      errors: [
        {
          messageId: 'pageImport',
        },
      ],
      filename: 'src/features/results/ui/group-composition/group-composition.ts',
    },
    {
      code: "export * from '../../library/library-page/library-page-messages.ts';",
      errors: [
        {
          messageId: 'otherPageImport',
        },
      ],
      filename: 'src/pages/groups/group-page/group-page-viewer.ts',
    },
  ],
  valid: [
    {
      code: "const page = import('#src/pages/groups/group-page/group-page.ts');",
      filename: 'src/app/lib/routes.ts',
    },
    {
      code: 'const page = import(specifier);',
      filename: 'src/features/results/lib/group-route.ts',
    },
    {
      code: `${HTML}export const GroupsPageNoDeps = Html.component({ name: 'GroupsPage' }).make({ view });`,
      filename: 'src/pages/groups/groups-page/groups-page.ts',
    },
    {
      code: "import { GroupPageMessage } from '#src/pages/groups/group-page/group-page-messages.ts';\nexport const GroupPageContent = (h) => { return h.div; };",
      filename: 'src/pages/groups/group-page/group-page-content.ts',
    },
    {
      code: "import { GroupPageMessage } from './group-page-messages.ts';",
      filename: 'src/pages/groups/group-page/group-page-content.ts',
    },
    {
      code: "import { GroupHero } from '#src/features/results/ui/group-hero/group-hero.ts';",
      filename: 'src/pages/groups/group-page/group-page-content.ts',
    },
    {
      code: "import { GroupPage } from '#src/pages/groups/group-page/group-page.ts';",
      filename: 'src/app/ui/studio-app/studio-app.ts',
    },
    {
      code: "import { GroupPage } from '#src/pages/groups/group-page/group-page.ts';",
      filename: 'tests/pages/groups/group-page/group-page.test.ts',
    },
    {
      code: 'export const PageInset = (h) => { return h.div; };',
      filename: 'src/shared/ui/page-inset/page-inset.ts',
    },
    {
      code: 'export const GroupPageFixture = (h) => { return h.div; };',
      filename: 'tests/helpers/group-page-fixtures.ts',
    },
  ],
});
