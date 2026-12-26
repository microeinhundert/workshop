#pragma once

#include "CoreMinimal.h"

#include "PerihelionCountStep.h"
#include "PerihelionPhaser.h"

#include "PerihelionCountPhaser.generated.h"

/**
 * A phaser of a count.
 */
USTRUCT(BlueprintType)
struct PERIHELION_API FPerihelionCountPhaser : public FPerihelionPhaser
{
	GENERATED_BODY()

	/**
	 * The steps, 2 to 16; none where the channel has no phaser.
	 */
	UPROPERTY()
	TArray<FPerihelionCountStep> Steps;

	/**
	 * Whether two phasers are the same, field for field.
	 */
	bool operator==(const FPerihelionCountPhaser& Other) const = default;
};
