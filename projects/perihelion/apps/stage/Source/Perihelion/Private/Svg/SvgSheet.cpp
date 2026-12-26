#include "Svg/SvgSheet.h"

#include "Svg/SvgLimits.h"
#include "Svg/SvgScanner.h"

namespace Perihelion::SvgSheet
{
	namespace
	{
		/**
		 * The most rules all sheets of a drawing hold, which each element is held against.
		 */
		constexpr int32 MostRules = 256;

		/**
		 * The most properties one rule or attribute gives.
		 */
		constexpr int32 MostDeclarations = 64;

		/**
		 * A style's text without its comments. Unset where one has no end.
		 */
		TOptional<FString> PlainOf(const FStringView Text)
		{
			FString Plain;
			int32 Next = 0;

			while (Next < Text.Len())
			{
				if (!Text.Mid(Next, 2).Equals(TEXT("/*")))
				{
					Plain.AppendChar(Text[Next]);
					++Next;
					continue;
				}

				Next += 2;

				while (Next < Text.Len() && !Text.Mid(Next, 2).Equals(TEXT("*/")))
				{
					++Next;
				}

				if (Next >= Text.Len())
				{
					return {};
				}

				Next += 2;
			}

			return Plain;
		}

		/**
		 * The declarations of a style's text that holds no comment.
		 */
		TValueOrError<TArray<FSvgDeclaration>, FString> PlainDeclarationsOf(const FStringView Text)
		{
			TArray<FSvgDeclaration> Declarations;
			FSvgScanner Scanner(Text);

			while (!Scanner.IsAtEnd())
			{
				const FStringView Declaration = TrimmedOf(Scanner.Until(TEXT(';')));
				Scanner.Skip(TEXT(';'));

				if (Declaration.IsEmpty())
				{
					continue;
				}

				FSvgScanner Parts(Declaration);
				const FString Property = SmallOf(TrimmedOf(Parts.Until(TEXT(':'))));

				if (!Parts.Skip(TEXT(':')))
				{
					return MakeError(FString(TEXT("its style holds something that is no property with a value.")));
				}

				const FString Value(TrimmedOf(Parts.Until(TEXT('\0'))));

				for (const TCHAR Character : FStringView(Value))
				{
					if (Character == TEXT('!'))
					{
						return MakeError(FString(TEXT("!important is not taken; write the value where it is meant.")));
					}
				}

				if (Declarations.Num() >= MostDeclarations)
				{
					return MakeError(FString(TEXT("its style gives more than 64 properties at once.")));
				}

				Declarations.Add({.Property = Property, .Value = Value});
			}

			return MakeValue(MoveTemp(Declarations));
		}

		/**
		 * A rule for what a selector picks. Unset for one that is not a name, a class or an `id` alone.
		 */
		TOptional<FSvgRule> RuleOf(const FStringView Selector)
		{
			FSvgRule Rule;
			FSvgScanner Scanner(Selector);

			if (Selector.Equals(TEXT("*")))
			{
				return Rule;
			}

			Rule.Rank = 1;

			if (Scanner.Skip(TEXT('.')))
			{
				Rule.Rank = 2;
			}
			else if (Scanner.Skip(TEXT('#')))
			{
				Rule.Rank = 3;
			}

			Rule.Name = FString(Scanner.Word());

			return Rule.Name.IsEmpty() || !Scanner.IsAtEnd() ? TOptional<FSvgRule>() : Rule;
		}
	}

	TValueOrError<TArray<FSvgDeclaration>, FString> DeclarationsOf(const FStringView Text)
	{
		const TOptional<FString> Plain = PlainOf(Text);

		return Plain.IsSet() ? PlainDeclarationsOf(Plain.GetValue()) : MakeError(FString(TEXT("a comment in its style has no end.")));
	}

	TOptional<FString> Add(FSvgSheets& Sheets, const FStringView Text)
	{
		const TOptional<FString> Plain = PlainOf(Text);

		if (!Plain.IsSet())
		{
			return FString(TEXT("a comment in it has no end."));
		}

		FSvgScanner Scanner(Plain.GetValue());
		Scanner.SkipSpace();

		while (!Scanner.IsAtEnd())
		{
			if (Scanner.Peek() == TEXT('@'))
			{
				return FString(TEXT("rules that begin with @ (@import, @font-face, @media, @keyframes) are not taken; put the colours into the shapes and move the drawing with the layer."));
			}

			FSvgScanner Selectors(Scanner.Until(TEXT('{')));

			if (!Scanner.Skip(TEXT('{')))
			{
				return FString(TEXT("a rule in it has no {."));
			}

			TValueOrError<TArray<FSvgDeclaration>, FString> Declarations = PlainDeclarationsOf(Scanner.Until(TEXT('}')));

			if (!Scanner.Skip(TEXT('}')))
			{
				return FString(TEXT("a rule in it has no }."));
			}

			if (Declarations.HasError())
			{
				return Declarations.StealError();
			}

			while (!Selectors.IsAtEnd())
			{
				TOptional<FSvgRule> Rule = RuleOf(TrimmedOf(Selectors.Until(TEXT(','))));
				Selectors.Skip(TEXT(','));

				if (!Rule.IsSet())
				{
					return FString(TEXT("a rule in it picks its elements by more than one name, class or id; give the shapes a class each."));
				}

				if (Sheets.Rules.Num() >= MostRules)
				{
					return FString(TEXT("the drawing has more than 256 rules; share them between the shapes that look alike."));
				}

				Rule.GetValue().Block = Sheets.Blocks.Num();
				Sheets.Rules.Add(MoveTemp(Rule.GetValue()));
			}

			Sheets.Blocks.Add(Declarations.StealValue());
			Scanner.SkipSpace();
		}

		return {};
	}

	TArray<FStringView> ClassesOf(const FSvgNode& Node)
	{
		TArray<FStringView> Classes;
		const FString* const Own = Node.Find(TEXT("class"));
		const FStringView Text = Own ? FStringView(*Own) : FStringView();
		int32 First = 0;

		for (int32 Next = 0; Next <= Text.Len(); ++Next)
		{
			const bool bIsBetween = Next == Text.Len() || Text[Next] == TEXT(' ') || Text[Next] == TEXT('\t') || Text[Next] == TEXT('\n') || Text[Next] == TEXT('\r');

			if (!bIsBetween)
			{
				continue;
			}

			if (Next > First)
			{
				Classes.Add(Text.Mid(First, Next - First));
			}

			First = Next + 1;
		}

		return Classes;
	}

	bool IsFor(const FSvgRule& Rule, const FSvgNode& Node, const TConstArrayView<FStringView> Classes)
	{
		if (Rule.Rank < 2)
		{
			return Rule.Rank == 0 || Rule.Name.Equals(Node.Name);
		}

		if (Rule.Rank == 3)
		{
			const FString* const Id = Node.Find(TEXT("id"));

			return Id && Rule.Name.Equals(*Id);
		}

		for (const FStringView Class : Classes)
		{
			if (Class.Equals(Rule.Name))
			{
				return true;
			}
		}

		return false;
	}
}
