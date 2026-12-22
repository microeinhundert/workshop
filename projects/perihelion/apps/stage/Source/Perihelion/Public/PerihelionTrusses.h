#pragma once

#include "CoreMinimal.h"

#include "PerihelionTruss.h"

#include "PerihelionTrusses.generated.h"

/**
 * What to program on the rails and flown battens: the command of `APerihelionStage::SetTrusses`. Entries apply in
 * order, so a later entry wins where two name the same truss.
 */
USTRUCT(BlueprintType)
struct PERIHELION_API FPerihelionTrusses
{
	GENERATED_BODY()

	/**
	 * The rails' entries.
	 */
	UPROPERTY()
	TArray<FPerihelionTruss> Rails;

	/**
	 * The flown battens' entries.
	 */
	UPROPERTY()
	TArray<FPerihelionTruss> Flown;
};
