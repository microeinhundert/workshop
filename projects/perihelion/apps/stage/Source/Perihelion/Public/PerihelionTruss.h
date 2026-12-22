#pragma once

#include "CoreMinimal.h"

#include "PerihelionTrussParameters.h"

#include "PerihelionTruss.generated.h"

/**
 * Which truss to program and with what: one entry of `FPerihelionTrusses`.
 */
USTRUCT(BlueprintType)
struct PERIHELION_API FPerihelionTruss
{
	GENERATED_BODY()

	/**
	 * The truss: a rail 0 to 6 from the audience's left, or a flown batten 0 to 19 in `RigLayout::FlownBattens()`
	 * order; Remote Control refuses a command with one outside its range.
	 */
	UPROPERTY()
	int32 Index = 0;

	/**
	 * What to program on it.
	 */
	UPROPERTY()
	FPerihelionTrussParameters Parameters;
};
