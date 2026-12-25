import { consistentServiceDefinition } from '#src/app/lint/consistent-service-definition.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

ruleTester.run('house/consistent-service-definition', consistentServiceDefinition, {
  invalid: [
    {
      code: "class Notes extends Context.Service<Notes, Effect.Success<typeof make>>()('app/Notes') {}",
      errors: [
        {
          message:
            'Pass `make` to the service instead of restating its success: `Context.Service<Self>()(id, { make })`, with `static readonly layerNoDeps = Layer.effect(this, this.make)` while `make` still requires other services, and `static readonly layer` once it requires none.',
        },
      ],
      name: 'the message names the static layer after what it requires',
    },
    {
      code: "import { Context as C, Effect } from 'effect'; class Drafts extends C.Service<Drafts, Effect.Success<typeof make>>()('app/Drafts') {}",
      errors: [
        {
          messageId: 'successOfMake',
        },
      ],
      name: 'an aliased import',
    },
    {
      code: "class Drafts extends Context.Service<Drafts, Effect.Success<typeof make>>()('app/Drafts') {}",
      errors: [
        {
          messageId: 'successOfMake',
        },
      ],
    },
    {
      code: "class Viewer extends Context.Service<Viewer, { readonly origin: string }>()('app/Viewer') {}",
      errors: [
        {
          messageId: 'inlineContract',
        },
      ],
    },
    {
      code: "class Runner extends Context.Service<Runner, (value: string) => void>()('app/Runner') {}",
      errors: [
        {
          messageId: 'inlineContract',
        },
      ],
    },
    {
      code: "class Drafts extends Context.Service<Drafts>()('app/Drafts') {}",
      errors: [
        {
          messageId: 'missingMake',
        },
      ],
    },
    {
      code: "class Drafts extends Context.Service<Drafts>()('app/Drafts', { other: true }) {}",
      errors: [
        {
          messageId: 'missingMake',
        },
      ],
    },
    {
      code: "class Viewer extends Context.Service<Viewer, Readonly<{ origin: string }>>()('app/Viewer') {}",
      errors: [
        {
          messageId: 'inlineContract',
        },
      ],
      name: 'an inline shape inside Readonly',
    },
    {
      code: "class Drafts extends Context.Service<Drafts, Readonly<Effect.Success<typeof make>>>()('app/Drafts') {}",
      errors: [
        {
          messageId: 'successOfMake',
        },
      ],
      name: 'the success of make inside Readonly',
    },
  ],
  valid: [
    "class Drafts extends Context.Service<Drafts>()('app/Drafts', { make }) { static readonly layer = Layer.effect(this, this.make); }",
    "class Drafts extends Context.Service<Drafts>()('app/Drafts', { make: makeDrafts }) {}",
    "class Drafts extends Context.Service<Drafts>()('app/Drafts', { 'make': makeDrafts }) {}",
    "class Images extends Context.Service<Images, Readonly<ImageStore>>()('app/Images') {}",
    "class Images extends Context.Service<Images, ImageStore>()('app/Images') {}",
    "class Events extends Context.Service<Events, EventBus<Event>>()('app/Events') {}",
    "const Port = Context.Service<{ readonly port: number }>('Port');",
    "class Navigation extends Context.Reference<(href: string) => void>('app/Navigation', { defaultValue }) {}",
  ],
});
