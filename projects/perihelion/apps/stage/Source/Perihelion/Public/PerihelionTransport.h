#pragma once

#include "CoreMinimal.h"

#include "PerihelionTransport.generated.h"

/**
 * Whether the show plays, from which moment on its timeline and how fast: the command of
 * `APerihelionStage::SetTransport`. The timeline is as long as the track the show is played to,
 * and is over at its end; without one it is as long as the score that plays, 90 s for the
 * built-in one, and loops. The moment and the rate stay as they are where they are left out, so a
 * command without a moment holds the show or the opening where it is, or plays it on from there.
 */
USTRUCT(BlueprintType)
struct PERIHELION_API FPerihelionTransport
{
	GENERATED_BODY()

	/**
	 * The moment a stage that nobody moved stands at as it launches, seconds.
	 */
	static constexpr double LaunchSeconds = 2.8;

	/**
	 * The moment on the timeline to jump to, seconds, from 0 up to its end. A later one is the end of
	 * a show with a track, and wrapped into one without. A jump ends the opening, one to 0 too.
	 */
	UPROPERTY()
	TOptional<double> Seconds;

	/**
	 * Whether the show, or the opening before it, plays on; false holds it. A show that is over starts again.
	 */
	UPROPERTY()
	bool bIsPlaying = true;

	/**
	 * How fast the show plays, a multiple of real time, 0 to 8: 1 plays the built-in show at its 128 BPM, so a track at
	 * 120 BPM plays it in time at 120 / 128. The stage launches at 1.
	 */
	UPROPERTY()
	TOptional<double> Rate;
};
