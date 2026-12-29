import { assert, describe, it } from '@effect/vitest';
import { unindent } from '@microeinhundert/effect-kit';

import { reports } from '#tests/helpers/comment-reports.ts';
import { declaredNames } from '#tests/helpers/declared-names.ts';

describe('Source declarations of a Slate widget', () => {
  it('finds each argument by the name its macro gives it, with its value read as part of it', () => {
    const names = declaredNames(
      'Panel.h',
      unindent`
        class SPanel final : public SCompoundWidget
        {
        public:
        \tSLATE_BEGIN_ARGS(SPanel)
        \t{
        \t}

        \tSLATE_ATTRIBUTE(bool, IsOn)
        \tSLATE_ARGUMENT(TOptional<FMargin>, Margin)
        \tSLATE_ARGUMENT_DEFAULT(EControl, OpensOn) = EControl::Start;
        \tSLATE_ARGUMENT_DEFAULT(FLinearColor, Tint) = FLinearColor(1.0f, 0.5f, 0.0f);
        \tSLATE_ARGUMENT_DEFAULT(FMargin, Padding) {4.0f};
        \tSLATE_STYLE_ARGUMENT(FTextBlockStyle, TextStyle)
        \tSLATE_NAMED_SLOT(FArguments, Header)
        \tSLATE_DEFAULT_SLOT(FArguments, Content)
        \tSLATE_SLOT_ARGUMENT(FSlot, Slots)
        \tSLATE_EVENT(FOnMoved, OnMoved)
        \tSLATE_EVENT_DEPRECATED(5.9, "Use OnMoved", FOnMoved, OnShifted, OnMoved, Upgraded)

        \tSLATE_END_ARGS()

        \tvoid Construct(const FArguments& Arguments);
        };
      `,
    );

    assert.deepStrictEqual(names, [
      '1 SPanel',
      '4 SPanel.SPanel',
      '8 SPanel.IsOn',
      '9 SPanel.Margin',
      '10 SPanel.OpensOn',
      '11 SPanel.Tint',
      '12 SPanel.Padding',
      '13 SPanel.TextStyle',
      '14 SPanel.Header',
      '15 SPanel.Content',
      '16 SPanel.Slots',
      '17 SPanel.OnMoved',
      '18 SPanel.OnShifted',
      '22 SPanel.Construct',
    ]);
  });

  it('finds the arguments behind the values their opening macro starts them with', () => {
    const names = declaredNames(
      'Panel.h',
      unindent`
        class SPanel final : public SCompoundWidget
        {
        public:
        \tSLATE_BEGIN_ARGS(SPanel)
        \t\t: _IsOn(true)
        \t\t, _Padding{4.0f}
        \t{
        \t}

        \tSLATE_ATTRIBUTE(bool, IsOn)

        \tSLATE_END_ARGS()
        };
      `,
    );

    assert.deepStrictEqual(names, ['1 SPanel', '4 SPanel.SPanel', '10 SPanel.IsOn']);
  });

  it('asks each argument for a doc comment, and takes the one above it for its own', () => {
    const found = reports(
      'Panel.h',
      unindent`
        /**
         * A panel with a switch.
         */
        class SPanel final : public SCompoundWidget
        {
        public:
        \t/**
        \t * What the panel takes.
        \t */
        \tSLATE_BEGIN_ARGS(SPanel)
        \t{
        \t}

        \t/**
        \t * Whether the switch is on.
        \t */
        \tSLATE_ATTRIBUTE(bool, IsOn)

        \t/**
        \t * The control that takes the first key.
        \t */
        \tSLATE_ARGUMENT_DEFAULT(EControl, OpensOn) = EControl::Start;

        \tSLATE_ARGUMENT_DEFAULT(bool, IsSettled) = false;

        \t// Told as the switch moves.
        \tSLATE_EVENT(FOnMoved, OnMoved)

        \tSLATE_END_ARGS()
        };
      `,
    );

    assert.deepStrictEqual(found, [
      '24 missing-doc: `IsSettled` has no doc comment: say what it is or does in a block above it, `/**`, ` * …`, ` */`.',
      '26 doc-form: `OnMoved` is documented in `//`: write a block, `/**`, ` * …` and ` */` on lines of their own.',
    ]);
  });
});
