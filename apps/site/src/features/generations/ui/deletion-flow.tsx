import { mutate } from '@studio/ui/lib/atom-mutation.ts';
import { useState } from '@studio/ui/lib/component-atoms.ts';
import { type ComponentProgram, onEvent } from '@studio/ui/lib/component-programs.ts';
import { navigateTo } from '@studio/ui/lib/page-navigation.ts';
import { Effect, Function, Option, type Record } from 'effect';
import { Atom } from 'effect/reactivity';
import type { Handle, RemixNode } from 'remix/component';

import { type DeletionExit, deletionExit, type DeletionOutcome, type DeletionPage, deletionRef, type DeletionTarget, DeletionTargetSchema } from '#src/features/generations/model/deletion-target.ts';
import { DeleteDialog } from '#src/features/generations/ui/delete-dialog/delete-dialog.tsx';
import { studioRoutes } from '#src/shared/routes/studio-routes.ts';
import { GENERATION_KEYS } from '#src/shared/rpc/client/reactivity-keys.ts';
import { StudioClient } from '#src/shared/rpc/client/studio-client.ts';
import { type StudioMutation, useStudioMutation } from '#src/shared/ui/studio-mutation.ts';

/**
 * What the deletion flow offers the actions inside it: the program that asks to delete a target.
 */
interface DeletionRequests {
  readonly request: (target: DeletionTarget) => ComponentProgram;
}

/**
 * Props of {@link DeletionFlow}: the page it runs on and the page content whose actions request deletions.
 */
interface DeletionFlowProps {
  readonly children?: RemixNode;
  readonly page: DeletionPage;
}

/**
 * The Studio RPC that deletes a target.
 */
const deletionRpc = DeletionTargetSchema.match({
  Generation: Function.constant<'DeleteGeneration'>('DeleteGeneration'),
  Group: Function.constant<'DeleteGroup'>('DeleteGroup'),
});

/**
 * The address of each listing a page returns to after a deletion.
 */
const EXIT_HREFS: Record.ReadonlyRecord<DeletionExit, string> = {
  groups: studioRoutes.pages.groups.href(),
  library: studioRoutes.pages.library.href(),
};

/**
 * The selected target of a deletion flow, if its dialog is open.
 */
type Selection = Atom.Writable<Option.Option<DeletionTarget>>;

/**
 * What follows the target's deletion on the page: the page returns to its listing when the deletion removed what it
 * shows, otherwise the dialog closes.
 */
const afterDeletion = (selected: Selection, target: DeletionTarget, page: DeletionPage) => {
  return (outcome: DeletionOutcome): ComponentProgram => {
    return Option.match(deletionExit(target, page, outcome), {
      onNone: () => {
        return Atom.set(selected, Option.none());
      },
      onSome: (exit) => {
        return mutate(navigateTo, EXIT_HREFS[exit]);
      },
    });
  };
};

/**
 * Deletes the target through its Studio RPC, refreshing every query that shows generations, and continues with
 * what follows its deletion, given what the deletion answered.
 */
const deleteTarget = (deletion: StudioMutation, target: DeletionTarget, deleted: (outcome: DeletionOutcome) => ComponentProgram) => {
  const input = {
    payload: deletionRef(target),
    reactivityKeys: GENERATION_KEYS,
  };

  return deletion.run(StudioClient.mutation(deletionRpc(target)), input, deleted);
};

/**
 * Deletes the selected target, if any, and continues with what follows its deletion on the page.
 */
const confirmSelected = (selected: Selection, deletion: StudioMutation, page: DeletionPage) => {
  return Effect.flatMap(
    Atom.get(selected),
    Option.match({
      onNone: Function.constant(Effect.void),
      onSome: (target) => {
        return deleteTarget(deletion, target, afterDeletion(selected, target, page));
      },
    }),
  );
};

/**
 * The deletion flow of a page: item actions inside it request a deletion with {@link deletionRequest}, the flow asks
 * for confirmation in its dialog, deletes the target and then closes the dialog, or returns to the page's listing when
 * the deletion removed what the page shows: the library from a result, the groups from a group that is gone. A failed deletion keeps the dialog open with the reason until it is closed.
 */
export const DeletionFlow = (handle: Handle<DeletionFlowProps, DeletionRequests>) => {
  const selected = useState(handle, Option.none<DeletionTarget>());
  const deletion = useStudioMutation(handle);
  const dismiss = deletion.unlessBusy(Effect.andThen(deletion.clearFailure, Atom.set(selected.atom, Option.none())));

  const confirm = Effect.suspend(() => {
    return confirmSelected(selected.atom, deletion, handle.props.page);
  });

  handle.context.set({
    request: (target) => {
      return Atom.set(selected.atom, Option.some(target));
    },
  });

  return () => {
    return (
      <>
        {handle.props.children}
        <DeleteDialog onClose={dismiss} onConfirm={confirm} progress={deletion.read()} selected={selected.read()} />
      </>
    );
  };
};

/**
 * The deletion flow enclosing a component, read once when the component is set up: a provider sets its value before
 * its descendants are set up and never replaces it. An action outside a {@link DeletionFlow} is a wiring defect that
 * fails the render.
 */
const enclosingFlow = (handle: Pick<Handle<unknown>, 'context'>) => {
  return Option.getOrThrowWith(Option.fromNullishOr(handle.context.get(DeletionFlow)), () => {
    return new Error('A deletion request must render inside a DeletionFlow');
  });
};

/**
 * Mixin for an item action that asks the enclosing {@link DeletionFlow} to delete the target it names on click. The
 * action must render inside a {@link DeletionFlow}: Remix context has no value without its provider.
 */
export const deletionRequest = (handle: Pick<Handle<unknown>, 'context' | 'signal'>, target: () => DeletionTarget) => {
  const flow = enclosingFlow(handle);

  return onEvent(handle, 'click', () => {
    return flow.request(target());
  });
};
