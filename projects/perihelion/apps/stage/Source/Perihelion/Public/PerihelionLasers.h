#pragma once

#include "CoreMinimal.h"

#include "PerihelionLaser.h"

#include "PerihelionLasers.generated.h"

/**
 * What to program on some or all laser projectors: the command of `APerihelionStage::SetLasers`. Entries apply in
 * order, so a later entry wins where two name the same projector.
 */
USTRUCT(BlueprintType)
struct PERIHELION_API FPerihelionLasers
{
	GENERATED_BODY()

	/**
	 * The entries.
	 */
	UPROPERTY()
	TArray<FPerihelionLaser> Lasers;
};
