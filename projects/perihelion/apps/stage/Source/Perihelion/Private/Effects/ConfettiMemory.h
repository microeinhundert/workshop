#pragma once

#include "CoreMinimal.h"

#include "ShowFrame.h"

namespace Perihelion
{
	/**
	 * What the desk remembers of the confetti cannons' shots, so what they threw stays on the
	 * ground while the show plays on, starts over and fires them again. A jump to another moment
	 * clears it: the hall is then as that moment of a first show has it, however it was reached.
	 */
	class FConfettiMemory
	{
	public:
		/**
		 * Takes the cannons as the show has them at a moment: their last shot so far in this run of the show, at a time
		 * of the show, seconds, and a reading of the devices' clock (`FShowFrame::DeviceSeconds`).
		 */
		void Follow(const FConfettiState& Cannons, double ShowSeconds, FDeviceSeconds DeviceSeconds);

		/**
		 * Whether the show stands so far from where the cannons were last taken that it jumped,
		 * for a show that begins again after a length, seconds.
		 */
		bool IsJump(double ShowSeconds, double LengthSeconds) const;

		/**
		 * Forgets every shot.
		 */
		void Clear();

		/**
		 * The cannons with their last two shots, aged to a reading of the devices' clock.
		 */
		FConfettiState Shown(FConfettiState Cannons, FDeviceSeconds DeviceSeconds) const;

	private:
		/**
		 * When the last shot fired, on the devices' clock; none before the first.
		 */
		TOptional<FDeviceSeconds> FiredAt;

		/**
		 * When the one before it fired.
		 */
		TOptional<FDeviceSeconds> EarlierAt;

		/**
		 * The moment of the show the last one fired at, seconds.
		 */
		double FiredAtMoment = 0.0;

		/**
		 * How long its valves stood open.
		 */
		double OpenSeconds = 0.0;

		/**
		 * Whether the show has started over since, so the next shot at the same moment is another.
		 */
		bool bHasStartedOver = false;

		/**
		 * The moment the cannons were last taken at.
		 */
		double TakenAt = 0.0;
	};
}
