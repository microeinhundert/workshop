#pragma once

#include "PerihelionFixtureParameters.h"
#include "PerihelionLaserParameters.h"
#include "PerihelionPixelLineParameters.h"
#include "PerihelionShowParameters.h"
#include "PerihelionStrobeParameters.h"
#include "PerihelionTrussParameters.h"
#include "ShowFrame.h"
#include "Stage/ColorPresets.h"

/**
 * Between the Remote Control commands and the show model they mirror field for field: holding a command's fields in the
 * programmer, and laying what the programmer holds over playback's state. Each function writes every mirror to the
 * model's field of the same name, and counts the model's fields, so a field added to or removed from the model stops
 * the build here until its mirror follows.
 */
namespace Perihelion::Mirrors
{
	/**
	 * Holds the fields a command sets over what was held, as Remote Control's guard let them through (`CommandRanges`);
	 * a field the command leaves out keeps what was held.
	 */
	void Hold(FPerihelionShowParameters& Held, const FPerihelionShowParameters& Command);

	/**
	 * Holds the channels a command sets on a head.
	 */
	void Hold(FPerihelionFixtureParameters& Held, const FPerihelionFixtureParameters& Command);

	/**
	 * Holds the fields a command sets on a rail or flown batten.
	 */
	void Hold(FPerihelionTrussParameters& Held, const FPerihelionTrussParameters& Command);

	/**
	 * Holds the fields a command sets on a laser projector.
	 */
	void Hold(FPerihelionLaserParameters& Held, const FPerihelionLaserParameters& Command);

	/**
	 * Holds the fields a command sets on a strobe.
	 */
	void Hold(FPerihelionStrobeParameters& Held, const FPerihelionStrobeParameters& Command);

	/**
	 * Holds the fields a command sets on a tube of a pixel line.
	 */
	void Hold(FPerihelionPixelLineParameters& Held, const FPerihelionPixelLineParameters& Command);

	/**
	 * Gives the show's held colours that follow a preset the desk removed the colour it had last, as their own.
	 */
	void Harden(FPerihelionShowParameters& Held, const FPerihelionColorPreset& Removed);

	/**
	 * Gives a head's held colour that, where it follows the removed preset.
	 */
	void Harden(FPerihelionFixtureParameters& Held, const FPerihelionColorPreset& Removed);

	/**
	 * Gives a laser projector's held colour that, where it follows the removed preset.
	 */
	void Harden(FPerihelionLaserParameters& Held, const FPerihelionColorPreset& Removed);

	/**
	 * Gives a strobe's held colour that, where it follows the removed preset.
	 */
	void Harden(FPerihelionStrobeParameters& Held, const FPerihelionColorPreset& Removed);

	/**
	 * Gives the held colours of a tube of a pixel line that, where they follow the removed preset.
	 */
	void Harden(FPerihelionPixelLineParameters& Held, const FPerihelionColorPreset& Removed);

	/**
	 * Whether any field of the show's state is held.
	 */
	bool IsHeld(const FPerihelionShowParameters& Held);

	/**
	 * Whether any channel of a head is held.
	 */
	bool IsHeld(const FPerihelionFixtureParameters& Held);

	/**
	 * Whether any field of a truss is held.
	 */
	bool IsHeld(const FPerihelionTrussParameters& Held);

	/**
	 * Whether any field of a laser projector is held.
	 */
	bool IsHeld(const FPerihelionLaserParameters& Held);

	/**
	 * Whether any field of a strobe is held.
	 */
	bool IsHeld(const FPerihelionStrobeParameters& Held);

	/**
	 * Whether any field of a tube of a pixel line is held.
	 */
	bool IsHeld(const FPerihelionPixelLineParameters& Held);

	/**
	 * Writes the held fields over the show's state; an effect fired at a held start runs on the state's show time. A
	 * held palette that names the key or the accent takes the state's own, and every other colour the held palette's.
	 */
	void LayOver(const FPerihelionShowParameters& Held, const FColorPresets& Presets, FShowState& State);

	/**
	 * Writes the held channels over a head's, a held colour as its flags beneath the held flags.
	 */
	void LayOver(const FPerihelionFixtureParameters& Held, const FColorPresets& Presets, const FShowPalette& Palette, FFixtureState& Fixture);

	/**
	 * Writes the held fields over a truss's.
	 */
	void LayOver(const FPerihelionTrussParameters& Held, FTrussState& Truss);

	/**
	 * Writes the held fields over a laser projector's look.
	 */
	void LayOver(const FPerihelionLaserParameters& Held, const FColorPresets& Presets, const FShowPalette& Palette, FLaserState& Laser);

	/**
	 * Writes the held fields over a strobe.
	 */
	void LayOver(const FPerihelionStrobeParameters& Held, const FColorPresets& Presets, const FShowPalette& Palette, FStrobeState& Strobe);

	/**
	 * Writes the held fields over a tube of a pixel line.
	 */
	void LayOver(const FPerihelionPixelLineParameters& Held, const FColorPresets& Presets, const FShowPalette& Palette, FPixelTubeState& Tube);
}
