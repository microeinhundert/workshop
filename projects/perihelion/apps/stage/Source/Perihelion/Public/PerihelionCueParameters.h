#pragma once

#include "CoreMinimal.h"

#include "PerihelionAnswerCueParameters.h"

#include "PerihelionCueParameters.generated.h"

/**
 * The phrase's answer cue and how far it has taken over: `FCueState`.
 */
USTRUCT(BlueprintType)
struct PERIHELION_API FPerihelionCueParameters
{
	GENERATED_BODY()

	/**
	 * The cue.
	 */
	UPROPERTY()
	FPerihelionAnswerCueParameters Cue;

	/**
	 * How far the cue has taken over from the act's look, 0 to 1.
	 */
	UPROPERTY()
	TOptional<double> Level;

	/**
	 * The beats since the cue began, -8 to 8 (negative before it), which times its movement.
	 */
	UPROPERTY()
	TOptional<double> Beat;
};
