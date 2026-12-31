#pragma once

#include "CoreMinimal.h"

namespace Perihelion
{
	/**
	 * What does a piece of work on a sound away from the game thread, some time after it is
	 * handed over: the best resampler takes long enough for a picture to stand still.
	 */
	using FSoundWorker = TFunction<void(TUniqueFunction<void()>&&)>;

	/**
	 * The workers there are; a check makes one of its own.
	 */
	namespace SoundWorkers
	{
		/**
		 * The worker that hands work to the engine's tasks.
		 */
		FSoundWorker OnTasks();
	}
}
