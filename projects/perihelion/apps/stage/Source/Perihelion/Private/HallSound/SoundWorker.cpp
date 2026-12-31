#include "HallSound/SoundWorker.h"

#include "Tasks/Task.h"

namespace Perihelion::SoundWorkers
{
	FSoundWorker OnTasks()
	{
		return [](TUniqueFunction<void()>&& Work) {
			// A long sound takes seconds, for which it would hold one of the few workers a frame waits for.
			UE::Tasks::Launch(UE_SOURCE_LOCATION, MoveTemp(Work), UE::Tasks::ETaskPriority::BackgroundNormal);
		};
	}
}
