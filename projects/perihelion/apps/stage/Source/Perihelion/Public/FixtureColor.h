#pragma once

#include "CoreMinimal.h"

#include "FixturePersonality.h"

/**
 * A moving head's colour as its filters make it: the source's white through the cyan, magenta and yellow flags, the
 * colour correction and the colour wheel. Each filter passes a share of red, green and blue, so a saturated colour
 * costs output as on the real unit; the flags for a wanted colour come from the same model, so what the desk asks for
 * is what the beam shows.
 *
 * Three bands stand for the spectrum: a flag removes its band and leaks the personality's `FlagLeak` of it, the
 * correction passes its share of each band, a wheel's filter its transmission. A spectral model (the source's spectrum
 * through each filter's curve, integrated against the eye) is the step beyond.
 */
namespace Perihelion::FixtureColor
{
	/**
	 * The settings of the filters that colour a beam, as `FFixtureState` holds them.
	 */
	struct FFilters
	{
		/**
		 * The cyan flag, which takes red out of the beam, 0 (out) to 1 (fully in).
		 */
		double Cyan = 0.0;

		/**
		 * The magenta flag, which takes green out of the beam, 0 (out) to 1 (fully in).
		 */
		double Magenta = 0.0;

		/**
		 * The yellow flag, which takes blue out of the beam, 0 (out) to 1 (fully in).
		 */
		double Yellow = 0.0;

		/**
		 * The colour correction, 0 (the source's white) to 1 (its warmest).
		 */
		double Cto = 0.0;

		/**
		 * The colour wheel's position in slots, 0 open, a fraction a split of two neighbours.
		 */
		double ColorWheel = 0.0;
	};

	/**
	 * The share of the source's light a head's filters let through in each of red, green and blue, linear: white for
	 * the open beam. A split wheel passes the mean of its two filters.
	 */
	PERIHELION_API FLinearColor TransmissionOf(const FFilters& Filters, const FFixturePersonality& Personality);

	/**
	 * The share of red, green and blue a colour wheel's slot passes: white for the open slot 0, the personality's
	 * filters from slot 1 on.
	 */
	PERIHELION_API FLinearColor SlotFilter(const FFixturePersonality& Personality, int32 Slot);

	/**
	 * The slot a position of the colour wheel leads with and how far the next slot has come in, 0 to 1: the wheel turns
	 * round, its last slot beside the open one.
	 */
	PERIHELION_API TPair<int32, double> WheelSlots(const FFixturePersonality& Personality, double Position);

	/**
	 * The share of the source's light that leaves the head through its filters, 0 to 1: the luminance of the
	 * transmission (Rec. 709 weights).
	 */
	PERIHELION_API double OutputOf(const FFilters& Filters, const FFixturePersonality& Personality);

	/**
	 * The flags for a wanted linear colour, with the correction out and the wheel open: the colour's hue and
	 * saturation, its brightest band at full. Its brightness is the dimmer's, so black leaves the flags out. A colour
	 * the flags cannot reach (a band below the leak) comes as near as they go.
	 */
	PERIHELION_API FFilters FiltersFor(const FLinearColor& Color, const FFixturePersonality& Personality);
}
