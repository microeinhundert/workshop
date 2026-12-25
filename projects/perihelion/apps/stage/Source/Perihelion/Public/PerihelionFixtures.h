#pragma once

#include "CoreMinimal.h"

#include "PerihelionFixture.h"

#include "PerihelionFixtures.generated.h"

/**
 * What to program on some or all heads: the command of `APerihelionStage::SetFixtures`. Entries apply in order, so a
 * later entry wins where two name the same head.
 */
USTRUCT(BlueprintType)
struct PERIHELION_API FPerihelionFixtures
{
	GENERATED_BODY()

	/**
	 * The entries.
	 */
	UPROPERTY()
	TArray<FPerihelionFixture> Fixtures;
};
