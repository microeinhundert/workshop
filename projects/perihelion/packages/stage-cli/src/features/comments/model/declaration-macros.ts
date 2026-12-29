import { LookupTable } from '@microeinhundert/effect-kit';
import { Array, Function, Option, pipe } from 'effect';

import { afterGroup } from '#src/features/comments/model/declaration-head.ts';
import { piecesOf } from '#src/features/comments/model/list-pieces.ts';
import { type SourceText, tokenAt } from '#src/features/sources/model/source-text.ts';

/**
 * The engine's macros that annotate the declaration below them, whose doc comment stands above the macro.
 */
const ANNOTATIONS = ['UCLASS', 'UDELEGATE', 'UENUM', 'UE_DEPRECATED', 'UE_NODISCARD_CTOR', 'UFUNCTION', 'UINTERFACE', 'UMETA', 'UPROPERTY', 'USTRUCT'];

/**
 * The engine's macros that declare a name, each with the position of that name among its arguments. Those of Slate
 * declare what a widget takes (`Widgets/DeclarativeSyntaxSupport.h`).
 */
const DECLARING = LookupTable.make({
  BEGIN_DEFINE_SPEC: 0,
  CSV_DECLARE_CATEGORY_EXTERN: 0,
  CSV_DEFINE_CATEGORY_STATIC: 0,
  DECLARE_LOG_CATEGORY_CLASS: 0,
  DECLARE_LOG_CATEGORY_EXTERN: 0,
  DEFINE_LOG_CATEGORY_STATIC: 0,
  DEFINE_SPEC: 0,
  IMPLEMENT_COMPLEX_AUTOMATION_TEST: 0,
  IMPLEMENT_SIMPLE_AUTOMATION_TEST: 0,
  SLATE_ARGUMENT: 1,
  SLATE_ARGUMENT_DEFAULT: 1,
  SLATE_ARGUMENT_DEPRECATED: 1,
  SLATE_ATTRIBUTE: 1,
  SLATE_ATTRIBUTE_DEPRECATED: 1,
  SLATE_BEGIN_ARGS: 0,
  SLATE_DEFAULT_SLOT: 1,
  SLATE_EVENT: 1,
  SLATE_EVENT_DEPRECATED: 3,
  SLATE_NAMED_SLOT: 1,
  SLATE_SLOT_ARGUMENT: 1,
  SLATE_STYLE_ARGUMENT: 1,
  SLATE_STYLE_ARGUMENT_DEPRECATED: 1,
  SLATE_USER_ARGS: 0,
  UE_DEFINE_PRIVATE_MEMBER_PTR: 1,
});

/**
 * A macro that declares a delegate's type.
 */
const DELEGATE_MACRO = /^DECLARE_(?:DERIVED_|DYNAMIC_|MULTICAST_|TS_)*(?:DELEGATE|EVENT)/u;

/**
 * A delegate macro whose first argument is the type it returns or the class it belongs to, before its name.
 */
const SECOND_NAME = /^DECLARE_\w*(?:_RetVal|_EVENT)/u;

/**
 * A name as macros alone are named: in capitals, or the engine's delegate
 * macros, which spell their parameters out (`DECLARE_DELEGATE_OneParam`).
 */
const CAPITALS = /^(?:[A-Z][A-Z\d_]+|DECLARE_\w+)$/u;

/**
 * A name in capitals that is not part of the declaration below it, as
 * the macros that inline a function or export it from its module are.
 */
const OWN_LINE_NAME = /^(?!FORCEINLINE$|FORCENOINLINE$|\w+_API$)[A-Z][A-Z\d_]+$/u;

/**
 * Whether a call of a macro stands at an index: a name in capitals and its arguments.
 */
export const isMacroCall = (source: SourceText, index: number) => {
  return CAPITALS.test(tokenAt(source, index).text) && tokenAt(source, index + 1).text === '(';
};

/**
 * Whether the macro at an index annotates the declaration after it.
 */
export const isAnnotation = (source: SourceText, index: number) => {
  return isMacroCall(source, index) && Array.contains(ANNOTATIONS, tokenAt(source, index).text);
};

/**
 * Whether a macro without arguments has the line at an index to itself (`PRAGMA_DISABLE_DEPRECATION_WARNINGS`).
 */
export const isLoneMacro = (source: SourceText, index: number) => {
  const { line, text } = tokenAt(source, index);

  return OWN_LINE_NAME.test(text) && tokenAt(source, index + 1).line > line;
};

/**
 * The position among a macro's arguments of the name it declares, none for a macro that declares nothing: one the
 * table names, a delegate's, or one of the project's own that a body follows, which declares its first argument.
 */
const namePosition = (source: SourceText, index: number): Option.Option<number> => {
  const { text } = tokenAt(source, index);

  if (SECOND_NAME.test(text)) {
    return Option.some(1);
  }

  return Option.orElse(DECLARING.lookup(text), () => {
    const isNamedFirst = DELEGATE_MACRO.test(text) || tokenAt(source, afterGroup(source, index + 1)).text === '{';

    return Option.liftPredicate(0, Function.constant(isNamedFirst));
  });
};

/**
 * The name the macro at an index declares, none where it declares nothing.
 */
export const macroName = (source: SourceText, index: number): Option.Option<string> => {
  return Option.flatMap(namePosition(source, index), (position) => {
    return pipe(
      Array.get(piecesOf(source, index + 2, afterGroup(source, index + 1) - 1), position),
      Option.flatMap(
        Array.findLast((part) => {
          return tokenAt(source, part).kind === 'word';
        }),
      ),
      Option.map((part) => {
        return tokenAt(source, part).text;
      }),
    );
  });
};
