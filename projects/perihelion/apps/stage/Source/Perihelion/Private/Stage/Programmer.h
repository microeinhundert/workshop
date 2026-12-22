#pragma once

#include "Containers/StaticArray.h"

#include "PerihelionChannel.h"
#include "PerihelionFixtures.h"
#include "PerihelionLasers.h"
#include "PerihelionShowParameters.h"
#include "PerihelionTrusses.h"
#include "ShowFrame.h"

namespace Perihelion
{
	/**
	 * A lighting desk's programmer: the values the Director programmed, as Remote Control's guard let them through
	 * (`CommandRanges`), which override playback field by field until their channel is released. It lays itself over
	 * playback's show state and frame; a field it does not hold is playback's.
	 */
	class FProgrammer
	{
	public:
		/**
		 * Holds the fields of the show's state a command sets.
		 */
		void Program(const FPerihelionShowParameters& Command);

		/**
		 * Holds the channels a command sets on the heads it names.
		 */
		void Program(const FPerihelionFixtures& Command);

		/**
		 * Holds the fields a command sets on the rails and flown battens it names.
		 */
		void Program(const FPerihelionTrusses& Command);

		/**
		 * Holds the fields a command sets on the laser projectors it names.
		 */
		void Program(const FPerihelionLasers& Command);

		/**
		 * Clears every value held on a channel.
		 */
		void Release(EPerihelionChannel Channel);

		/**
		 * Whether any value is held on a channel.
		 */
		bool Holds(EPerihelionChannel Channel) const;

		/**
		 * Playback's show state with the held fields over it.
		 */
		FShowState StateOver(const FShowState& Playback) const;

		/**
		 * The rig's frame for a show state that `StateOver` gave, with the held trusses, heads and lasers over
		 * playback's: a head on a held truss hangs and aims from the truss as held, and a held projector's beams follow
		 * its held look.
		 */
		FShowFrame FrameOver(const FShowState& State) const;

	private:
		/**
		 * The show's state held.
		 */
		FPerihelionShowParameters Show;

		/**
		 * Each head's channels held, in `RigLayout::Fixtures()` order.
		 */
		TStaticArray<FPerihelionFixtureParameters, FixtureCount> Fixtures;

		/**
		 * Each rail's fields held.
		 */
		TStaticArray<FPerihelionTrussParameters, RailCount> Rails;

		/**
		 * Each flown batten's fields held.
		 */
		TStaticArray<FPerihelionTrussParameters, FlownBattenCount> Flown;

		/**
		 * Each laser projector's look held.
		 */
		TStaticArray<FPerihelionLaserParameters, LaserProjectorCount> Lasers;
	};
}
