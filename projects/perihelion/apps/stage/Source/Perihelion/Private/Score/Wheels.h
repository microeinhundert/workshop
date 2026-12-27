#pragma once

#include "CoreMinimal.h"

#include "RigLayout.h"
#include "ShowFrame.h"

/**
 * What the score puts into the heads' beams.
 *
 * The held, quiet looks (the breakdown and the finale) stand in breakups that turn slowly, so the air holds
 * separate rays. The drop's cross takes a prism, so the cue that is hard and open in the opening fills the room
 * there. Washes are frosted. Every fan, cut and hit is open, narrow and hard.
 *
 * A gobo or a prism that snaps in while its head is lit is seen, so each changes where its whole group is dark
 * for longer than the wheel takes. A frost slides in the light.
 */
namespace Perihelion::Score
{
	/**
	 * What stands in one head's beam, and what the head does to make up for it.
	 */
	struct FWheels
	{
		/**
		 * The slot of the rotating gobo wheel, 0 open.
		 */
		int32 Gobo = 0;

		/**
		 * The gobo's angle, degrees.
		 */
		double GoboAngle = 0.0;

		/**
		 * The prism in the beam behind the gobo, if any.
		 */
		EPrism Prism = EPrism::None;

		/**
		 * The prism's angle, degrees.
		 */
		double PrismAngle = 0.0;

		/**
		 * The heavy frost, 0 (out) to 1.
		 */
		double Frost = 0.0;

		/**
		 * How many times as far the dimmer opens: a breakup stops half the light or more, and a prism spreads it
		 * over two and a half times the air.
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

	/**
	 * What stands in the beam of a head whose gobo wheel waits at a slot, or follows the score where it waits at none
	 * (`FHeldHead::WaitingGobo`). While the score asks for that slot too, all of it is the score's. Otherwise the head
	 * shows the slot as the score would, so no half of another look stays in the beam: a breakup turns on, with the
	 * dimmer's gain and the least zoom that belong to it, and an open wheel has neither; the score's prism, whose own
	 * gain and open wheel it is not shown with, stays out; and the frost, which slides in the light, goes on.
	 */
	FWheels WheelsAt(double Beat, const FRigFixture& Fixture, TOptional<int32> WaitingGobo);
}
