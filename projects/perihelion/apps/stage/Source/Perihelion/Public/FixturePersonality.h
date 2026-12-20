#pragma once

#include "CoreMinimal.h"

/**
 * What a kind of moving head is, as its maker publishes it: the numbers the stage plans its rigging with and the show model turns its channels into light with. Lengths are metres.
 *
 * The rig's heads are all one class, the flagship LED profile with framing shutters, modelled on Robe's FORTE (TE 1,000 W HP White LED engine). The sources, read December 2026:
 * - the datasheet, robe.cz/api/robe/pdfs/en/product/4220 (dated 16 April 2026), for the mechanics' height, width and depth;
 * - the dimension drawing "Robin Forte – Dimensions", robe.cz/res/downloads/exterior_dimensions/Robin_Forte-dimensions.pdf (14 July 2020), for the head and the yoke.
 */
namespace Perihelion
{
	/** One kind of moving head. */
	struct FFixturePersonality
	{
		/** The whole fixture with its head pointing along the pan axis, from the base's floor to the head's front: 843 mm. */
		double Height = 0.0;

		/** The base across the yoke's plane, the fixture's widest part: 483.5 mm. */
		double BaseWidth = 0.0;

		/** The base across the other way: 335.5 mm. */
		double BaseDepth = 0.0;

		/** The tilt axis above the base's floor: 491 mm. */
		double TiltAxisHeight = 0.0;

		/** The head's front (its lens bezel) ahead of the tilt axis: 352 mm of its 624.5 mm length. */
		double FrontReach = 0.0;

		/** The head's depth across the tilt axis's normal, its widest section: 288.5 mm. */
		double HeadDepth = 0.0;

		/** The yoke's arms across their outer faces: 455 mm. */
		double YokeWidth = 0.0;

		/**
		 * The radius of the circle the yoke and head sweep about the pan axis through a whole pan at every tilt: the head's front at its widest section, swung out to the horizontal. An upper
		 * bound, since the drawing gives the head's depth and not its front's outline.
		 */
		double PanSweepRadius() const
		{
			return FMath::Max(FMath::Sqrt(FMath::Square(FrontReach) + FMath::Square(HeadDepth / 2.0)), YokeWidth / 2.0);
		}
	};

	namespace Personalities
	{
		/** The rig's moving head: Robe's FORTE, from the datasheet and the dimension drawing named above. */
		inline constexpr FFixturePersonality Profile{
			.Height = 0.843,
			.BaseWidth = 0.4835,
			.BaseDepth = 0.3355,
			.TiltAxisHeight = 0.491,
			.FrontReach = 0.352,
			.HeadDepth = 0.2885,
			.YokeWidth = 0.455,
		};
	}
}
