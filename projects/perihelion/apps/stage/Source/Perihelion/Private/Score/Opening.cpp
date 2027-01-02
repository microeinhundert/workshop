#include "Score/Opening.h"

#include "Score/Envelope.h"
#include "Score/KeyLight.h"
#include "Score/Music.h"
#include "Score/OpeningClips.h"
#include "Score/OpeningCrossing.h"
#include "Score/OpeningGlitch.h"
#include "Score/OpeningHit.h"
#include "Score/OpeningIgnition.h"
#include "Score/OpeningSource.h"
#include "Score/ScoreColors.h"
#include "Score/ScoreSteps.h"
#include "VenueLayout.h"

/**
 * The opening's programme (`projects/perihelion/docs/design-sheet.md`, decision 26). The screens light the
 * hall, and the rig tells what they tell by the Clips of a Score of its own (`OpeningClips`). Here is what
 * those cannot say: how the rig goes over into the Score the opening leads into, what the audience does,
 * and the light of the screens. What the hit after the black does is `OpeningHit`'s.
 */
namespace Perihelion::Opening
{
	using namespace Score;

	namespace
	{
		/**
		 * The red of the star's depths, sRGB.
		 */
		constexpr uint32 Depths = 0xc2320a;

		/**
		 * The metres across the hall over which the Earth's edge takes the sun's light away.
		 */
		constexpr double EdgeMetres = 4.0;

		/**
		 * The beat the fire under the name starts to climb on.
		 */
		constexpr double ClimbBeat = 43.5;

		/**
		 * The beat the heads start turning onto the show's first marks: once they are dark.
		 */
		constexpr double MarkBeat = 32.0;

		/**
		 * The beat they stand on them.
		 */
		constexpr double MarkedBeat = 48.0;

		/**
		 * How much of a place across the hall the Earth has left the sun's light at a beat of the
		 * crossing, 0 to 1: none once its edge, which comes from the left, has passed there.
		 */
		double UncoveredAt(const double Beat, const double Across)
		{
			const FEarth Earth = EarthAt(Beat);
			const double Edge = (SunPlace.X + Earth.Centre.X + Earth.Radius) * ShotUnit * VenueLayout::LedWall().Height / 2.0;

			return FMath::SmoothStep(-0.5, 0.5, (Across - Edge) / EdgeMetres);
		}

		/**
		 * How many times over the front rows take the wall's light under the whole sun.
		 */
		constexpr double SunOnRows = 4.3;

		/**
		 * The share of the wings' light they take then.
		 */
		constexpr double SunBesideRows = 0.3;

		/**
		 * How many times over they take the wings' once the fire has climbed.
		 */
		constexpr double FireOnRows = 4.0;

		/**
		 * What the hall makes of the light of screens: warmer than it,
		 * since the white of the blast lights the hall in the ember too.
		 */
		FLinearColor Warmed(const FLinearColor& Light)
		{
			return FLinearColor(Light.R, 0.6f * Light.G, 0.33f * Light.B);
		}

		/**
		 * How bright what the audience films is, a share of a lit stage,
		 * in sixteenths: hundreds of screens are written at each.
		 */
		double FilmedAt(const double Beat)
		{
			constexpr double Steps = 16.0;
			constexpr double InTheDark = 0.2;
			const double Skin = Envelope::Fade(Beat, SkinBeat - 1.0, IgnitedBeat) * (1.0 - Envelope::Fade(Beat, CrossingBeat, CrossingBeat + 0.5));
			const double Sun = Beat < CoveredBeat ? Envelope::Fade(Beat, CrossingBeat - 0.5, CrossingBeat) * SunShownAt(Beat) : 0.0;
			const double Name = Envelope::Fade(Beat, NameBeat - 0.5, NameBeat) * (1.0 - Envelope::Fade(Beat, BlackBeat - 0.5, BlackBeat));

			return FMath::RoundToDouble(Steps * FMath::Lerp(InTheDark, 1.0, FMath::Max3(0.7 * Skin, Sun, 0.4 * Name))) / Steps;
		}
	}

	int32 StoodBeatsOf(const FMusic& Music)
	{
		const double Before = Music.LengthSeconds() - LengthSeconds;

		return Music.BeatCount() - (Before > 0.0 ? FMath::FloorToInt32(Music.BeatAt(Before)) : 0);
	}

	FShowState StateInto(const IScoreSource& Into, const double Seconds)
	{
		const double Beat = BeatsOf(Seconds);
		FShowState State;

		if (Seconds >= LengthSeconds)
		{
			State = Into.StateAt(Into.Wrapped(Seconds - LengthSeconds));
		}
		else
		{
			State.Clock = Into.StateAt(Into.Wrapped(Into.LengthSeconds() - LengthSeconds + Seconds)).Clock;
			State.Clock.Act = 0;
			State.Clock.Pulse = 0.0;
			State.Palette = {.Primary = ScoreColors::FromHex(Fire), .Secondary = ScoreColors::FromHex(Depths)};
			State.Screens.Primary = State.Palette.Primary;
			State.Screens.Secondary = State.Palette.Secondary;
			// The baffles close the space over the stage, as the show finds them.
			State.BafflesDown = Into.StateAt(0.0).BafflesDown;
			State.bIsProgrammable = false;
		}

		State.OpeningSeconds = Seconds;
		State.Screens.OpeningBeat = Beat;

		return State;
	}

