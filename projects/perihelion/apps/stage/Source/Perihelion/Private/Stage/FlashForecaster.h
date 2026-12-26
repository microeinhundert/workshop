#pragma once

#include <atomic>

#include "Tasks/Task.h"

#include "PerihelionFlashForecast.h"

namespace Perihelion
{
	/**
	 * Keeps the forecast of the flashes to come: what the newest look ahead found, or that it is still looking. A look
	 * runs on a worker thread; the next one overtakes it, and what an overtaken one finds is never told. The game
	 * thread alone asks and reads.
	 */
	class FFlashForecaster : public FNoncopyable
	{
	public:
		/**
		 * A look ahead: whether the limit on flicker will leave a flash out. It has all it reads for itself, and ends
		 * early once it has been overtaken.
		 */
		using FLook = TUniqueFunction<bool(const std::atomic<bool>& bIsOvertaken)>;

		/**
		 * Gives up the look that runs and waits for its end.
		 */
		~FFlashForecaster();

		/**
		 * Takes the answer of a look that was short enough to wait for, over any that runs.
		 */
		void Tell(bool bIsHeldBack);

		/**
		 * Has a look run, over any that runs: it begins once that one has ended.
		 */
		void Run(FLook Look);

		/**
		 * The forecast.
		 */
		EPerihelionFlashForecast Forecast() const;

		/**
		 * Waits until the newest look has ended.
		 */
		void Wait() const;

	private:
		/**
		 * One look and what it found.
		 */
		struct FRun
		{
			/**
			 * Whether a newer one has taken its place.
			 */
			std::atomic<bool> bIsOvertaken = false;

			/**
			 * What it found so far.
			 */
			std::atomic<EPerihelionFlashForecast> Found = EPerihelionFlashForecast::Looking;
		};

		/**
		 * What an answer says of the flashes to come.
		 */
		static EPerihelionFlashForecast ForecastOf(bool bIsHeldBack);

		/**
		 * Puts a new run in the place of the newest.
		 */
		void Overtake();

		/**
		 * The newest; none before the first.
		 */
		TSharedPtr<FRun> Newest;

		/**
		 * The task of the look that was started last.
		 */
		UE::Tasks::FTask Task;
	};
}
