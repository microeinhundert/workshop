import type { ReactElement } from 'react';

import type { FieldName, OpeningQuestion } from '#src/pages/launcher-page/opening-fields.ts';
import type { ScreenHands } from '#src/pages/launcher-page/screen-hands.ts';
import { FormRow } from '#src/shared/ui/form-row.tsx';
import { Switch } from '#src/shared/ui/switch.tsx';
import { TextField } from '#src/shared/ui/text-field.tsx';

/**
 * Props of {@link QuestionView}: what is asked and what stands there, and what it is filled in with.
 */
interface QuestionViewProps {
  readonly hands: ScreenHands;
  readonly question: OpeningQuestion;
}

/**
 * Props of {@link NameField}: which name it is for, and the words round it.
 */
interface NameFieldProps extends QuestionViewProps {
  readonly help: string;
  readonly label: string;
  readonly name: FieldName;
}

/**
 * A field for a name, from which Enter starts the Show as the main button does. Without the Opening nobody is
 * announced, so the names wait until it is on again.
 */
const NameField = ({ hands: { fieldRefs, onCommand, onField }, help, label, name, question }: NameFieldProps) => {
  const { fault, value } = question[name];

  return (
    <TextField
      fault={fault}
      fieldRef={fieldRefs[name]}
      help={help}
      isDisabled={!question.isOpeningPlayed}
      label={label}
      onChange={(typed) => {
        onField(name, typed);
      }}
      onEnter={() => {
        onCommand('begin');
      }}
      value={value}
    />
  );
};

/**
 * What the page before a Show asks: who is on stage, how the name is said, and whether the Opening plays at all.
 */
export const QuestionView = ({ hands, question }: QuestionViewProps): ReactElement => {
  const { onOpening } = hands;

  return (
    <FormRow label="The Opening">
      <NameField hands={hands} help="Leave it empty for an Opening without a name." label="Artist" name="artist" question={question} />
      <NameField hands={hands} help="If the voice gets it wrong." label="Say it as" name="sayAs" question={question} />
      <Switch help="Plays before every Show." isOn={question.isOpeningPlayed} label="Opening" onTurn={onOpening} />
    </FormRow>
  );
};
