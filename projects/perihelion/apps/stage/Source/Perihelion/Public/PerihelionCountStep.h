#pragma once

#include "CoreMinimal.h"

#include "PerihelionPhaserStep.h"

#include "PerihelionCountStep.generated.h"

/**
 * One step of a count's phaser, which snaps to it: there is nothing between two gobos.
 */
USTRUCT(BlueprintType)
struct PERIHELION_API FPerihelionCountStep : public FPerihelionPhaserStep
{
	GENERATED_BODY()

	/**
	 * What it takes the channel to.
	 */
	UPROPERTY()
	int32 Value = 0;
};
