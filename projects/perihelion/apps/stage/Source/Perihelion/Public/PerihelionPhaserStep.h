#pragma once

#include "CoreMinimal.h"

#include "PerihelionPhaserStep.generated.h"

/**
 * One step of a phaser, without what it takes the channel to.
 */
USTRUCT(BlueprintType)
struct PERIHELION_API FPerihelionPhaserStep
{
	GENERATED_BODY()

	/**
	 * How long it lasts beside the others, 0.01 to 100: a step of 2 lasts twice as long as one of 1.
	 */
	UPROPERTY()
	double Width = 1.0;

	/**
	 * Whether two steps last as long.
	 */
	bool operator==(const FPerihelionPhaserStep& Other) const = default;
};
