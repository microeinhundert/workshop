#pragma once

#include "CoreMinimal.h"

/**
 * What Unicode says of a text as somebody wrote it, before a typeface sets it.
 */
namespace Perihelion::WrittenText
{
	/**
	 * A text in its composed form (NFC): a letter and the marks written after it as the one character Unicode has for
	 * them, so that a name copied from a file's, whose accents stand apart, is the name as it is typed.
	 */
	FString Composed(FStringView Text);

	/**
	 * A text in its decomposed form (NFD): every letter apart from the
	 * marks it carries, as some file systems write the name of a file.
	 */
	FString Decomposed(FStringView Text);

	/**
	 * Whether a character shows nothing by itself where a typeface does not serve it: Unicode's own property
	 * (`Default_Ignorable_Code_Point`), which a joiner, a mark of direction and a choice of a variant have.
	 */
	bool ShowsNothing(uint32 Character);

	/**
	 * Whether a character is white space (Unicode's `White_Space`) or a control character, which stand for a gap.
	 */
	bool IsGap(uint32 Character);

	/**
	 * Whether a text has nothing to see: every character of it is a gap or shows nothing by itself, or there is none.
	 */
	bool IsBlank(FStringView Text);
}
