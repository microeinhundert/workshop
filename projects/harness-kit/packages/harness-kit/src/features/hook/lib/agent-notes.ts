import { Array, Effect, Function, Option, Ref } from 'effect';

import { AgentNotes } from '#src/features/hook/model/agent-notes.ts';

/**
 * Tells the agent something a Policy found out in what it does after the Verdict (`afterVerdict`), when it decides
 * nothing any more: the text joins the context of the call's answer. It is for an event whose answer carries context;
 * on any other, and outside a dispatched call, the text is dropped.
 */
export const tellAgent = Effect.fnUntraced(function* (text: string) {
  const agentNotes = yield* AgentNotes;

  yield* Option.match(agentNotes, {
    onNone: Function.constant(Effect.void),
    onSome: Ref.update(Array.append(text)),
  });
});
