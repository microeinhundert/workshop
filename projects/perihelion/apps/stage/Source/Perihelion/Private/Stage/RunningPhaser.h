#pragma once

#include "CoreMinimal.h"

namespace Perihelion
{
	/**
	 * A phaser as one head or projector runs it: the steps, which all of the entry's share, and what the selection made
	 * of them for this one.
	 */
	template <typename PhaserType> struct TRunningPhaser
	{
		/**
		 * The phaser, which nothing writes: copies of what is held read it on other threads.
		 */
		TSharedPtr<const PhaserType> Phaser;

		/**
		 * How far it runs behind the show's clock, passes.
		 */
		double Delay = 0.0;

		/**
		 * What its numbers are multiplied by: -1 where a mirrored wing turns them the other way.
		 */
		double Turn = 1.0;
	};
}
