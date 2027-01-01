#pragma once

#include "CoreMinimal.h"

#include "PerihelionPhase.generated.h"

/**
 * What the stage plays.
 */
UENUM(BlueprintType)
enum class EPerihelionPhase : uint8
{
	/**
	 * The show, on its timeline.
	 */
	Show,

	/**
	 * The opening before it, which runs on a clock of its own and ends on the show's first beat.
	 */
	Opening,

	/**
	 * Nothing any more: the show ended with its last track, and the stage is dark until it is played on.
	 */
	Over,

	/**
	 * The dark between two tracks of the show, which goes on by itself: for the
	 * pause that was asked for there, or until the next track is ready.
	 */
	Pause,
};
