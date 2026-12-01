import { componentFileKind } from '#src/app/lint/component-file-kind.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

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
      code: 'export const GroupPageCommandsView = (h) => { return h.div; };',
      errors: [
        {
          messageId: 'viewInKind',
        },
      ],
      filename: 'src/pages/groups/group-page/group-page-commands.ts',
      name: 'a view in a commands module',
    },
    {
      code: `${HTML}export default Html.component({ name: 'GroupPage' }).make({ view });`,
      errors: [
        {
          messageId: 'misplacedComponent',
        },
      ],
      filename: 'src/app/ui/group-page.ts',
      name: 'a component in the default export',
    },
    {
      code: `${HTML}export const makeGroupPage = () => { return Html.component({ name: 'GroupPage' }).make({ view }); };`,
      errors: [
        {
          messageId: 'misplacedComponent',
        },
      ],
      filename: 'src/app/ui/group-page.ts',
      name: 'a component returned from a factory',
    },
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
    {
      code: 'export const LibraryViewerModel = Schema.Struct({}).pipe(Schema.annotate({}));\nexport const repeatOf = (model) => { return model.repeats; };',
      errors: [
        {
          messageId: 'schemaOutsideMessages',
        },
      ],
      filename: 'src/features/results/ui/library-viewer/library-viewer-state.ts',
    },
    {
      code: 'export const LibraryViewerProps = Schema.Struct({});\nexport const toViewer = (props) => { return props; };',
      errors: [
        {
          messageId: 'schemaOutsideMessages',
        },
      ],
      filename: 'src/features/results/ui/library-viewer/library-viewer-props.ts',
    },
    {
      code: `${DEFINITION}\nexport const GroupPageEvents = UiSchema.TaggedEnum({});`,
      errors: [
        {
          messageId: 'schemaOutsideMessages',
        },
      ],
      filename: 'src/pages/groups/group-page/group-page.ts',
    },
    {
      code: 'const ViewerTileOptions = Schema.Struct({});\nexport const GroupPageViewer = (h, options) => { return h.div; };',
      errors: [
        {
          messageId: 'schemaOutsideMessages',
        },
      ],
      filename: 'src/pages/groups/group-page/group-page-viewer.ts',
    },
    {
      code: `${DEFINITION}\nexport class GroupPageEntry extends Schema.Class<GroupPageEntry>('GroupPageEntry')({}) {}`,
      errors: [
        {
          messageId: 'schemaOutsideMessages',
        },
      ],
      filename: 'src/pages/groups/group-page/group-page.ts',
      name: 'a Schema.Class superclass',
    },
    {
      code: "class Opened extends Schema.TaggedClass<Opened>()('Opened', {}) {}\nexport const GroupPageViewer = (h) => { return h.div; };",
      errors: [
        {
          messageId: 'schemaOutsideMessages',
        },
      ],
      filename: 'src/pages/groups/group-page/group-page-viewer.ts',
      name: 'a Schema.TaggedClass superclass',
    },
  ],
  valid: [
    {
      code: "export class SaveGroupChoice extends Command.Service<SaveGroupChoice>()('groups/SaveGroupChoice', {}) {}",
      filename: 'src/pages/groups/group-page/group-page-commands.ts',
      name: 'a commands module holds Commands and no view',
    },
    {
      code: "export class GroupPageEntry extends Schema.Class<GroupPageEntry>('GroupPageEntry')({}) {}",
      filename: 'src/pages/groups/group-page/group-page-messages.ts',
    },
    {
      code: `${DEFINITION}\nclass GroupPageError extends Error {}`,
      filename: 'src/pages/groups/group-page/group-page.ts',
    },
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
      code: 'export const requireShownResult = (result, standIn) => { return result; };',
      filename: 'src/shared/ui/shown-result.ts',
    },
    {
      code: 'export const rpcHandlers = Layer.empty;',
      filename: 'src/app/rpc/rpc-handlers.ts',
    },
    {
      code: 'export const LibraryViewerRepeats = Schema.Record(Schema.String, Schema.Struct({}));\nexport const LibraryViewerEvents = UiSchema.TaggedEnum({});',
      filename: 'src/features/results/ui/library-viewer/library-viewer-messages.ts',
    },
    {
      code: 'export const ModalProps = Schema.Struct({});\nexport const Modal = (h, options) => { return h.dialog; };',
      filename: 'packages/ui/src/shared/ui/modal/modal.ts',
    },
    {
      code: `${DEFINITION}\nconst decoded = Schema.decodeUnknownSync(GroupPageModel);\nconst shown = Option.some(1);`,
      filename: 'src/pages/groups/group-page/group-page.ts',
    },
    {
      code: "export const ListingStartSchema = Schema.Literal('newest');",
      filename: 'src/shared/model/listing-start.ts',
    },
  ],
});
