#pragma once

#include "CoreMinimal.h"

#include "PerihelionPhaserStep.h"

#include "PerihelionNumberStep.generated.h"

/**
 * One step of a number's phaser.
 */
USTRUCT(BlueprintType)
struct PERIHELION_API FPerihelionNumberStep : public FPerihelionPhaserStep
{
	GENERATED_BODY()

	/**
	 * What it takes the channel to, in the channel's unit.
	 */
	UPROPERTY()
	double Value = 0.0;

	/**
	 * The share of the step in which the channel goes over from the step before it, 0 to 1: 0 snaps to it, 1 takes the
	 * whole step.
	 */
	UPROPERTY()
	double Transition = 1.0;

	/**
	 * Whether two steps are the same, field for field.
	 */
	bool operator==(const FPerihelionNumberStep& Other) const = default;
};
