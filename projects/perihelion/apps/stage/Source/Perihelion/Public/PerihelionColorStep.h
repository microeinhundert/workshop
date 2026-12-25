#pragma once

#include "CoreMinimal.h"

#include "PerihelionColor.h"
#include "PerihelionPhaserStep.h"

#include "PerihelionColorStep.generated.h"

/**
 * One step of a colour's phaser.
 */
USTRUCT(BlueprintType)
struct PERIHELION_API FPerihelionColorStep : public FPerihelionPhaserStep
{
	GENERATED_BODY()

	/**
	 * What it takes the channel to: a colour, or the preset it follows.
	 */
	UPROPERTY()
	FPerihelionColor Value;

	/**
	 * The share of the step in which the channel goes over from the step before it, 0 to 1: 0 snaps to it, 1 takes the
	 * whole step.
	 */
	UPROPERTY()
	double Transition = 1.0;
};
