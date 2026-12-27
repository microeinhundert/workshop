#pragma once

#include "CoreMinimal.h"

#include "PerihelionColorStep.h"
#include "PerihelionPhaser.h"

#include "PerihelionColorPhaser.generated.h"

/**
 * A phaser of a colour.
 */
USTRUCT(BlueprintType)
struct PERIHELION_API FPerihelionColorPhaser : public FPerihelionPhaser
{
	GENERATED_BODY()

	/**
	 * The steps, 2 to 16; none where the channel has no phaser.
	 */
	UPROPERTY()
	TArray<FPerihelionColorStep> Steps;
};
