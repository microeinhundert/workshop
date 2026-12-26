#pragma once

#include "CoreMinimal.h"

#include "PerihelionScreenCrossingKind.generated.h"

/**
 * How a use's picture comes in over what its panels showed before: `EScreenCrossing`.
 */
UENUM(BlueprintType)
enum class EPerihelionScreenCrossingKind : uint8
{
	/**
	 * At once: its beats are not read.
	 */
	Cut,

	/**
	 * One fades out as the other fades in.
	 */
	Cross,

	/**
	 * The old one fades to black, and the new one from it.
	 */
	Dip,

	/**
	 * An edge passes from the left.
	 */
	Wipe,

	/**
	 * A circle opens from the centre.
	 */
	Iris,
};
