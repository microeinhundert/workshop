#include "OpeningSound.h"

#include "Score.h"
#include "Score/Opening.h"
#include "Score/OpeningHeart.h"
#include "Score/OpeningPanels.h"
#include "VenueLayout.h"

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
		const Opening::FStroke* const Back = Opening::Strokes().FindByPredicate([](const Opening::FStroke& Stroke) {
			return Stroke.Beat > Opening::NameBeat;
		});

		return {
			.Beat = BeatSeconds,
			.Skin = Opening::SkinBeat * BeatSeconds,
			.SkinApart = Opening::PanelDelays::SkinCutBeats * BeatSeconds,
			.Crossing = Opening::CrossingBeat * BeatSeconds,
			.Covered = Opening::CoveredBeat * BeatSeconds,
			.Name = Opening::NameBeat * BeatSeconds,
			.BladesApart = Opening::PanelDelays::BladeBeats * BeatSeconds,
			.HeartBack = Back->Beat * BeatSeconds,
			.Spoken = SpokenSeconds,
			.Black = Opening::BlackBeat * BeatSeconds,
			.Hit = Opening::LengthSeconds,
			.Ring = Opening::RingSeconds,
			.Ranks = VenueLayout::Wings().Num() / 2,
		};
	}
}
