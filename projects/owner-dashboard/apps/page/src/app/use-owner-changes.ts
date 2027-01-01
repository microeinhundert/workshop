import { causeProblem } from '@microeinhundert/effect-kit';
import { Effect, Option } from 'effect';
import { useState } from 'react';

import { savedChange } from '#src/app/lib/saved-change.ts';
import { DocumentStore } from '#src/shared/model/document-store.ts';
import type { OnOwnerChange } from '#src/shared/model/owner-change.ts';
import { makeShortMessages, sayShortly } from '#src/shared/ui/short-messages.tsx';

/**
 * Saves what the owner changes, and answers with a short message.
 */
export const useOwnerChanges = (documentStore: DocumentStore['Service']) => {
  const [messages] = useState(makeShortMessages);

  /**
   * Saves one change. What takes it back is saved the same way.
   */
  const onChange: OnOwnerChange = (change) => {
    /**
     * Saves it, and says what the page answers.
     */
    const saving = Effect.gen(function* () {
      const { answer, undo } = yield* savedChange(change);

      if (Option.isNone(answer)) {
        return;
      }

      sayShortly(messages, {
        onUndo: Option.map(undo, (takenBack) => {
          return () => {
            onChange(takenBack);
          };
        }),
        text: answer.value,
      });
    });

    const observed = Effect.tapDefect(saving, (defect) => {
      return Effect.logError('change_broke').pipe(Effect.annotateLogs('problem', causeProblem(defect)));
    });

    Effect.runFork(Effect.provideService(observed, DocumentStore, documentStore));
  };

  return {
    messages,
    onChange,
  };
};
