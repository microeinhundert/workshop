#pragma once

#include "CoreMinimal.h"

#include "PerihelionClockParameters.generated.h"

/**
 * Where the score stands, as the looks see it: `FShowClock`. The transport moves the score; a programmed field holds
 * what every look reads, whatever the transport's moment.
 */
USTRUCT(BlueprintType)
struct PERIHELION_API FPerihelionClockParameters
{
	GENERATED_BODY()

	/**
	 * The show time the looks animate on, seconds, 0 up to 90.
	 */
	UPROPERTY()
	TOptional<double> Seconds;

	/**
	 * The tempo, beats per minute, 0 to 300.
	 */
	UPROPERTY()
	TOptional<double> Tempo;

	/**
	 * The beat with its fraction, 0 up to 192: every chase and every truss moves on it.
	 */
	UPROPERTY()
	TOptional<double> Beat;

	/**
	 * The kick's envelope, 0 to 1: 1 on each beat, falling toward 0 until the next.
	 */
	UPROPERTY()
	TOptional<double> Pulse;

	/**
	 * The bar, 0 to 47.
	 */
	UPROPERTY()
	TOptional<int32> Bar;

	/**
	 * The phrase, 0 to 11.
	 */
	UPROPERTY()
	TOptional<int32> Phrase;

	/**
	 * The beats into the phrase, 0 up to 16; the answer cue runs from beat 8.
	 */
	UPROPERTY()
	TOptional<double> PhraseBeat;

	/**
	 * The act, 0 to 5, whose looks play.
	 */
	UPROPERTY()
	TOptional<int32> Act;
};
