#include "Score/Opening.h"

#include "FixtureAim.h"
#include "FixtureColor.h"
#include "PixelLines.h"
#include "RigLights.h"
#include "Score/BeamLook.h"
#include "Score/Envelope.h"
#include "Score/FieldCue.h"
#include "Score/KeyLight.h"
#include "Score/Music.h"
#include "Score/OpeningCrossing.h"
#include "Score/OpeningGlitch.h"
#include "Score/OpeningHeart.h"
#include "Score/OpeningIgnition.h"
#include "Score/OpeningSource.h"
#include "Score/ScoreColors.h"
#include "Score/ScoreSteps.h"
#include "VenueLayout.h"

/**
 * The opening's programme (`projects/perihelion/docs/design-sheet.md`, decision 26). The screens light the hall, and a
 * few of the rig's outer lamps tell what they tell in the same ember: they give the whole sun's light until the Earth
 * has passed over each, and climb with the fire under the name. After the beat of black everything comes with the
 * front of the hit, from the LED wall outward, strikes once and stands back until the fire has burnt down.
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
		 * The ember as a lamp or a pixel shows it in the hottest of the fire, sRGB: what the hit strikes everything in.
		 */
		constexpr uint32 Fire = 0xffa865;

		/**
		 * The metres across the hall over which the Earth's edge takes the sun's light off the lamps.
		 */
		constexpr double EdgeMetres = 4.0;

		/**
		 * The beat the fire under the name starts to climb on, and the lamps with it.
		 */
		constexpr double ClimbBeat = 43.5;

		/**
		 * The beats the hoists take to reach their speed and to stop, as the show's do.
		 */
		constexpr double HoistRampBeats = 5.0;

		/**
		 * The beat the first trusses leave the height they wait at.
		 */
		constexpr double FlyBeat = 14.0;

		/**
		 * The beats a truss takes to the show's opening pose.
		 */
		constexpr double FlightBeats = 32.0;

		/**
		 * How far under that pose the flown battens wait, metres: low over the audience, as far as a chain hoist lifts
		 * them in the time, the end that leans up a metre further included.
		 */
		constexpr double FlownRise = 4.5;

		/**
		 * How far under it the rails wait, metres, whose wave goes on meanwhile.
		 */
		constexpr double RailRise = 1.0;

		/**
		 * The share of the way to its low trim a waiting batten counts as having travelled.
		 */
		constexpr double WaitingTravel = 0.5;

		/**
		 * The beat the heads start turning onto the show's first marks: once they are dark.
		 */
		constexpr double MarkBeat = 32.0;

		/**
		 * The beat they stand on them.
		 */
		constexpr double MarkedBeat = 48.0;

		/**
		 * How far from the middle of its row, in heads, a head of the back
		 * row stands that shines past the LED wall and not in front of it.
		 */
		constexpr double WallCells = 11.5;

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
		 * The beats after the hit for which the rig stands back
		 * behind the fire: until the act's own picture starts to take its place.
		 */
		constexpr double StandingBackBeats = 5.0;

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
		 * Seconds in beats.
		 */
		constexpr double BeatsOf(const double Seconds)
		{
			return Seconds * Tempo / 60.0;
		}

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
		 * How much of the whole sun's light a lamp there gives, 0 to 1: it comes
		 * up with the sun and goes as the Earth covers it and passes the lamp.
		 */
		double SunAt(const double Beat, const double Across)
		{
			if (Beat < CrossingBeat || Beat >= CoveredBeat)
			{
				return 0.0;
			}

			return Envelope::SoftFade(Beat, CrossingBeat, CrossingBeat + 1.0) * SunShownAt(Beat) * UncoveredAt(Beat, Across);
		}

		/**
		 * The light of the fire that climbs under the name at a beat, 0 to 1: more with each pair of strokes.
		 */
		double FireAt(const double Beat)
		{
			if (Beat < ClimbBeat || Beat >= BlackBeat)
			{
				return 0.0;
			}

			return FMath::Pow((Beat - ClimbBeat) / (BlackBeat - ClimbBeat), 1.5) * (0.35 + 0.65 * FMath::Min(SwellAt(Beat), 1.0));
		}

		/**
		 * The beats after the hit at which its front reaches a place in the stage plan, metres.
		 */
		double FrontAt(const FVector& Place)
		{
			return FVector::Distance(Place, VenueLayout::LedWall().Centre) / FrontSpeed;
		}

		/**
		 * How far a truss is on its way to the show's opening pose, 0 to 1, by the beats it starts after the first.
		 */
		double Flown(const double Beat, const double Delay)
		{
			return Envelope::EvenMove(Beat, FlyBeat + Delay, FlyBeat + Delay + FlightBeats, HoistRampBeats);
		}

		/**
		 * A rail under where the show's own wave has it as it runs up to the first beat, rising to it.
		 */
		FTrussState RailIn(const double Beat, FTrussState State)
		{
			State.Height -= RailRise * (1.0 - Flown(Beat, 0.0));

			return State;
		}

		/**
		 * A flown batten of a bank, level where it waits and leaning into the
		 * show's opening pose as it rises, the bank nearest the stage first.
		 */
		FTrussState FlownIn(const double Beat, const int32 Bank, FTrussState State)
		{
			const double Way = Flown(Beat, Bank);
			State.Height -= FlownRise * (1.0 - Way);
			State.Tilt *= Way;
			State.Travel = WaitingTravel * (1.0 - Way);

			return State;
		}

		/**
		 * The ember's light in a direction, over a spot of a radius.
		 */
		FBeamLook EmberToward(const FVector& Focus, const double Level)
		{
			return {.Focus = Focus, .Level = Level, .Color = ScoreColors::FromHex(Fire), .Spread = 0.8};
		}

		/**
		 * What a head shines at its full light in the opening, none for one that stays
		 * dark on its mark until the hit: all but the back row's outside the LED wall
		 * and the ladders', whose shafts stand beside the picture and open away from it.
		 */
		TOptional<FBeamLook> LookOf(const double Beat, const FRigFixture& Fixture)
		{
			const double Opened = Envelope::SoftFade(Beat, CrossingBeat, CoveredBeat);

			// Under the name these turn onto their marks, across its first and its last letter.
			if (Fixture.Group == EFixtureGroup::BackRow && FMath::Abs(Fixture.Cell) >= WallCells && Beat < CoveredBeat)
			{
				return EmberToward(FVector(FMath::Sign(Fixture.Cell) * FMath::Lerp(0.3, 0.8, Opened), 1.0, 0.3), 0.1);
			}

			if (Fixture.Group == EFixtureGroup::Ladders)
			{
				return EmberToward(FVector(FMath::Lerp(0.1, 0.4, Opened) * FMath::Sign(Fixture.PlanPosition.X), 0.05 + 0.04 * Fixture.Cell, 1.0), 0.05);
			}

			return {};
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

		/**
		 * A head: its look, and from the ring on its way onto the mark its channels have in the show's first
		 * look, where a head without a look stands all along, with the flags in for the light of the hit.
		 */
		FFixtureState HeadIn(const double Beat, FFixtureState Channels, const FRigFixture& Fixture, const FTrussState& Carrier)
		{
			Channels.Dimmer = 0.0;

			if (LightsThePerformer(Fixture))
			{
				return Channels;
			}

			Tint(Channels, FixtureColor::FiltersFor(ScoreColors::FromHex(Fire), Personalities::Profile), 1.0);
			const TOptional<FBeamLook> Look = LookOf(Beat, Fixture);

			if (!Look)
			{
				return Channels;
			}

			const FixtureAim::FPanTilt Aim = FixtureAim::PanTiltFor(Fixture.Mounting, Carrier.Tilt, Look->Focus, Look->PanHome);
			const double Marked = Envelope::SoftFade(Beat, MarkBeat, MarkedBeat);
			Channels.Pan = FMath::Lerp(Aim.Pan, Channels.Pan, Marked);
			Channels.Tilt = FMath::Lerp(Aim.Tilt, Channels.Tilt, Marked);
			Channels.Zoom = FMath::Lerp(FMath::RadiansToDegrees(2.0 * FMath::Atan((Look->Spread - LensRadius) / Look->Throw)), Channels.Zoom, Marked);
			Channels.FocusDistance = FMath::Lerp(Look->Throw, Channels.FocusDistance, Marked);
			Channels.Dimmer = DimmerFor(Look->Level * (SunAt(Beat, Fixture.PlanPosition.X) + FireAt(Beat)), Look->Color);

			return Channels;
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
		 * Through how many of the last beats of the music it leads into the audience stands: those
		 * the show's clock runs through as the opening plays, all of them where it plays longer.
		 */
		int32 StoodBeatsOf(const FMusic& Music)
		{
			const double Before = Music.LengthSeconds() - LengthSeconds;

			return Music.BeatCount() - (Before > 0.0 ? FMath::FloorToInt32(Music.BeatAt(Before)) : 0);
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
		const double Beat = BeatsOf(Frame.Show.OpeningSeconds.Get(0.0));
		const FShowFrame RunningUp = Into.HungFrom(Into.StateAt(Frame.Show.Clock.Seconds));
		const FShowFrame First = Into.HungFrom(Into.StateAt(0.0));

		for (int32 Rail = 0; Rail < RailCount; ++Rail)
		{
			Frame.Rails[Rail] = RailIn(Beat, RunningUp.Rails[Rail]);
		}

		for (const FFlownBatten& Batten : RigLayout::FlownBattens())
		{
			Frame.Flown[Batten.Index] = FlownIn(Beat, Batten.Bank, First.Flown[Batten.Index]);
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

		for (int32 Id = 0; Id < FixtureCount; ++Id)
		{
			const FRigFixture& Fixture = RigLayout::Fixtures()[Id];
			Frame.Fixtures[Id] = HeadIn(Beat, First.Fixtures[Id], Fixture, RigLayout::CarrierState(Frame, Fixture.Carrier));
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
