import { Command, Component, UiSchema } from '@effect/ui';
import { Html } from '@effect/ui/html';
import { Button } from '@studio/ui/primitives/button/button.ts';
import { Array, Effect, Function, Option, Schema } from 'effect';
import { AsyncResult } from 'effect/reactivity';

import { GroupStateSchema } from '#src/features/generations/model/group-views.ts';
import { ResultInfo } from '#src/features/results/client/result-queries.ts';
import { COMPOSITION_COPY, compositionMember, compositionNotice, groupComposition, type SharedComposition } from '#src/features/results/model/group-composition.ts';
import { GROUP_PROMPT_NOTES } from '#src/features/results/model/prompt-notes.ts';
import type { ResultInfoSchema } from '#src/features/results/model/result-views.ts';
import { ResultLayout } from '#src/features/results/ui/result-layout/result-layout.ts';
import { ResultPrompt } from '#src/features/results/ui/result-prompt.ts';
import { ResultReferences } from '#src/features/results/ui/result-references/result-references.ts';
import type { StreamFailure } from '#src/shared/model/call-failure.ts';
import { type GenerationRef, GenerationRefSchema } from '#src/shared/model/identifiers.ts';
import type { PageNotice } from '#src/shared/model/page-notice.ts';
import { PAGE_INSET, PageInset } from '#src/shared/ui/page-inset/page-inset.ts';

import styles from '#src/features/results/ui/group-composition/group-composition.module.css';

/**
 * The scope of the ids the composition's citations and references take, apart from those of the viewer's details.
 */
const SCOPE = 'group';

/**
 * What the composition is told: the user asked to load the details of its member again.
 */
export const GroupCompositionMessage = UiSchema.TaggedEnum({
  ClickedRetry: {},
});

/**
 * Props of the composition: the group whose composition it shows, and whether that is the page's stand-in.
 */
export const GroupCompositionProps = Schema.Struct({
  group: GroupStateSchema,
  isPlaceholder: Schema.Boolean,
});

/**
 * Loads the details of the composition's member again: it does nothing itself, and its run marks their entry stale,
 * which refetches it.
 */
export class RefetchMemberInfo extends Command.Service<RefetchMemberInfo>()('@studio/site/features/results/ui/group-composition/group-composition/RefetchMemberInfo', {
  args: GenerationRefSchema,
  invalidates: (address) => {
    return [ResultInfo.entry(address)];
  },
  mode: 'queue',
}) {
  /**
   * The command, which needs nothing: its invalidation does the work.
   */
  static readonly layer = this.toLayer(() => {
    return Effect.void;
  });
}

/**
 * What the composition reports while no image of the group is ready: that its references and layout appear then.
 */
const AWAITING_NOTICE: PageNotice = {
  failed: false,
  message: COMPOSITION_COPY.awaiting,
};

/**
 * Options of {@link GroupCompositionNotice} and its retry: the notice, as their `props`.
 */
interface GroupCompositionNoticeOptions {
  readonly props: Option.Option<PageNotice>;
}

/**
 * Props of {@link GroupCompositionSources}: the composition, and whether it is a stand-in.
 */
interface GroupCompositionSourcesProps extends SharedComposition {
  readonly isPlaceholder: boolean;
}

/**
 * Options of {@link GroupCompositionSources}: its `props`.
 */
interface GroupCompositionSourcesOptions {
  readonly props: GroupCompositionSourcesProps;
}

/**
 * Props of {@link GroupCompositionPrompt}: the details the prompt is read from, whether they are a stand-in, and the
 * notice under it.
 */
interface GroupCompositionPromptProps extends Pick<SharedComposition, 'details'> {
  readonly isPlaceholder: boolean;
  readonly notice: Option.Option<PageNotice>;
}

/**
 * Options of {@link GroupCompositionPrompt}: its `props`.
 */
interface GroupCompositionPromptOptions {
  readonly props: GroupCompositionPromptProps;
}

/**
 * The retry of a notice that reports a failure (`#group-composition-retry`); nothing for any other notice.
 */
const GroupCompositionRetry = (h: Html.H<typeof GroupCompositionMessage.Type>, options: GroupCompositionNoticeOptions) => {
  if (
    !Option.exists(options.props, ({ failed }) => {
      return failed;
    })
  ) {
    return [];
  }

  return [
    Button(h, {
      onPress: GroupCompositionMessage.ClickedRetry(),
      props: {
        type: 'button',
        variant: 'secondary',
      },
    })
      .id('group-composition-retry')
      .children(COMPOSITION_COPY.retry),
  ];
};

/**
 * What the composition reports under its prompt (`#group-composition-notice`): that its references and layout are
 * awaited or loading, or why they could not load, with the retry.
 */
