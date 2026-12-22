#pragma once

#include "CoreMinimal.h"

#include "RigLayout.h"
#include "ShowFrame.h"

/**
 * What the score puts into the heads' beams. The held, quiet looks (the breakdown and the finale) stand in breakups that turn slowly, so the air holds separate rays; the drop's cross takes a
 * prism, so the cue that was hard and open in the opening fills the room; washes are frosted. Every fan, cut and hit is open, narrow and hard. A gobo or a prism that snaps in while the head is lit
 * is seen, so each change falls where its whole group is dark for longer than the wheel takes; a frost slides in the light.
 */
namespace Perihelion::Score
{
	/**
	 * A head's wheels, prism and frost.
	 */
	struct FWheels
	{
		/**
		 * The slot of the rotating gobo wheel, 0 open, and the gobo's angle, degrees.
		 */
		int32 Gobo = 0;
		double GoboAngle = 0.0;

		/**
		 * The prism and its angle, degrees.
		 */
		EPrism Prism = EPrism::None;
		double PrismAngle = 0.0;

		/**
		 * The heavy frost, 0 (out) to 1.
		 */
		double Frost = 0.0;

		/**
		 * How much further the dimmer opens to make up for what the image takes: a breakup stops half the light or more, and a prism spreads it over two and a half times the air.
		 */
		double Gain = 1.0;

		/**
		 * The zoom the beam opens to at least, degrees: a gobo's rays run together in a narrower one.
		 */
		double LeastZoom = 0.0;
	};

	/**
	 * What stands in a head's beam at a beat of the score.
	 */
	FWheels WheelsAt(double Beat, const FRigFixture& Fixture);
}
