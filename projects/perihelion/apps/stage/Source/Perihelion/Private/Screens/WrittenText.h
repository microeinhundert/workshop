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
	 * Whether a character shows nothing by itself where a typeface does not serve it: Unicode's own property
	 * (`Default_Ignorable_Code_Point`), which a joiner, a mark of direction and a choice of a variant have.
	 */
	bool ShowsNothing(uint32 Character);
}
