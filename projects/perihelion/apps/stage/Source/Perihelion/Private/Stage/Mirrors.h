#pragma once

#include "PerihelionFixtureParameters.h"
#include "PerihelionLaserParameters.h"
#include "PerihelionShowParameters.h"
#include "PerihelionTrussParameters.h"
#include "ShowFrame.h"

/**
 * Between the Remote Control commands and the show model they mirror field for field: holding a command's fields in the programmer, and laying what the programmer holds over playback's state.
 * Each function names every field of the model's type it writes, so a field added to or removed from the model stops the build here until its mirror follows.
 */
namespace Perihelion::Mirrors
{
	/** Holds the fields a command sets, each clamped into its range, over what was held; a field the command leaves out keeps what was held. */
	void Hold(FPerihelionShowParameters& Held, const FPerihelionShowParameters& Command);

	/** Holds the channels a command sets on a head. */
	void Hold(FPerihelionFixtureParameters& Held, const FPerihelionFixtureParameters& Command);

	/** Holds the fields a command sets on a rail or flown batten. */
	void Hold(FPerihelionTrussParameters& Held, const FPerihelionTrussParameters& Command);

	/** Holds the fields a command sets on a laser projector. */
	void Hold(FPerihelionLaserParameters& Held, const FPerihelionLaserParameters& Command);

	/** Whether any field of the show's state is held. */
	bool IsHeld(const FPerihelionShowParameters& Held);

	/** Whether any channel of a head is held. */
	bool IsHeld(const FPerihelionFixtureParameters& Held);

	/** Whether any field of a truss is held. */
	bool IsHeld(const FPerihelionTrussParameters& Held);

	/** Whether any field of a laser projector is held. */
	bool IsHeld(const FPerihelionLaserParameters& Held);

	/** Writes the held fields over the show's state; an effect fired at a held start runs on the state's show time. */
	void LayOver(const FPerihelionShowParameters& Held, FShowState& State);

	/** Writes the held channels over a head's. */
	void LayOver(const FPerihelionFixtureParameters& Held, FFixtureState& Fixture);

	/** Writes the held fields over a truss's. */
	void LayOver(const FPerihelionTrussParameters& Held, FTrussState& Truss);

	/** Writes the held fields over a laser projector's look. */
	void LayOver(const FPerihelionLaserParameters& Held, FLaserState& Laser);
}
