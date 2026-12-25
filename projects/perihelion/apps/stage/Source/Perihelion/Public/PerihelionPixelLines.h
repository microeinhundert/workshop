#pragma once

#include "CoreMinimal.h"

#include "PerihelionPixelLine.h"

#include "PerihelionPixelLines.generated.h"

/**
 * What to program on some or all pixel lines under the roof: the command of `APerihelionStage::SetPixelLines`. Entries
 * apply in order, so a later entry wins where two name the same stretch.
 */
USTRUCT(BlueprintType)
struct PERIHELION_API FPerihelionPixelLines
{
	GENERATED_BODY()

	/**
	 * The entries.
	 */
	UPROPERTY()
	TArray<FPerihelionPixelLine> Lines;
};
