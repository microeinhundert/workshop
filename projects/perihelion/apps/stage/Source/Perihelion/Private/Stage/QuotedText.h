#pragma once

#include "Containers/StringView.h"
#include "Containers/UnrealString.h"

namespace Perihelion
{
	/**
	 * A name or a value out of a text from outside as an answer quotes it: of a long one its beginning alone.
	 */
	inline FString QuotedOf(const FStringView Text)
	{
		constexpr int32 Most = 64;

		if (Text.Len() <= Most)
		{
			return FString(Text);
		}

		// The first half of a character is none by itself.
		const bool bIsParted = Text[Most - 1] >= 0xD800 && Text[Most - 1] < 0xDC00;

		return FString(Text.Left(Most - (bIsParted ? 1 : 0))) + TEXT("...");
	}
}
