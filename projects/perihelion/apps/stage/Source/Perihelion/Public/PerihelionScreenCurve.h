#pragma once

#include "CoreMinimal.h"

#include "PerihelionScreenCurve.generated.h"

/**
 * How a layer's cycle runs through: `EScreenCurve`.
 */
UENUM(BlueprintType)
enum class EPerihelionScreenCurve : uint8
{
	/**
	 * Evenly.
	 */
	Linear,

	/**
	 * Slow at both ends.
	 */
	Sine,

	/**
	 * Fast from its start, settling.
	 */
	Snap,

	/**
	 * Past its end and back.
	 */
	Swing,
};
