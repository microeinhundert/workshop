#pragma once

#include "CoreMinimal.h"

#include "PerihelionLaserParameters.h"

#include "PerihelionLaser.generated.h"

/** Which laser projector to program and with what: one entry of `FPerihelionLasers`. */
USTRUCT(BlueprintType)
struct PERIHELION_API FPerihelionLaser
{
	GENERATED_BODY()

	/** The projector, 0 to 5: the low pair, the wing pair, the upper pair, each left before right; Remote Control refuses a command with one outside that range. */
	UPROPERTY()
	int32 Index = 0;

	/** What to program on it. */
	UPROPERTY()
	FPerihelionLaserParameters Parameters;
};
