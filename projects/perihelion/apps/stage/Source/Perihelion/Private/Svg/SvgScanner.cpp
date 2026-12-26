#include "Svg/SvgScanner.h"

namespace Perihelion
{
	namespace
	{
		/**
		 * Whether a character is white space.
		 */
		bool IsSpace(const TCHAR Character)
		{
			return Character == TEXT(' ') || Character == TEXT('\t') || Character == TEXT('\n') || Character == TEXT('\r') || Character == TEXT('\f');
		}

		/**
		 * Whether a character is a digit.
		 */
		bool IsDigit(const TCHAR Character)
		{
			return Character >= TEXT('0') && Character <= TEXT('9');
		}

		/**
		 * Whether a character is a letter of English.
		 */
		bool IsLetter(const TCHAR Character)
		{
			return (Character >= TEXT('a') && Character <= TEXT('z')) || (Character >= TEXT('A') && Character <= TEXT('Z'));
		}

		/**
		 * The most a number's exponent is counted to: past it every number is none or 0.
		 */
		constexpr int32 MostExponent = 400;

		/**
		 * Reads a number's exponent and moves the place past it. 0 where none stands there: an `e` without a number
		 * after it belongs to what follows, such as `em`.
		 */
		int32 ExponentAt(const FStringView Text, int32& Place)
		{
			if (Place >= Text.Len() || (Text[Place] != TEXT('e') && Text[Place] != TEXT('E')))
			{
				return 0;
			}

			int32 Next = Place + 1;
			const bool bIsSmall = Next < Text.Len() && Text[Next] == TEXT('-');

			if (bIsSmall || (Next < Text.Len() && Text[Next] == TEXT('+')))
			{
				++Next;
			}

			if (Next >= Text.Len() || !IsDigit(Text[Next]))
			{
				return 0;
			}

			int32 Exponent = 0;

			while (Next < Text.Len() && IsDigit(Text[Next]))
			{
				Exponent = FMath::Min(10 * Exponent + (Text[Next] - TEXT('0')), MostExponent);
				++Next;
			}

			Place = Next;

			return bIsSmall ? -Exponent : Exponent;
		}
	}

	void FSvgScanner::SkipSpace()
	{
		while (IsSpace(Peek()))
		{
			++Next;
		}
	}

	void FSvgScanner::SkipComma()
	{
		SkipSpace();

		if (Skip(TEXT(',')))
		{
			SkipSpace();
		}
	}

	bool FSvgScanner::Skip(const TCHAR Character)
	{
		if (IsAtEnd() || Text[Next] != Character)
		{
			return false;
		}

		++Next;

		return true;
	}

	TOptional<double> FSvgScanner::Number()
	{
		const int32 First = Next;
		const bool bIsNegative = Peek() == TEXT('-');

		if (Peek() == TEXT('-') || Peek() == TEXT('+'))
		{
			++Next;
		}

		double Digits = 0.0;
		int32 Exponent = 0;
		bool bHasDigits = false;

		while (IsDigit(Peek()))
		{
			Digits = 10.0 * Digits + (Text[Next] - TEXT('0'));
			bHasDigits = true;
			++Next;
		}

		if (Peek() == TEXT('.') && (bHasDigits || (Next + 1 < Text.Len() && IsDigit(Text[Next + 1]))))
		{
			++Next;

			while (IsDigit(Peek()))
			{
				// Digits past what a double holds change nothing.
				if (Exponent > -MostExponent && Digits < 1e17)
				{
					Digits = 10.0 * Digits + (Text[Next] - TEXT('0'));
					--Exponent;
				}

				bHasDigits = true;
				++Next;
			}
		}

		if (!bHasDigits)
		{
			Next = First;

			return {};
		}

		Exponent += ExponentAt(Text, Next);
		const double Value = (bIsNegative ? -1.0 : 1.0) * (Exponent < 0 ? Digits / FMath::Pow(10.0, static_cast<double>(FMath::Min(-Exponent, 300))) : Digits * FMath::Pow(10.0, static_cast<double>(FMath::Min(Exponent, 300))));

		// What a drawing means by such numbers is nothing: the panels are a few thousand LEDs wide.
		if (!FMath::IsFinite(Value) || FMath::Abs(Value) > 1e12)
		{
			Next = First;

			return {};
		}

		return Value;
	}

	TOptional<bool> FSvgScanner::Flag()
	{
		if (Skip(TEXT('0')))
		{
			return false;
		}

		if (Skip(TEXT('1')))
		{
			return true;
		}

		return {};
	}

	FStringView FSvgScanner::Word()
	{
		const int32 First = Next;

		while (IsLetter(Peek()) || IsDigit(Peek()) || Peek() == TEXT('-') || Peek() == TEXT('_'))
		{
			++Next;
		}

		return Text.Mid(First, Next - First);
	}

	FStringView FSvgScanner::Until(const TCHAR Character)
	{
		const int32 First = Next;

		while (!IsAtEnd() && Text[Next] != Character)
		{
			++Next;
		}

		return Text.Mid(First, Next - First);
	}

	TOptional<double> LengthOf(const FStringView Text, const double Whole)
	{
		FSvgScanner Scanner(TrimmedOf(Text));
		const TOptional<double> Number = Scanner.Number();

		if (!Number.IsSet())
		{
			return {};
		}

		if (Scanner.Skip(TEXT('%')))
		{
			return Scanner.IsAtEnd() ? Number.GetValue() / 100.0 * Whole : TOptional<double>();
		}

		const FString Unit = SmallOf(Scanner.Word());

		if (!Scanner.IsAtEnd())
		{
			return {};
		}

		// CSS counts 96 of its units to an inch.
		constexpr double Inch = 96.0;

		if (Unit.IsEmpty() || Unit.Equals(TEXT("px")))
		{
			return Number;
		}

		if (Unit.Equals(TEXT("in")))
		{
			return Inch * Number.GetValue();
		}

		if (Unit.Equals(TEXT("cm")))
		{
			return Inch / 2.54 * Number.GetValue();
		}

		if (Unit.Equals(TEXT("mm")))
		{
			return Inch / 25.4 * Number.GetValue();
		}

		if (Unit.Equals(TEXT("pt")))
		{
			return Inch / 72.0 * Number.GetValue();
		}

		if (Unit.Equals(TEXT("pc")))
		{
			return Inch / 6.0 * Number.GetValue();
		}

		return {};
	}

	TOptional<double> ShareOf(const FStringView Text)
	{
		FSvgScanner Scanner(TrimmedOf(Text));
		const TOptional<double> Number = Scanner.Number();

		if (!Number.IsSet())
		{
			return {};
		}

		const double Share = Scanner.Skip(TEXT('%')) ? Number.GetValue() / 100.0 : Number.GetValue();

		return Scanner.IsAtEnd() ? Share : TOptional<double>();
	}

	FStringView TrimmedOf(const FStringView Text)
	{
		int32 First = 0;
		int32 End = Text.Len();

		while (First < End && IsSpace(Text[First]))
		{
			++First;
		}

		while (End > First && IsSpace(Text[End - 1]))
		{
			--End;
		}

		return Text.Mid(First, End - First);
	}

	FString SmallOf(const FStringView Text)
	{
		FString Small;

		for (const TCHAR Character : Text)
		{
			Small.AppendChar(Character >= TEXT('A') && Character <= TEXT('Z') ? static_cast<TCHAR>(Character - TEXT('A') + TEXT('a')) : Character);
		}

		return Small;
	}
}
