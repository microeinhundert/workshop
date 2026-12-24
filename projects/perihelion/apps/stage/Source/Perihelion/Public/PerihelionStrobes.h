#pragma once

#include "CoreMinimal.h"

#include "PerihelionStrobe.h"

#include "PerihelionStrobes.generated.h"

/**
 * What to program on some or all strobes of the field under the roof: the command of `APerihelionStage::SetStrobes`.
 * Entries apply in order, so a later entry wins where two name the same strobe.
 */
USTRUCT(BlueprintType)
struct PERIHELION_API FPerihelionStrobes
{
	GENERATED_BODY()

	/**
	 * The entries.
	 */
	UPROPERTY()
	TArray<FPerihelionStrobe> Strobes;
};