const GroupCompositionNotice = (h: Html.H<typeof GroupCompositionMessage.Type>, options: GroupCompositionNoticeOptions) => {
  const notice = options.props;

  return h.div.class(styles.notice).children(
    h.output.id('group-composition-notice').children(
      Option.getOrUndefined(
        Option.map(notice, ({ message }) => {
          return message;
        }),
      ),
    ),
    ...GroupCompositionRetry(h, options),
  );
};

/**
 * The prompt the group's images share, with what the composition reports under it.
 */
const GroupCompositionPrompt = (h: Html.H<typeof GroupCompositionMessage.Type>, options: GroupCompositionPromptOptions) => {
  const { details, isPlaceholder, notice } = options.props;

  return h.div.class(styles.prompt).children(
    ResultPrompt(h, {
      props: {
        details,
        isPlaceholder,
        label: COMPOSITION_COPY.promptLabel,
        notes: GROUP_PROMPT_NOTES,
        scope: SCOPE,
      },
    }),
    GroupCompositionNotice(h, {
      props: notice,
    }),
  );
};

/**
 * The reference images and the layout the prompt cites, the layout drawn on the member's image once it is known;
 * nothing while the prompt cites neither.
 */
const GroupCompositionSources = <Msg>(h: Html.H<Msg>, options: GroupCompositionSourcesOptions) => {
  const { details, image, isPlaceholder } = options.props;

  if (Array.isReadonlyArrayEmpty(details.references) && Array.isReadonlyArrayEmpty(details.layout)) {
    return [];
  }

  const layout = Option.match(image, {
    onNone: Function.constant([]),
    onSome: (url) => {
      return ResultLayout(h, {
        props: {
          details,
          image: url,
          scope: SCOPE,
        },
      });
    },
  });

  return [
    h.div.class(styles.sources).children(
      ...ResultReferences(h, {
        props: {
          isPlaceholder,
          references: details.references,
          scope: SCOPE,
        },
      }),
      ...layout,
    ),
  ];
};

/**
 * The notice of the composition: awaited while no image of the group is ready, else what the details of its member
 * report.
 */
const noticeOf = (member: Option.Option<GenerationRef>, info: AsyncResult.AsyncResult<typeof ResultInfoSchema.Type, StreamFailure>) => {
  if (Option.isNone(member)) {
    return Option.some(AWAITING_NOTICE);
  }

  return compositionNotice(info);
};

/**
 * The composition every image of a group shares (`section` labelled by `#group-composition-title`): its prompt, the
 * reference images and the layout rows it cites, read from the details of the first ready member, which load on
 * demand, and the group's saved prompt alone until then; the page's stand-in loads none. A failure to load them reports why under the prompt, with a
 * retry that loads them again.
 */
export const GroupCompositionNoDeps = Html.component({
  message: GroupCompositionMessage,
  model: Schema.Struct({}),
  name: 'GroupComposition',
  props: GroupCompositionProps,
  queries: {
    info: {
      args: ({ props }) => {
        return Option.getOrUndefined(
          Option.filter(compositionMember(props.group), () => {
            return !props.isPlaceholder;
          }),
        );
      },
      query: ResultInfo,
    },
  },
}).make({
  init: Function.constant({}),
  update: {
    ClickedRetry: ($) => {
      const member = compositionMember($.props.group);

      if (Option.isNone(member) || $.queries.info.waiting) {
        return $.model;
      }

      return $.run(RefetchMemberInfo.make(member.value));
    },
  },
  view: (h) => {
    const { group, isPlaceholder } = h.props;
    const { info } = h.queries;
    const composition = groupComposition(group, AsyncResult.value(info));

    return PageInset(h, PAGE_INSET.column).children(
      h.section
        .attr('aria-labelledby', 'group-composition-title')
        .class(styles.composition)
        .children(
          h.h2.id('group-composition-title').class(styles.heading).children(COMPOSITION_COPY.heading),
          h.div.class(styles.parts).children(
            GroupCompositionPrompt(h, {
              props: {
                details: composition.details,
                isPlaceholder,
                notice: noticeOf(compositionMember(group), info),
              },
            }),
            ...GroupCompositionSources(h, {
              props: {
                ...composition,
                isPlaceholder,
              },
            }),
          ),
        ),
    );
  },
});

/**
 * The composition, answering its query and its retry through the Studio RPC client the entry provides. Its
 * `ResultInfo.layer` takes `server: false`, which `Component.provide` documents only for a Layer that is always
 * asynchronous on the server (`ProvideOptions.server` in `Component.ts` of `@effect/ui`). This one is not: it is kept
 * off the server to skip the member's lookup, which waits for the group's, so the server renders the member details
 * loading and the browser fetches them. It stays because removing it measured slower (a median time to first byte of
 * 34 ms against 30 ms). The browser builds the composition fresh instead of adopting the server's markup.
 */
export const GroupComposition = GroupCompositionNoDeps.pipe(
  Component.provide(RefetchMemberInfo.layer),
  Component.provide(ResultInfo.layer, {
    server: false,
  }),
);