	FShowState StateAt(const double Seconds)
	{
		static const TSharedRef<const FOpeningSource> Source = MakeShared<FOpeningSource>(BuiltIn());

		return Source->StateAt(Seconds);
	}

	bool IsPlaying(const FShowState& State)
	{
		return State.OpeningSeconds.IsSet() && *State.OpeningSeconds < LengthSeconds;
	}

	void Hang(const IScoreSource& Into, FShowFrame& Frame)
	{
		const FShowFrame RunningUp = Into.HungFrom(Into.StateAt(Frame.Show.Clock.Seconds));
		const FShowFrame First = Into.HungFrom(Into.StateAt(0.0));
		TStaticArray<FTrussState, MovingCarrierCount> Poses;

		// A rail follows the wave it runs up to the first beat in, and a batten waits for the pose that it begins with.
		for (int32 Index = 0; Index < MovingCarrierCount; ++Index)
		{
			Poses[Index] = *RigLayout::EntryFor(RigLayout::MovingCarriers()[Index], RunningUp.Rails, First.Flown);
		}

		FOpeningClips::Get().Hang(BeatsOf(Frame.Show.OpeningSeconds.Get(0.0)), Poses);

		for (int32 Index = 0; Index < MovingCarrierCount; ++Index)
		{
			*RigLayout::EntryFor(RigLayout::MovingCarriers()[Index], Frame.Rails, Frame.Flown) = Poses[Index];
		}
	}

	void Light(const IScoreSource& Into, FShowFrame& Frame)
	{
		const double Beat = BeatsOf(Frame.Show.OpeningSeconds.Get(0.0));
		FShowFrame First;
		First.Show = Into.StateAt(0.0);
		First.Rails = Frame.Rails;
		First.Flown = Frame.Flown;
		Into.Light(First, {});

		for (FFixtureState& Head : First.Fixtures)
		{
			Head.Dimmer = 0.0;
		}

		Frame.Fixtures = First.Fixtures;
		FOpeningClips::Get().Light(Beat, Frame.Fixtures);
		const double Marked = Envelope::SoftFade(Beat, MarkBeat, MarkedBeat);

		for (int32 Id = 0; Id < FixtureCount; ++Id)
		{
			const FFixtureState& Mark = First.Fixtures[Id];
			FFixtureState& Head = Frame.Fixtures[Id];

			if (LightsThePerformer(RigLayout::Fixtures()[Id]))
			{
				Head = Mark;
				continue;
			}

			Head.Pan = FMath::Lerp(Head.Pan, Mark.Pan, Marked);
			Head.Tilt = FMath::Lerp(Head.Tilt, Mark.Tilt, Marked);
			Head.Zoom = FMath::Lerp(Head.Zoom, Mark.Zoom, Marked);
			Head.FocusDistance = FMath::Lerp(Head.FocusDistance, Mark.FocusDistance, Marked);
		}

		Frame.Crowd.StoodBeats = StoodBeatsOf(Into.Music());
		Frame.Crowd.Filmed = FilmedAt(Beat);
	}

	FShowFrame RigFrom(const FShowState& State)
	{
		return IPlaybackSource::Of(State).RigFrom(State);
	}

	double FlaresAt(const FShowState& State)
	{
		const double Beat = BeatsOf(State.OpeningSeconds.Get(0.0)) - Beats;

		return Beat < 0.0 ? 1.0 : Envelope::SoftFade(Beat, 2.0, RingBeats);
	}

	double GlareAt(const FShowState& State)
	{
		const double Beat = BeatsOf(State.OpeningSeconds.Get(0.0));

		return Beat < Beats ? 1.0 - Envelope::Fade(Beat, NameBeat - 0.25, NameBeat) : 1.0;
	}

	FScreenGlow GlowAt(const FShowState& State, const FPanelsLight& Light)
	{
		if (!State.OpeningSeconds)
		{
			return {};
		}

		const double Beat = BeatsOf(*State.OpeningSeconds);
		const double Left = 1.0 - Envelope::SoftFade(Beat - Beats, StandingBackBeats, RingBeats);
		const double Sun = Beat < CoveredBeat ? SunRisenAt(Beat) * SunShownAt(Beat) : 0.0;
		const double Climbed = Beat < BlackBeat ? Envelope::SoftFade(Beat, ClimbBeat, BlackBeat - 2.0) : 0.0;
		// What was lit stays in the pictures for some frames, so the rows go dark just before the fire is cut.
		const double Lit = Beat < Beats ? 1.0 - Envelope::Fade(Beat, BlackBeat - 0.4, BlackBeat - 0.05) : 1.0;

		return {
			.Wall = Warmed(Light.MeanOf(EPerihelionScreenSurfaces::Wall)) * Left,
			.Wings = Warmed(Light.MeanOf(EPerihelionScreenSurfaces::Wings)) * Left,
			.OnLeft = Sun > 0.0 ? UncoveredAt(Beat, -FMath::Abs(VenueLayout::Wings()[0].Centre.X)) : 1.0,
			.InHaze = Beat < CoveredBeat || Beat >= Beats ? 1.0 : 0.0,
			.WallOnRows = FMath::Lerp(1.0, SunOnRows, Sun) * Lit,
			.WingsOnRows = FMath::Lerp(1.0, SunBesideRows, Sun) * FMath::Lerp(1.0, FireOnRows, Climbed) * Lit,
		};
	}
}
