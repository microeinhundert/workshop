#pragma once

#include "CoreMinimal.h"

#include "Score/PlaybackSource.h"

namespace Perihelion
{
	/**
	 * A score the desk can play: a show with a length, after which it begins again, and acts to jump between.
	 */
	class IScoreSource : public IPlaybackSource
	{
	public:
		/**
		 * How long it plays before it begins again, seconds: a whole number of the desk's steps (`ShowSteps`).
		 */
		virtual double LengthSeconds() const = 0;

		/**
		 * When each of its acts starts, seconds, the first at 0 and each after the one before it.
		 */
		virtual TConstArrayView<double> ActStarts() const = 0;

		/**
		 * A time taken into its length, seconds: past its end it begins again, and before its start it ends.
		 */
		double Wrapped(double Seconds) const;
	};

	namespace Score
	{
		/**
		 * The built-in score (`Score.h`) as a source.
		 */
		TSharedRef<const IScoreSource> BuiltIn();
	}
}
