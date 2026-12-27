#pragma once

#include "Containers/Map.h"
#include "Containers/StringView.h"
#include "Containers/UnrealString.h"

namespace Perihelion
{
	/**
	 * Which warnings and errors of the log a report takes: none of the categories the engine fills on every start of
	 * this Mac, and of each other one a few lines at once and then one a minute, so that a line of every frame leaves a
	 * trace and never floods.
	 */
	class FLogSieve
	{
	public:
		/**
		 * The most lines of one category taken at once.
		 */
		static constexpr double MostAtOnce = 10.0;

		/**
		 * After how many seconds a category that has used them up is taken one more line of.
		 */
		static constexpr double SecondsPerLine = 60.0;

		/**
		 * Whether a line of a category, logged at a moment in seconds, is taken. The moments may not run back.
		 */
		bool Takes(const FString& Category, double Seconds);

		/**
		 * Whether the engine fills a category on every start, with nothing a fault of the stage's would show in.
		 */
		static bool IsNoise(FStringView Category);

	private:
		/**
		 * What a category has left.
		 */
		struct FLeft
		{
			/**
			 * How many lines may still be taken, a part of one for the time gone by.
			 */
			double Lines = MostAtOnce;

			/**
			 * The moment that was so.
			 */
			double Seconds = 0.0;
		};

		/**
		 * What each category has left, once a line of it has come.
		 */
		TMap<FString, FLeft> Categories;
	};
}
