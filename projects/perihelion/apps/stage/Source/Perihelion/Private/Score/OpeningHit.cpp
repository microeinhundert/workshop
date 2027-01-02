#include "Score/OpeningHit.h"

#include "FixtureColor.h"
#include "PixelLines.h"
#include "RigLayout.h"
#include "RigLights.h"
#include "Score/Envelope.h"
#include "Score/FieldCue.h"
#include "Score/KeyLight.h"
#include "Score/Music.h"
#include "Score/Opening.h"
#include "Score/ScoreColors.h"
#include "Score/ScoreSource.h"
#include "VenueLayout.h"

namespace Perihelion::Opening
{
	using namespace Score;

	namespace
	{
		/**
		 * The share of its full light every head of the first look strikes to as the front
		 * reaches it: less than the look rests at, so that the fire on the screens leads.
		 */
		constexpr double StruckLevel = 0.05;

		/**
		 * The share of its light in the show's look a struck head stands back to while the fire burns.
		 */
		constexpr double StoodBack = 0.05;

		/**
		 * The share of the pixels' full light the lines strike to.
		 */
		constexpr double StruckLine = 0.4;

		/**
		 * The beats they ring out over.
		 */
		constexpr double LineRingBeats = 2.0;

		/**
		 * The beats after that in which a head's light turns to the show's own colour.
		 */
		constexpr double TurningBeats = 2.0;

		/**
		 * The strobes' part of the hit: the whole field once, row after row with the front
		 * that runs down the hall, with a tail that dies away in the fireballs' light.
		 */
		constexpr FFieldCue StrobesHit = {.TailSeconds = 0.3, .Beats = 1.0};

		/**
		 * Beats in seconds.
		 */
		constexpr double SecondsOf(const double Beats)
		{
			return Beats * 60.0 / Tempo;
		}

		/**
		 * The beats after the hit at which its front reaches a place in the stage plan, metres.
		 */
		double FrontAt(const FVector& Place)
		{
			return FVector::Distance(Place, VenueLayout::LedWall().Centre) / FrontSpeed;
		}

		/**
		 * Gives a head's channels a light's colour.
		 */
		void Tint(FFixtureState& Head, const FixtureColor::FFilters& Flags, const double Share)
		{
			Head.Cyan = FMath::Lerp(Head.Cyan, Flags.Cyan, Share);
			Head.Magenta = FMath::Lerp(Head.Magenta, Flags.Magenta, Share);
			Head.Yellow = FMath::Lerp(Head.Yellow, Flags.Yellow, Share);
		}
	}

	void RingOn(FShowFrame& Frame)
	{
		const double Beat = BeatsOf(Frame.Show.OpeningSeconds.Get(0.0)) - Beats;

		if (Beat < 0.0 || Beat >= RingBeats)
		{
			return;
		}

		// Of music hardly longer than the opening, the beats the hit rings over are the show's own by now.
		const FMusic& Music = IPlaybackSource::Of(Frame.Show).Music();
		Frame.Crowd.StoodBeats = FMath::Min(StoodBeatsOf(Music), Music.BeatCount() - FMath::CeilToInt32(Music.BeatAt(RingSeconds)));
		const FLinearColor Blaze = ScoreColors::FromHex(Fire);
		const FixtureColor::FFilters FireFlags = FixtureColor::FiltersFor(Blaze, Personalities::Profile);

		for (int32 Id = 0; Id < FixtureCount; ++Id)
		{
			const FRigFixture& Fixture = RigLayout::Fixtures()[Id];
			FFixtureState& Head = Frame.Fixtures[Id];
			const double Since = Beat - FrontAt(Fixture.PlanPosition);
			const bool bIsPerformers = LightsThePerformer(Fixture);

			// The flags stand in the fire's light before the front comes, so no lamp opens in another.
			if (!bIsPerformers)
			{
				Tint(Head, FireFlags, 1.0 - Envelope::SoftFade(Beat, StandingBackBeats, StandingBackBeats + TurningBeats));
			}

			if (Since < 0.0)
			{
				Head.Dimmer = 0.0;
				continue;
			}

			// The performer's keep to him.
			if (bIsPerformers)
			{
				continue;
			}

			const double Output = RigLights::Output(Head);

			// A head the first look leaves dark stays so.
			if (Output > 0.0)
			{
				const double Rung = StruckLevel * (1.0 - Envelope::SoftFade(Since, 0.25, 1.5));
				const double Back = Output * FMath::Lerp(StoodBack, 1.0, Envelope::SoftFade(Beat, StandingBackBeats, RingBeats));
				Head.Dimmer = RigLights::DimmerFor(FMath::Max(Rung, Back));
			}
		}

		for (FLaserState& Laser : Frame.Lasers)
		{
			Laser.Level *= Envelope::SoftFade(Beat, StandingBackBeats, RingBeats);
		}

		for (int32 Strobe = 0; Strobe < StrobeCount && Beat < EndOf(StrobesHit, SecondsOf(1.0)); ++Strobe)
		{
			Frame.Strobes[Strobe] = StrobeIn(StrobesHit, SecondsOf(1.0), Beat, Strobe);
		}

		for (int32 Place = 0; Place < PixelTubeCount; ++Place)
		{
			const int32 Line = Place / PixelTubesPerLine;
			const int32 Tube = Place % PixelTubesPerLine;
			const double Since = PixelLines::HasTube(Line, Tube) ? Beat - FrontAt(PixelLines::MiddleOf(Line, Tube)) : -1.0;
			FPixelTubeState& Look = Frame.PixelTubes[Place];
			const double Struck = Since < 0.0 ? 0.0 : StruckLine * FMath::Square(1.0 - FMath::Clamp(Since / LineRingBeats, 0.0, 1.0));
			// The show's own run waits as its lasers do.
			Look.Level *= Envelope::SoftFade(Beat, StandingBackBeats, RingBeats);

			if (Struck > Look.Level)
			{
				Look.Source = EPixelLineSource::Plain;
				Look.Level = Struck;
				Look.Color = Blaze;
			}
		}
	}
}
