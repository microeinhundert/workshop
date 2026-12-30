#pragma once

#include <atomic>

#include "HAL/PlatformMisc.h"
#include "HAL/PlatformProcess.h"
#include "Tasks/Task.h"
#include "Templates/UnrealTemplate.h"

#if WITH_DEV_AUTOMATION_TESTS

namespace Perihelion
{
	/**
	 * Every worker thread that takes background work, kept busy from its making until it lets them go, so a check can
	 * have what such a worker does come as late as it needs. Nothing may wait for background work meanwhile.
	 */
	class FHeldWorkers : public FNoncopyable
	{
	public:
		/**
		 * Holds the workers: more tasks than there are of them, each ahead of all other background work.
		 */
		FHeldWorkers()
		{
			const int32 Count = 4 * FPlatformMisc::NumberOfCoresIncludingHyperthreads();

			for (int32 Task = 0; Task < Count; ++Task)
			{
				// It sleeps and does not wait, since the scheduler starts another worker in place of one that waits.
				Tasks.Add(UE::Tasks::Launch(TEXT("HeldWorkers"), [this]() {
					++Held;

					while (!bIsLetGo)
					{
						FPlatformProcess::Sleep(0.001f);
					}
				}, UE::Tasks::ETaskPriority::BackgroundHigh));
			}

			// One is begun once a worker has come to it, and by then all are ahead of what comes after.
			while (Held == 0)
			{
				FPlatformProcess::Sleep(0.001f);
			}
		}

		/**
		 * Lets the workers go.
		 */
		~FHeldWorkers()
		{
			LetGo();
		}

		/**
		 * Lets the workers go on with what has come in.
		 */
		void LetGo()
		{
			bIsLetGo = true;
			UE::Tasks::Wait(Tasks);
		}

	private:
		/**
		 * Whether they may go.
		 */
		std::atomic<bool> bIsLetGo = false;

		/**
		 * How many have been held.
		 */
		std::atomic<int32> Held = 0;

		/**
		 * What holds them.
		 */
		TArray<UE::Tasks::FTask> Tasks;
	};
}

#endif
