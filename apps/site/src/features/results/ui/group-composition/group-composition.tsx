import { Button } from '@studio/ui/components/button/button.tsx';
import { useQuery } from '@studio/ui/lib/component-atoms.ts';
import { type ComponentProgram, onEvent } from '@studio/ui/lib/component-programs.ts';
import { Array, Effect, Function, Option, Struct } from 'effect';
import { AsyncResult, Atom } from 'effect/reactivity';
import type { Handle, RemixNode } from 'remix/component';

import type { GroupStateSchema } from '#src/features/generations/model/group-views.ts';
import { COMPOSITION_COPY, compositionMember, compositionNotice, groupComposition, type SharedComposition } from '#src/features/results/model/group-composition.ts';
import { GROUP_PROMPT_NOTES } from '#src/features/results/model/prompt-notes.ts';
import { ResultLayout } from '#src/features/results/ui/result-layout/result-layout.remix.tsx';
import { ResultPrompt } from '#src/features/results/ui/result-prompt.remix.tsx';
import { ResultReferences } from '#src/features/results/ui/result-references/result-references.remix.tsx';
import type { GenerationRef } from '#src/shared/model/identifiers.ts';
import type { PageNotice } from '#src/shared/model/page-notice.ts';
import { resultInfoQuery } from '#src/shared/rpc/client/studio-queries.ts';
import { PageInset } from '#src/shared/ui/page-inset/page-inset.remix.tsx';

import styles from '#src/features/results/ui/group-composition/group-composition.module.css';

/**
 * The scope the sections of a group's composition stand in, which tells their element ids from those of the details
 * an image of the group shows in the viewer on the same page.
 */
const SCOPE = 'group';

/**
 * Props of {@link GroupComposition}: the group whose shared composition it shows.
 */
interface GroupCompositionProps {
  readonly group: typeof GroupStateSchema.Type;
}

/**
 * Props of {@link GroupCompositionMember}: the group, and the ready member whose details show its composition.
 */
interface GroupCompositionMemberProps extends GroupCompositionProps {
  readonly member: GenerationRef;
}

/**
 * The query of the details of the member the props name.
 */
const memberQuery = (props: GroupCompositionMemberProps) => {
  return resultInfoQuery.atom(props.member);
};

/**
 * Props of {@link GroupCompositionNotice}: what to report about the reference images and layout, whether it is a
 * failure, and the program that loads them again after one, if they can be loaded.
 */
interface GroupCompositionNoticeProps {
  readonly notice: Option.Option<PageNotice>;
  readonly onRetry?: ComponentProgram;
}

/**
 * The live note under the prompt while the reference images and layout are not shown: that they are awaited or
 * loading, or why they could not load, with the button that tries again. The status region stays rendered while
 * empty, so screen readers announce the text that later appears in it.
 */
const GroupCompositionNotice = (handle: Handle<GroupCompositionNoticeProps>) => {
  const retry = onEvent(handle, 'click', () => {
    return handle.props.onRetry ?? Effect.void;
  });

  return () => {
    const { notice } = handle.props;

    return (
      <div class={styles.notice}>
        <output id="group-composition-notice">{Option.getOrUndefined(Option.map(notice, Struct.get('message')))}</output>
        {Option.exists(notice, Struct.get('failed')) && (
          <Button id="group-composition-retry" mix={retry} type="button" variant="secondary">
            {COMPOSITION_COPY.retry}
          </Button>
        )}
      </div>
    );
  };
};

/**
 * Props of {@link GroupCompositionSections}: the composition to show, and the note under its prompt.
 */
interface GroupCompositionSectionsProps {
  readonly children?: RemixNode;
  readonly composition: SharedComposition;
}

/**
 * The reference images and the layout of a composition, with the layout drawn on the image that shows it; nothing
 * while the composition has neither.
 */
const GroupCompositionSources = (handle: Handle<Pick<GroupCompositionSectionsProps, 'composition'>>) => {
  return () => {
    const { details, image } = handle.props.composition;

    if (Array.isReadonlyArrayEmpty(details.references) && Array.isReadonlyArrayEmpty(details.layout)) {
      return null;
    }

    return (
      <div class={styles.sources}>
        <ResultReferences references={details.references} scope={SCOPE} />
        {Option.match(image, {
          onNone: Function.constNull,
          onSome: (url) => {
            return <ResultLayout details={details} image={url} scope={SCOPE} />;
          },
        })}
      </div>
    );
  };
};

/**
 * A group's shared composition under its heading, drawn with the sections of an image's details: the prompt with its
 * citations as chips and the note under it, over the reference images and the layout.
 */
const GroupCompositionSections = (handle: Handle<GroupCompositionSectionsProps>) => {
  return () => {
    const { children, composition } = handle.props;

    return (
      <PageInset width="column">
        <section aria-labelledby="group-composition-title" class={styles.composition}>
          <h2 class={styles.heading} id="group-composition-title">
            {COMPOSITION_COPY.heading}
          </h2>
          <div class={styles.parts}>
            <div class={styles.prompt}>
              <ResultPrompt details={composition.details} label={COMPOSITION_COPY.promptLabel} notes={GROUP_PROMPT_NOTES} scope={SCOPE} />
              {children}
            </div>
            <GroupCompositionSources composition={composition} />
          </div>
        </section>
      </PageInset>
    );
  };
};

/**
 * The shared composition of a group with a ready member, whose details it loads for the reference images and the
 * layout: the group's saved prompt alone while they load or after they failed to, with the reason and a way to try
 * again, and the member's details once they are loaded.
 */
const GroupCompositionMember = (handle: Handle<GroupCompositionMemberProps>) => {
  const info = useQuery(handle, memberQuery, Function.constant([]));

  const retry = Effect.suspend(() => {
    return Atom.refresh(memberQuery(handle.props));
  });

  return () => {
    const result = info();

    return (
      <GroupCompositionSections composition={groupComposition(handle.props.group, AsyncResult.value(result))}>
        <GroupCompositionNotice notice={compositionNotice(result)} onRetry={retry} />
      </GroupCompositionSections>
    );
  };
};

/**
 * The composition every image of a group shares, with the rich prompt of an image's details: the prompt with its
 * reference chips, the reference images and the layout, read from the details of the group's first ready member;
 * the saved prompt alone, with a note on what is still to come, while no image of the group is ready.
 */
export const GroupComposition = (handle: Handle<GroupCompositionProps>) => {
  return () => {
    const { group } = handle.props;

    return Option.match(compositionMember(group), {
      onNone: () => {
        return (
          <GroupCompositionSections composition={groupComposition(group, Option.none())}>
            <GroupCompositionNotice
              notice={Option.some({
                failed: false,
                message: COMPOSITION_COPY.awaiting,
              })}
            />
          </GroupCompositionSections>
        );
      },
      onSome: (member) => {
        return <GroupCompositionMember group={group} member={member} />;
      },
    });
  };
};
