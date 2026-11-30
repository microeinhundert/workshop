import { componentPropsDoc } from '#src/app/lint/component-props-doc.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

ruleTester.run('studio/component-props-doc', componentPropsDoc, {
  invalid: [
    {
      code: '/**\n * What the hero of a group shows: the group.\n */\nexport interface GroupHeroProps { readonly group: Group; }\nexport const GroupHero = (h: Html, options: GroupHeroOptions) => { return h.div(); };',
      errors: [
        {
          data: {
            component: 'GroupHero',
            kind: 'Props',
          },
          messageId: 'componentDoc',
        },
      ],
    },
    {
      code: '/**\n * What the hero holds and reports.\n */\ninterface GroupHeroOptions { readonly props: GroupHeroProps; }\nconst GroupHero = (h: Html, options: GroupHeroOptions) => { return h.div(); };',
      errors: [
        {
          data: {
            component: 'GroupHero',
            kind: 'Options',
          },
          messageId: 'componentDoc',
        },
      ],
    },
    {
      code: '/**\n * What the hero holds and reports.\n */\ninterface GroupHeroOptions<Msg> { readonly onAdd: Msg; }\nconst GroupHero = <Msg>(h: Html, options: GroupHeroOptions<Msg>) => { return h.div(); };',
      errors: [
        {
          data: {
            component: 'GroupHero',
            kind: 'Options',
          },
          messageId: 'componentDoc',
        },
      ],
      name: 'a generic interface, whose type parameters have a scope of their own',
    },
    {
      code: '/**\n * Props of {@link GroupFolder}: the group.\n */\ninterface GroupHeroProps { readonly group: Group; }\nfunction GroupHero() { return view; }',
      errors: [
        {
          data: {
            component: 'GroupHero',
            kind: 'Props',
          },
          messageId: 'componentDoc',
        },
      ],
    },
    {
      code: 'interface GroupHeroProps { readonly group: Group; }\nconst GroupHero = Html.component(definition);',
      errors: [
        {
          data: {
            component: 'GroupHero',
            kind: 'Props',
          },
          messageId: 'componentDoc',
        },
      ],
    },
  ],
  valid: [
    '/**\n * Props of {@link GroupHero}: the group, and whether it is a stand-in.\n */\nexport interface GroupHeroProps { readonly group: Group; }\nexport const GroupHero = (h: Html) => { return h.div(); };',
    '/**\n * Options of {@link GroupHero}: its `props` and the `onAdd` message it sends.\n */\nexport interface GroupHeroOptions { readonly props: GroupHeroProps; }\nexport const GroupHero = (h: Html) => { return h.div(); };',
    '/**\n * How a recording element behaves.\n */\ninterface RecordingOptions { readonly isEndless: boolean; }\nconst recording = (options: RecordingOptions) => { return options; };',
    '/**\n * What `run` is started with.\n */\ninterface RunOptions { readonly port: number; }\nconst run = (options: RunOptions) => { return options; };',
    '/**\n * Props of a leaf.\n */\ninterface LeafProps { readonly width: number; }\nconst LoadingText = (props: LeafProps) => { return props; };',
    "import { GroupHero } from './group-hero.ts';\n/**\n * What the hero shows.\n */\ninterface GroupHeroProps { readonly group: Group; }",
    'const view = () => { interface GroupHeroProps { readonly group: Group; } const GroupHero = 1; return GroupHero; };',
  ],
});
