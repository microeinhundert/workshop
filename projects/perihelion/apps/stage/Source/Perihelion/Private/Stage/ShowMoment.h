#pragma once

#include "CoreMinimal.h"

#include "Score/Opening.h"
#include "Score/PlaybackSource.h"

namespace Perihelion
{
	/**
	 * A moment of what the desk plays: of the show, of the opening before it, or of the dark after a show that
	 * ended, or before its next part. The opening has a clock of its own and the show stands at its start until
	 * it is over, so no moment of the show is negative and the show's loop never leads into the opening.
	 */
	struct FShowMoment
	{
		/**
		 * The show's moment, seconds, from 0 up to its length, where
		 * it stands once it is over; 0 all through the opening.
		 */
		double Seconds = 0.0;

		/**
		 * How long ago the opening began, seconds, while it plays and for as long as it rings on in the show it led
		 * into (`Opening::RingSeconds`); none in a show that did not come out of it.
		 */
		TOptional<double> OpeningSeconds;

		/**
		 * What the part that ended left behind; null as long as it plays. The moment
		 * keeps it, so another score that is taken up meanwhile changes nothing of it.
		 */
		TSharedPtr<const IPlaybackSource> Ended;

		/**
		 * How long ago it ended, seconds. In a pause it is counted from the end of the
		 * sound, which may be up to half a step of the desk later than the light's.
		 */
		double OverSeconds = 0.0;

		/**
		 * Whether another part follows the one that ended, so that the dark is a pause between the two.
		 */
		bool bGoesOn = false;

		/**
		 * How much of that time the stage waited for the next part past the
		 * pause between the two, seconds, which the show does not count.
		 */
		double WaitedSeconds = 0.0;

		/**
		 * Whether the opening plays.
		 */
		bool IsOpening() const
		{
			return OpeningSeconds.IsSet() && *OpeningSeconds < Opening::LengthSeconds;
		}

		/**
		 * Whether the stage is dark after a part that ended, in a pause or for good.
		 */
		bool IsDark() const
		{
			return Ended.IsValid();
		}

		/**
		 * Whether the show is over.
		 */
		bool IsOver() const
		{
			return IsDark() && !bGoesOn;
		}

		/**
		 * Whether it is a pause between two parts of the show.
		 */
		bool IsPause() const
		{
			return IsDark() && bGoesOn;
		}

		/**
		 * How long ago the show began, seconds, which goes on once it is over.
		 */
		double SinceStart() const
		{
			return Seconds + OverSeconds;
		}

		/**
		 * The moment on the clock it is counted by, seconds: the opening's where that is set, and the show's otherwise.
		 */
		double Position() const
		{
			return OpeningSeconds.Get(SinceStart());
		}
	};
}
