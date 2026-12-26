#include "Svg/SvgSheet.h"

#include "Svg/SvgLimits.h"
#include "Svg/SvgScanner.h"

namespace Perihelion::SvgSheet
{
	namespace
	{
		/**
		 * The most rules a drawing's sheets hold, which each element is held against.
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
				Rule.Name = TEXT("*");

				return Rule;
			}

			if (Scanner.Skip(TEXT('.')))
			{
				Rule.Rank = 1;
			}
			else if (Scanner.Skip(TEXT('#')))
			{
				Rule.Rank = 2;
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

	TValueOrError<TArray<FSvgRule>, FString> RulesOf(const FStringView Text)
	{
		const TOptional<FString> Plain = PlainOf(Text);

		if (!Plain.IsSet())
		{
			return MakeError(FString(TEXT("a comment in it has no end.")));
		}

		TArray<FSvgRule> Rules;
		FSvgScanner Scanner(Plain.GetValue());
		Scanner.SkipSpace();

		while (!Scanner.IsAtEnd())
		{
			if (Scanner.Peek() == TEXT('@'))
			{
				return MakeError(FString(TEXT("rules that begin with @ (@import, @font-face, @media, @keyframes) are not taken; put the colours into the shapes and move the drawing with the layer.")));
			}

			FSvgScanner Selectors(Scanner.Until(TEXT('{')));

			if (!Scanner.Skip(TEXT('{')))
			{
				return MakeError(FString(TEXT("a rule in it has no {.")));
			}

			TValueOrError<TArray<FSvgDeclaration>, FString> Declarations = PlainDeclarationsOf(Scanner.Until(TEXT('}')));

			if (!Scanner.Skip(TEXT('}')))
			{
				return MakeError(FString(TEXT("a rule in it has no }.")));
			}

			if (Declarations.HasError())
			{
				return MakeError(Declarations.StealError());
			}

			while (!Selectors.IsAtEnd())
			{
				TOptional<FSvgRule> Rule = RuleOf(TrimmedOf(Selectors.Until(TEXT(','))));
				Selectors.Skip(TEXT(','));

				if (!Rule.IsSet())
				{
					return MakeError(FString(TEXT("a rule in it picks its elements by more than one name, class or id; give the shapes a class each.")));
				}

				if (Rules.Num() >= MostRules)
				{
					return MakeError(FString(TEXT("it has more than 256 rules; share them between the shapes that look alike.")));
				}

				Rule.GetValue().Declarations = Declarations.GetValue();
				Rules.Add(MoveTemp(Rule.GetValue()));
			}

			Scanner.SkipSpace();
		}

		return MakeValue(MoveTemp(Rules));
	}

	bool IsFor(const FSvgRule& Rule, const FSvgNode& Node)
	{
		if (Rule.Rank == 0)
		{
			return Rule.Name.Equals(TEXT("*")) || Rule.Name.Equals(Node.Name);
		}

		const FString* const Own = Node.Find(Rule.Rank == 1 ? TEXT("class") : TEXT("id"));

		if (!Own)
		{
			return false;
		}

		if (Rule.Rank == 2)
		{
			return Rule.Name.Equals(*Own);
		}

		FSvgScanner Classes(*Own);
		Classes.SkipSpace();

		while (!Classes.IsAtEnd())
		{
			const FStringView Class = Classes.Word();

			if (Class.IsEmpty())
			{
				// No rule names a class with such a character.
				Classes.Skip(Classes.Peek());
			}
			else if (Class.Equals(Rule.Name))
			{
				return true;
			}

			Classes.SkipSpace();
		}

		return false;
	}
}
