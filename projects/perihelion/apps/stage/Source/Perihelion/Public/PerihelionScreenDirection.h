#pragma once

#include "CoreMinimal.h"

#include "PerihelionScreenDirection.generated.h"

/**
 * Which way a layer's cycle runs: `EScreenDirection`.
 */
UENUM(BlueprintType)
enum class EPerihelionScreenDirection : uint8
{
	/**
	 * From its start to its end.
	 */
	Forward,

	/**
	 * From its end to its start.
	 */
	Backward,

	/**
	 * There in one cycle and back in the next.
	 */
	Alternate,
};
