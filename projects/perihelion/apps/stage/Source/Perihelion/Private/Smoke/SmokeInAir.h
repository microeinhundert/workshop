#pragma once

#include "CoreMinimal.h"

#include "ShowFrame.h"
#include "SmokePlume.h"

namespace Perihelion
{
	/**
	 * The smoke machines' smoke in the hall's air, worked out again only once a machine has thrown something else.
	 */
	class FSmokeInAir
	{
	public:
		/**
		 * The smoke in the air of a frame; none while the console leaves it out (`Perihelion.Smoke.Show`).
		 */
		TConstArrayView<SmokePlume::FPuff> Of(const FShowFrame& Frame);

	private:
		/**
		 * The machines of the frame `Puffs` were worked out for.
		 */
		TStaticArray<FSmokeMachineState, SmokeMachineCount> Shown;

		/**
		 * The smoke of that frame.
		 */
		TArray<SmokePlume::FPuff> Puffs;
	};
}
