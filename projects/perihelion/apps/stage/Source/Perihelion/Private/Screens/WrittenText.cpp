#include "Screens/WrittenText.h"

THIRD_PARTY_INCLUDES_START
#include <unicode/uchar.h>
#include <unicode/unorm2.h>
THIRD_PARTY_INCLUDES_END

namespace Perihelion::WrittenText
{
	static_assert(sizeof(TCHAR) == sizeof(UChar), "ICU reads and writes a text as UTF-16.");

	FString Composed(const FStringView Text)
	{
		// No character comes out as more than three of UTF-16 (Unicode Standard Annex 15, 9).
		constexpr int32 MostGrowth = 3;
		TArray<UChar> Written;
		Written.SetNumUninitialized(FMath::Max(MostGrowth * Text.Len(), 1));
		UErrorCode Error = U_ZERO_ERROR;
		const UNormalizer2* const Form = unorm2_getNFCInstance(&Error);
		const int32 Length = unorm2_normalize(Form, reinterpret_cast<const UChar*>(Text.GetData()), Text.Len(), Written.GetData(), Written.Num(), &Error);

		// What ICU cannot compose stays as it was written.
		return U_SUCCESS(Error) != 0 ? FString(Length, reinterpret_cast<const TCHAR*>(Written.GetData())) : FString(Text);
	}

	bool ShowsNothing(const uint32 Character)
	{
		return u_hasBinaryProperty(static_cast<UChar32>(Character), UCHAR_DEFAULT_IGNORABLE_CODE_POINT) != 0;
	}
}
