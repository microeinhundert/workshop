import { Context, Option, type Ref } from 'effect';

/**
 * What a Policy tells the agent after the Verdict (`tellAgent`), in the order it says it, which the dispatcher provides
 * afresh for each Policy of a hook call and adds to the context of the answer (`dispatchHook`). None outside a
 * dispatched call (a Policy run on its own), which has no answer to add to.
 */
export const AgentNotes = Context.Reference<Option.Option<Ref.Ref<readonly string[]>>>('@microeinhundert/harness-kit/features/hook/model/agent-notes/AgentNotes', {
  defaultValue: Option.none,
});
