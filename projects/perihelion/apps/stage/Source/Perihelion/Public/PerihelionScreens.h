#pragma once

#include "CoreMinimal.h"

#include "PerihelionScreenUse.h"

#include "PerihelionScreens.generated.h"

/**
 * What to program on some or all LED panels: the command of `APerihelionStage::SetScreens`. A panel shows the latest
 * use that covers it, and the show's own picture where none does; a use whose every panel later ones cover is gone once
 * those have come in.
 */
USTRUCT(BlueprintType)
struct PERIHELION_API FPerihelionScreens
{
	GENERATED_BODY()

	/**
	 * The uses, a later one over an earlier where they cover the same panel: as many as there are panels at most, 39.
	 */
	UPROPERTY()
	TArray<FPerihelionScreenUse> Uses;
};
