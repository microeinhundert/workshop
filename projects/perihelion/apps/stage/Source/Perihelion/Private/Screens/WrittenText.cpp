#include "Screens/WrittenText.h"

THIRD_PARTY_INCLUDES_START
#include <unicode/uchar.h>
#include <unicode/unorm2.h>
THIRD_PARTY_INCLUDES_END

namespace Perihelion::WrittenText
{
	static_assert(sizeof(TCHAR) == sizeof(UChar), "ICU reads and writes a text as UTF-16.");

	namespace
	{
		/**
		 * A text in one of Unicode's forms, no character of which comes out as more than
		 * the given growth in UTF-16; as it was written where ICU cannot bring it there.
		 */
		FString Normalized(const FStringView Text, const UNormalizer2* const Form, const int32 MostGrowth, UErrorCode Error)
		{
			TArray<UChar> Written;
			Written.SetNumUninitialized(FMath::Max(MostGrowth * Text.Len(), 1));
			const int32 Length = unorm2_normalize(Form, reinterpret_cast<const UChar*>(Text.GetData()), Text.Len(), Written.GetData(), Written.Num(), &Error);

			return U_SUCCESS(Error) != 0 ? FString(Length, reinterpret_cast<const TCHAR*>(Written.GetData())) : FString(Text);
		}
	}

	FString Composed(const FStringView Text)
	{
		// Unicode Standard Annex 15, 9: the most a character grows by in UTF-16.
		constexpr int32 MostGrowth = 3;
		UErrorCode Error = U_ZERO_ERROR;
		const UNormalizer2* const Form = unorm2_getNFCInstance(&Error);

		return Normalized(Text, Form, MostGrowth, Error);
	}

	FString Decomposed(const FStringView Text)
	{
		// Unicode Standard Annex 15, 9: the most a character grows by in UTF-16.
		constexpr int32 MostGrowth = 4;
		UErrorCode Error = U_ZERO_ERROR;
		const UNormalizer2* const Form = unorm2_getNFDInstance(&Error);

		return Normalized(Text, Form, MostGrowth, Error);
	}

	bool ShowsNothing(const uint32 Character)
	{
		return u_hasBinaryProperty(static_cast<UChar32>(Character), UCHAR_DEFAULT_IGNORABLE_CODE_POINT) != 0;
	}

	bool IsGap(const uint32 Character)
	{
		const UChar32 Point = static_cast<UChar32>(Character);

		return u_isUWhiteSpace(Point) != 0 || u_charType(Point) == U_CONTROL_CHAR;
	}

	bool IsBlank(const FStringView Text)
	{
		for (int32 Place = 0; Place < Text.Len();)
		{
			UChar32 Character = 0;
			U16_NEXT(Text.GetData(), Place, Text.Len(), Character);

			if (const uint32 Point = static_cast<uint32>(Character); !IsGap(Point) && !ShowsNothing(Point))
			{
				return false;
			}
		}

		return true;
	}
}
