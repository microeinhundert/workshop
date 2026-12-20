#pragma once

#include "CoreMinimal.h"

#include "PerihelionShowParameters.generated.h"

/**
 * The show's global parameters to program: the command of `APerihelionStage::SetShow`. Every field is optional: a field left out keeps what the programmer held before, and a parameter the
 * programmer never held follows playback until it does. Playback still plays every fixture, screen and laser from these parameters as it does from its own: a held act plays that act's looks. A
 * value outside its range is clamped into it.
 */
USTRUCT(BlueprintType)
struct PERIHELION_API FPerihelionShowParameters
{
	GENERATED_BODY()

	/** The act whose looks the stage plays, 0 to 5, each with its own palette and effects. */
	UPROPERTY()
	TOptional<int32> Act;

	/** The cue each phrase answers its main look with, 0 to 11: where the fixtures aim, the LED motif, the backdrop's level, the laser pattern and the gel. */
	UPROPERTY()
	TOptional<int32> Cue;

	/** How far the cue has taken over from the main look, 0 (the main look) to 1 (the cue). */
	UPROPERTY()
	TOptional<double> CueLevel;

	/** The palette's first colour: linear RGB, each channel 0 to 1; alpha is ignored. */
	UPROPERTY()
	TOptional<FLinearColor> PrimaryColor;

	/** The palette's second colour: linear RGB, each channel 0 to 1; alpha is ignored. */
	UPROPERTY()
	TOptional<FLinearColor> SecondaryColor;

	/** The grand master, 0 to 1: it scales every fixture's and laser's output; 0 is a blackout of the rig. */
	UPROPERTY()
	TOptional<double> Master;

	/** Whether the pyro may fire where the score fires it; false keeps it cold. */
	UPROPERTY()
	TOptional<bool> bIsPyroEnabled;

	/** Whether the CO2 jets may blow where the score blows them; false keeps them shut. */
	UPROPERTY()
	TOptional<bool> bIsCo2Enabled;
};
