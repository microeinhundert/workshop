#pragma once

#include "CoreMinimal.h"

#include "PerihelionScreenCrossingKind.h"
#include "PerihelionScreenCrossingStart.h"

#include "PerihelionScreenCrossing.generated.h"

/**
 * How a use's picture comes in over what its panels showed before. It runs on the show's clock, so it waits while that
 * stands.
 */
USTRUCT(BlueprintType)
struct PERIHELION_API FPerihelionScreenCrossing
{
	GENERATED_BODY()

	/**
	 * How.
	 */
	UPROPERTY()
	EPerihelionScreenCrossingKind Kind = EPerihelionScreenCrossingKind::Cut;

	/**
	 * How long it takes, beats, 0 to 64.
	 */
	UPROPERTY()
	double Beats = 4.0;

	/**
	 * When it begins.
	 */
	UPROPERTY()
	EPerihelionScreenCrossingStart Start = EPerihelionScreenCrossingStart::Now;

	/**
	 * Whether two crossings are the same, field for field.
	 */
	bool operator==(const FPerihelionScreenCrossing& Other) const = default;
};
