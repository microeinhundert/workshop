import { ruleTester } from '#tests/helpers/rule-tester.ts';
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
    { code: "import { GenerationService } from '@/features/generations/lib/generation-service';", errors: [ERROR], filename: CONTRACT },
    { code: "export { GenerationService } from '@/features/generations/lib/generation-service';", errors: [ERROR], filename: CONTRACT },
    { code: "export * from '@/features/generations/lib/generation-service';", errors: [ERROR], filename: CONTRACT },
    { code: "const loaded = import('@/features/generations/lib/generation-service');", errors: [ERROR], filename: CONTRACT },
    { code: "import { StudioRpcs } from '@/shared/rpc/studio-rpcs';", errors: [ERROR], filename: 'src/features/generations/model/gallery-views.ts' },
  ],
  valid: [
    { code: "import { GalleryPageSchema } from '@/features/generations/model/gallery-views';", filename: CONTRACT },
    { code: "import { StudioFailureSchema } from '@/shared/model/studio-failures';", filename: CONTRACT },
    { code: "import { StudioRpcs } from '@/shared/rpc/studio-rpcs';", filename: 'src/app/rpc/rpc-handlers.ts' },
    { code: 'const GalleryPageSchema = 1; export { GalleryPageSchema };', filename: CONTRACT },
    { code: 'const loaded = import(specifier);', filename: CONTRACT },
  ],
});
