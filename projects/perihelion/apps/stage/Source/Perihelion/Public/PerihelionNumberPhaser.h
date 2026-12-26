#pragma once

#include "CoreMinimal.h"

#include "PerihelionNumberStep.h"
#include "PerihelionPhaser.h"

#include "PerihelionNumberPhaser.generated.h"

/**
 * A phaser of a number.
 */
USTRUCT(BlueprintType)
struct PERIHELION_API FPerihelionNumberPhaser : public FPerihelionPhaser
{
	GENERATED_BODY()

	/**
	 * The steps, 2 to 16; none where the channel has no phaser.
	 */
	UPROPERTY()
	TArray<FPerihelionNumberStep> Steps;

	/**
	 * Whether two phasers are the same, field for field.
	 */
	bool operator==(const FPerihelionNumberPhaser& Other) const = default;
};
