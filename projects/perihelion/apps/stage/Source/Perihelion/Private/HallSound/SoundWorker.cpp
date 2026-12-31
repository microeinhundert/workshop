#include "HallSound/SoundWorker.h"

#include "Tasks/Task.h"

namespace Perihelion::SoundWorkers
{
	FSoundWorker OnTasks()
	{
		return [](TUniqueFunction<void()>&& Work) {
			UE::Tasks::Launch(UE_SOURCE_LOCATION, MoveTemp(Work));
		};
	}
}
