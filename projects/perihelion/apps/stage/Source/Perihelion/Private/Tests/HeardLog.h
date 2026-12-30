#pragma once

#include "HAL/PlatformTLS.h"
#include "Misc/OutputDevice.h"
#include "Misc/OutputDeviceRedirector.h"
#include "Misc/ScopeLock.h"
#include "Templates/UnrealTemplate.h"

#if WITH_DEV_AUTOMATION_TESTS

namespace Perihelion
{
	/**
	 * What is logged while it lives, on whichever thread, so a check can tell what a worker did and that it was one.
	 */
	class FHeardLog final : public FOutputDevice, public FNoncopyable
	{
	public:
		/**
		 * Begins to listen.
		 */
		FHeardLog()
		{
			GLog->AddOutputDevice(this);
		}

		/**
		 * Listens no more.
		 */
		~FHeardLog() override
		{
			GLog->RemoveOutputDevice(this);
		}

		/**
		 * The threads that logged a line with some words in it, by their ids, a line each.
		 */
		TArray<uint32> ThreadsOf(const FStringView Words) const
		{
			const FScopeLock Lock(&Guard);
			TArray<uint32> Threads;

			for (const TPair<uint32, FString>& Line : Lines)
			{
				if (Line.Value.Contains(Words))
				{
					Threads.Add(Line.Key);
				}
			}

			return Threads;
		}

		/**
		 * Takes down a line.
		 */
		void Serialize(const TCHAR* const Text, const ELogVerbosity::Type /*Verbosity*/, const FName& /*Category*/) override
		{
			const FScopeLock Lock(&Guard);
			Lines.Emplace(FPlatformTLS::GetCurrentThreadId(), Text);
		}

		/**
		 * Whether several threads may log to it at once, so each hands its lines over itself.
		 */
		bool CanBeUsedOnMultipleThreads() const override
		{
			return true;
		}

	private:
		/**
		 * What a thread holds while it reads or writes the lines.
		 */
		mutable FCriticalSection Guard;

		/**
		 * The lines, each with the thread that logged it.
		 */
		TArray<TPair<uint32, FString>> Lines;
	};
}

#endif
