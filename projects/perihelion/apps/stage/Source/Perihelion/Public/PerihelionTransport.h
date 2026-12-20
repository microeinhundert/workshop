#pragma once

#include "CoreMinimal.h"

#include "PerihelionTransport.generated.h"

/**
 * Where the show stands on its timeline and how it moves on: the command of `APerihelionStage::SetTransport`. The timeline is 90 s long (six acts of 32 beats at 128 BPM) and loops. Its defaults
 * are the stage's opening: 2.8 s in, playing in real time.
 */
USTRUCT(BlueprintType)
struct PERIHELION_API FPerihelionTransport
{
	GENERATED_BODY()

	/** The moment on the timeline, seconds, from 0 up to 90; a value outside is wrapped into it. */
	UPROPERTY()
	double Seconds = 2.8;

	/** Whether the show plays on from that moment; false holds it there. */
	UPROPERTY()
	bool bIsPlaying = true;

	/**
	 * How fast the show plays, a multiple of real time, 0 or more (a negative rate counts as 0): 1 plays the built-in show at its 128 BPM, so a track at 120 BPM plays it in time at 120 / 128.
	 */
	UPROPERTY()
	double Rate = 1.0;
};
