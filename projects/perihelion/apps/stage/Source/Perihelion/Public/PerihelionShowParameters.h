#pragma once

#include "CoreMinimal.h"

#include "PerihelionClockParameters.h"
#include "PerihelionCueParameters.h"
#include "PerihelionEffectsParameters.h"
#include "PerihelionPaletteParameters.h"
#include "PerihelionScreenParameters.h"

#include "PerihelionShowParameters.generated.h"

/**
 * The show's state to program beside the rig: the command of `APerihelionStage::SetShow`, which mirrors what the
 * programmer may set of the show model's `FShowState` (`ShowFrame.h`), as each of its parts mirrors the model's. Every
 * field is optional: a field left out keeps what the programmer held before, and a field the programmer never
 * held follows playback until it does. Remote Control refuses a command with a value outside its range. Playback builds
 * the rig's frame from the show state as programmed, so a programmed act plays that act's looks and a programmed beat
 * moves every chase. Whether the solo set shows is the View's (`SetView`), not the programmer's.
 */
USTRUCT(BlueprintType)
struct PERIHELION_API FPerihelionShowParameters
{
	GENERATED_BODY()

	/**
	 * Where the score stands.
	 */
	UPROPERTY()
	FPerihelionClockParameters Clock;

	/**
	 * The act's colours.
	 */
	UPROPERTY()
	FPerihelionPaletteParameters Palette;

	/**
	 * The phrase's answer cue.
	 */
	UPROPERTY()
	FPerihelionCueParameters Cue;

	/**
	 * The screens.
	 */
	UPROPERTY()
	FPerihelionScreenParameters Screens;

	/**
	 * The special effects.
	 */
	UPROPERTY()
	FPerihelionEffectsParameters Effects;

	/**
	 * Whether the baffles are flown in over the stage, closing the space above the rig (`FShowState::BafflesDown` at 1
	 * or at 0).
	 */
	UPROPERTY()
	TOptional<bool> bAreBafflesFlownIn;
};
