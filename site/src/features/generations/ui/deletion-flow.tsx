import { Effect, Function, Option } from 'effect';
import { Atom } from 'effect/reactivity';
import { type Handle, navigate, type RemixNode } from 'remix/component';

import { type DeletionPage, deletionRef, type DeletionTarget, DeletionTargetSchema, leavesPage } from '@/features/generations/model/deletion-target';
import { DeleteDialog } from '@/features/generations/ui/delete-dialog';
import { OperationError } from '@/shared/model/studio-failures';
import { studioRoutes } from '@/shared/routes/studio-routes';
import { GENERATION_KEYS, StudioClient } from '@/shared/rpc/studio-client';
import { useState } from '@/shared/ui/component-atoms';
import { type ComponentProgram, onEvent } from '@/shared/ui/component-programs';
import { type TrackedMutation, useTrackedMutation } from '@/shared/ui/tracked-mutation';

/**
 * Navigates the page to another Studio location through the Remix runtime. A navigation the browser aborts, for
 * example because a later one replaced it, rejects; nothing is left to do for it, so the rejection is discarded.
 */
const navigateTo = (href: string) => {
  return Effect.tryPromise({
    catch: (cause) => {
      return OperationError.make({ cause, message: 'Studio could not open the page' });
    },
    try: () => {
      return navigate(href);
    },
  }).pipe(Effect.ignore);
};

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
 * Deletes the target through its Studio RPC, refreshing every query that shows generations, and continues with
 * what follows its deletion.
 */
const deleteTarget = (deletion: TrackedMutation, target: DeletionTarget, deleted: ComponentProgram) => {
  const input = { payload: deletionRef(target), reactivityKeys: GENERATION_KEYS };

  return deletion.run(StudioClient.mutation(deletionRpc(target)), input, Function.constant(deleted));
};

/**
 * The selected target of a deletion flow, if its dialog is open.
 */
type Selection = Atom.Writable<Option.Option<DeletionTarget>>;

/**
 * What follows the target's deletion on the page: the page returns to the gallery when the deletion removed what
 * it shows, otherwise the dialog closes.
 */
const afterDeletion = (selected: Selection, target: DeletionTarget, page: DeletionPage) => {
  if (leavesPage(target, page)) {
    return navigateTo(studioRoutes.pages.generations.href());
  }

  return Atom.set(selected, Option.none());
};

/**
 * Deletes the selected target, if any, and continues with what follows its deletion on the page.
 */
const confirmSelected = (selected: Selection, deletion: TrackedMutation, page: DeletionPage) => {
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
 * for confirmation in its dialog, deletes the target and then closes the dialog, or returns to the gallery when the
 * deletion removed what the page shows. A failed deletion keeps the dialog open with the reason until it is closed.
 */
export const DeletionFlow = (handle: Handle<DeletionFlowProps, DeletionRequests>) => {
  const selected = useState(handle, Option.none<DeletionTarget>());
  const deletion = useTrackedMutation(handle);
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
