#pragma once

#include "CoreMinimal.h"

#include "Score/PlaybackSource.h"

namespace Perihelion
{
	/**
	 * A score the desk can play: a show as long as its music (`IPlaybackSource::Music`), which begins
	 * again after that where nothing else ends the show (`FPlayback`).
	 */
	class IScoreSource : public IPlaybackSource
	{
	public:
		/**
		 * How long it plays before it begins again, seconds: a whole number of the desk's steps (`ShowSteps`).
		 */
		double LengthSeconds() const;

		/**
		 * A time taken into its length, seconds: past its end it begins again, and before its start it ends. A time on
		 * one of the desk's steps comes out on one, so that a cue there starts in every round.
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
