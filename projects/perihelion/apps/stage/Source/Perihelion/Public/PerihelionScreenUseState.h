#pragma once

#include "CoreMinimal.h"

#include "PerihelionScreenUse.h"

#include "PerihelionScreenUseState.generated.h"

/**
 * A use as the stage reports it.
 */
USTRUCT(BlueprintType)
struct PERIHELION_API FPerihelionScreenUseState
{
	GENERATED_BODY()

	/**
	 * The use as it was asked for, with the layers of its preset as its own where that has been removed.
	 */
	UPROPERTY()
	FPerihelionScreenUse Use;

	/**
	 * How far it has come in over what its panels showed before, 0 to 1: 0 while it waits for its start, 1 once its
	 * crossing is over.
	 */
	UPROPERTY()
	double Crossed = 1.0;

	/**
	 * Whether two report the same, field for field.
	 */
	bool operator==(const FPerihelionScreenUseState& Other) const = default;
};
