#pragma once

#include "CoreMinimal.h"

#include "PerihelionColor.h"
#include "PerihelionCueFocus.h"
#include "PerihelionLaserCue.h"
#include "PerihelionScreenMotif.h"

#include "PerihelionAnswerCueParameters.generated.h"

/**
 * One answer cue, what a phrase's second half turns to: `FAnswerCue`.
 */
USTRUCT(BlueprintType)
struct PERIHELION_API FPerihelionAnswerCueParameters
{
	GENERATED_BODY()

	/**
	 * How the heads refocus.
	 */
	UPROPERTY()
	TOptional<EPerihelionCueFocus> Focus;

	/**
	 * The LED wall's graphic.
	 */
	UPROPERTY()
	TOptional<EPerihelionScreenMotif> Motif;

	/**
	 * The level the act's screen look falls to under the motif, 0 to 1.
	 */
	UPROPERTY()
	TOptional<double> BackdropLevel;

	/**
	 * The laser look.
	 */
	UPROPERTY()
	TOptional<EPerihelionLaserCue> Laser;

	/**
	 * The gel the heads take on.
	 */
	UPROPERTY()
	TOptional<FPerihelionColor> Gel;
};
