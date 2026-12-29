#include "OpeningSound.h"

#include "Score.h"
#include "Score/Opening.h"

namespace Perihelion::OpeningSound
{
	namespace
	{
		/**
		 * How long a beat lasts, seconds.
		 */
		constexpr double BeatSeconds = 60.0 / Score::Tempo;

		/**
		 * The moment the longest announcement has ended at, seconds.
		 */
		constexpr double SpokenSeconds = Opening::WelcomeBeat * BeatSeconds + LongestWelcomeSeconds;

		// The voice ends before the bed's last rise is cut, and that rise has four bars to build over.
		static_assert(SpokenSeconds <= (Opening::BlackBeat - 2.0 * Score::BeatsPerBar) * BeatSeconds);
	}

	FMarks Marks()
	{
		return {
			.Beat = BeatSeconds,
			.Fall = Opening::FallBeat * BeatSeconds,
			.Disc = Opening::DiscBeat * BeatSeconds,
			.Greeting = Opening::GreetingBeat * BeatSeconds,
			.Spoken = SpokenSeconds,
			.Black = Opening::BlackBeat * BeatSeconds,
			.Hit = Opening::LengthSeconds,
			.Ring = Opening::RingSeconds,
		};
	}
}
