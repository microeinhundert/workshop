#include "OpeningSound.h"

#include "Score.h"
#include "Score/Opening.h"
#include "Score/OpeningGlitch.h"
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
		constexpr double BeatSeconds = 60.0 / Opening::Tempo;

		/**
		 * The moment the longest announcement has ended at, seconds.
		 */
		constexpr double SpokenSeconds = Opening::WelcomeBeat * BeatSeconds + LongestWelcomeSeconds;

		/**
		 * How long after the last word the brass begins, seconds: a breath.
		 */
		constexpr double BreathSeconds = 0.155;

		/**
		 * The first moment it may begin at, seconds: a beat after the name has struck.
		 */
		constexpr double FirstAnswerSeconds = (Opening::NameBeat + 1.0) * BeatSeconds;

		/**
		 * The last moment it may begin at, seconds: it has died away by the dark.
		 */
		constexpr double LastAnswerSeconds = Opening::BlackBeat * BeatSeconds - AnswerSeconds;

		// Even the longest welcome that is spoken at all has ended by then.
		static_assert(SpokenSeconds + WelcomeToleranceSeconds <= LastAnswerSeconds);

		/**
		 * How loud a stroke of full strength is in the mix, a multiple of the beat's own level.
		 */
		constexpr double HeartGain = 0.3677;

		/**
		 * The share of that it has while the sun has just come, whose brass swells over it.
		 */
		constexpr double UnderTheSun = 0.45;

		/**
		 * The beats after the sun is whole for which it has no more.
		 */
		constexpr double SunSwellsBeats = 2.0;

		/**
		 * The share it has once it is back under the name, where the pulse of the bed beats with it.
		 */
		constexpr double UnderTheName = 0.78;

		/**
		 * The share a stroke has of its level at a beat.
		 */
		double ShareAt(const double Beat)
		{
			if (Beat > Opening::NameBeat)
			{
				return UnderTheName;
			}

			return Beat > Opening::CrossingBeat && Beat < Opening::CrossingBeat + SunSwellsBeats ? UnderTheSun : 1.0;
		}

		/**
		 * The glitch's steps on the clock.
		 */
		TArray<FGlitchStep> Glitch()
		{
			const TConstArrayView<Opening::FGlitchStep> Steps = Opening::GlitchSteps();
			TArray<FGlitchStep> Heard;

			// The last is no step to hear: the shot goes on from it.
			for (int32 Step = 0; Step < Steps.Num() - 1; ++Step)
			{
				Heard.Add({.From = Steps[Step].Beat * BeatSeconds, .Seconds = (Steps[Step + 1].Beat - Steps[Step].Beat) * BeatSeconds, .bIsTorn = Steps[Step].Torn > 0.0, .bIsSunWhole = Steps[Step].Sun >= 1.0});
			}

			return Heard;
		}

		// The voice ends before the bed's last rise is cut, and that rise has four bars to build over.
		static_assert(SpokenSeconds <= (Opening::BlackBeat - 2.0 * Score::BeatsPerBar) * BeatSeconds);
	}

	TArray<FHeartBeat> HeartBeats()
	{
		TArray<FHeartBeat> Beats;

		for (const Opening::FStroke& Stroke : Opening::Strokes())
		{
			Beats.Add({.Seconds = Stroke.Beat * BeatSeconds, .Gain = HeartGain * ShareAt(Stroke.Beat) * Stroke.Strength, .bIsTorn = Opening::GlitchAt(Stroke.Beat).IsSet()});
		}

		return Beats;
	}

	double AnswerAt(const TOptional<double> SpokenUntil)
	{
		return FMath::Clamp(SpokenUntil.Get(SpokenSeconds) + BreathSeconds, FirstAnswerSeconds, LastAnswerSeconds);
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
			.Glitch = Glitch(),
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
