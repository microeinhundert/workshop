import { ruleTester } from '@studio/oxlint-config/rule-tester';

import { hexagonalArchitecture } from '#tooling/lint/rules/hexagonal-architecture.ts';

/**
 * The diagnostic each rejected case reports.
 */
const ERROR = { messageId: 'violation' };

/**
 * The browser-to-server contract, a shared module that may read the slices' models but not their use cases.
 */
const CONTRACT = 'src/shared/rpc/studio-rpcs.ts';

ruleTester.run('studio/hexagonal-architecture', hexagonalArchitecture, {
  invalid: [
    { code: "import { GenerationService } from '#src/features/generations/lib/generation-service.ts';", errors: [ERROR], filename: CONTRACT },
    { code: "export { GenerationService } from '#src/features/generations/lib/generation-service.ts';", errors: [ERROR], filename: CONTRACT },
    { code: "export * from '#src/features/generations/lib/generation-service.ts';", errors: [ERROR], filename: CONTRACT },
    { code: "const loaded = import('#src/features/generations/lib/generation-service.ts');", errors: [ERROR], filename: CONTRACT },
    { code: "import { StudioRpcs } from '#src/shared/rpc/studio-rpcs.ts';", errors: [ERROR], filename: 'src/features/generations/model/gallery-views.ts' },
  ],
  valid: [
    { code: "import { GalleryPageSchema } from '#src/features/generations/model/gallery-views.ts';", filename: CONTRACT },
    { code: "import { StudioFailureSchema } from '#src/shared/model/studio-failures.ts';", filename: CONTRACT },
    { code: "import { StudioRpcs } from '#src/shared/rpc/studio-rpcs.ts';", filename: 'src/app/rpc/rpc-handlers.ts' },
    { code: 'const GalleryPageSchema = 1; export { GalleryPageSchema };', filename: CONTRACT },
    { code: 'const loaded = import(specifier);', filename: CONTRACT },
  ],
});
