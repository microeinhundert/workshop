import { ruleTester } from '#src/rule-tester.ts';
import { componentFileKind } from '#src/rules/component-file-kind.ts';

/**
 * The import of the HTML component constructor.
 */
const HTML = "import { Html } from '@effect/ui/html';\n";

/**
 * A component definition.
 */
const DEFINITION = `${HTML}export const GroupPageNoDeps = Html.component({ name: 'GroupPage' }).make({ view });`;

ruleTester.run('studio/component-file-kind', componentFileKind, {
  invalid: [
    {
      code: DEFINITION,
      errors: [
        {
          messageId: 'misplacedComponent',
        },
      ],
      filename: 'src/app/ui/group-page.ts',
    },
    {
      code: `${HTML}export const LibraryViewerImagesNoDeps = Html.component({ name: 'LibraryViewerImages' }).make({ view });\nexport const LibraryViewerImagesTile = (h) => { return h.li; };`,
      errors: [
        {
          messageId: 'misplacedComponent',
        },
      ],
      filename: 'src/ui/library-viewer/library-viewer-images.ts',
    },
    {
      code: 'export const GroupPageStandIn = (h) => { return h.div; };',
      errors: [
        {
          data: {
            kind: 'stand-in',
            name: 'GroupPageStandIn',
          },
          messageId: 'viewInKind',
        },
      ],
      filename: 'src/pages/groups/group-page/group-page-stand-in.ts',
    },
    {
      code: 'export const GroupPageMessage = Schema.Union([]);\nexport const GroupPageMessages = (h, options) => { return h.ul; };',
      errors: [
        {
          data: {
            kind: 'messages',
            name: 'GroupPageMessages',
          },
          messageId: 'viewInKind',
        },
      ],
      filename: 'src/pages/groups/group-page/group-page-messages.ts',
    },
    {
      code: 'export const openedAt = (index) => { return GroupPageMessage.OpenedImage({ index }); };',
      errors: [
        {
          messageId: 'partWithoutView',
        },
      ],
      filename: 'src/pages/groups/group-page/group-page-viewer.ts',
    },
  ],
  valid: [
    {
      code: `${DEFINITION}\nconst GroupPageHeader = (h) => { return h.header; };`,
      filename: 'src/pages/groups/group-page/group-page.ts',
    },
    {
      code: 'export const GroupPageModel = Schema.Struct({});\nexport const openedAt = (index) => { return GroupPageMessage.OpenedImage({ index }); };',
      filename: 'src/pages/groups/group-page/group-page-messages.ts',
    },
    {
      code: 'export const shownGroup = (model) => { return model.group; };',
      filename: 'src/pages/groups/group-page/group-page-state.ts',
    },
    {
      code: 'export const GroupPageViewer = (h, options) => { return LibraryViewer(h, options); };',
      filename: 'src/pages/groups/group-page/group-page-viewer.ts',
    },
    {
      code: 'export const ListingContent = (h) => { return h.div; };',
      filename: 'src/ui/listing-content/listing-content.ts',
    },
    {
      code: 'export const shownResult = (result, standIn) => { return result; };',
      filename: 'src/shared/ui/shown-result.ts',
    },
    {
      code: 'export const rpcHandlers = Layer.empty;',
      filename: 'src/app/rpc/rpc-handlers.ts',
    },
  ],
});
