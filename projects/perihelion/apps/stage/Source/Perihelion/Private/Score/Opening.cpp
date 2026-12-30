#include "Score/Opening.h"

#include "FixtureAim.h"
#include "FixtureColor.h"
#include "PixelLines.h"
#include "RigLights.h"
#include "Score/BeamLook.h"
#include "Score/Eclipse.h"
#include "Score/Envelope.h"
#include "Score/KeyLight.h"
#include "Score/LaserAim.h"
#include "Score/ScoreColors.h"
#include "Score/ScoreSteps.h"
#include "VenueLayout.h"

/**
 * The opening's programme (`projects/perihelion/docs/design-sheet.md`, decision 26). The rig is the
 * star's light in the hall: runners fly toward it with the fall, the heads are its gold as it grows and
 * fade with it as the body hides it, and in the dark of the eclipse only the lasers stand, cold as the
 * corona. After the beat of black everything comes with the front of the hit, from the LED wall outward.
 */
namespace Perihelion::Opening
{
	using namespace Score;

	namespace
	{
		/**
		 * The red of the star's depths, sRGB.
		 */
		constexpr uint32 Glowing = 0xc2320a;

		/**
		 * The white-gold of the freed star, sRGB: what the front of the hit strikes everything in.
		 */
		constexpr uint32 Sunlight = 0xffd9a0;

		/**
		 * How bright a runner is, 0 to 1 of the pixels' full light.
		 */
		constexpr double RunnerLevel = 0.3;

		/**
		 * How long a runner is, metres.
		 */
		constexpr double RunnerLength = 10.0;

		/**
		 * The share of it that fades out behind its head.
		 */
		constexpr double RunnerTail = 0.9;

		/**
		 * The beats one takes from the back of the hall to the stage.
		 */
		constexpr double RunnerBeats = 8.0;

		/**
		 * The beats a line's runners are behind those of the line inside it: together they fly as an arrow.
		 */
		constexpr double RunnerDelayBeats = 1.0;

		/**
		 * The beats from one runner of a line to the next: one a bar.
		 */
		constexpr double RunnerSpacingBeats = 4.0;

		/**
		 * How far the first runners have come as the fall begins, beats: halfway
		 * to the stage, where the audience looks, and not over its head.
		 */
		constexpr double RunnerLeadBeats = 4.0;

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
		constexpr double MarkBeat = TotalityBeat;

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
		 * The heads of the rear truss either side of its middle one that stand on the performer's back.
		 */
		constexpr double BacklightCells = 2.0;

		/**
		 * The share of its full light every head of the first look strikes to
		 * on the show's first beat: about three times what the look rests at.
		 */
		constexpr double StruckLevel = 0.25;

		/**
		 * The share of the pixels' full light the lines strike to.
		 */
		constexpr double StruckLine = 0.4;

		/**
		 * The beats they ring out over.
		 */
		constexpr double LineRingBeats = 2.0;

		/**
		 * The beats after the front has struck a head in which its light turns to the show's own colour.
		 */
		constexpr double TurningBeats = 4.0;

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
		 * How far the rig's lamps are up at a beat, 0 to 1: down while the screens show the
		 * star's skin, whose own light is all the hall has then, a beat going and two coming.
		 */
		double LampsUp(const double Beat)
		{
			return 1.0 - Envelope::SoftFade(Beat, SkinBeat - 1.0, SkinBeat) * (1.0 - Envelope::SoftFade(Beat, CrossingBeat, CrossingBeat + 2.0));
		}

		/**
		 * How bright the star stands before the hall at a beat, 0 to 1: not at all while it is but a point.
		 */
		double Starlit(const double Beat)
		{
			return Envelope::SoftFade(Beat, FallBeat, FallBeat + 6.0) * Eclipse::LightAt(Beat);
		}

		/**
		 * How much of the star's light the rig gives at a beat, 0 to 1.
		 */
		double Sunlit(const double Beat)
		{
			return LampsUp(Beat) * Starlit(Beat);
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
		 * A rail: the show's own wave run back from its first beat, rising to it.
		 */
		FTrussState RailIn(const double Beat, const FRail& Rail)
		{
			FTrussState State = RailAt(Beat - Beats, Rail);
			State.Height -= RailRise * (1.0 - Flown(Beat, 0.0));

			return State;
		}

		/**
		 * A flown batten, level where it waits and leaning into the show's
		 * opening pose as it rises, the bank nearest the stage first.
		 */
		FTrussState FlownIn(const double Beat, const FFlownBatten& Batten)
		{
			const double Way = Flown(Beat, Batten.Bank);
			FTrussState State = FlownAt(0.0, Batten);
			State.Height -= FlownRise * (1.0 - Way);
			State.Tilt *= Way;
			State.Travel = WaitingTravel * (1.0 - Way);

			return State;
		}

		/**
		 * The star's gold in a direction, over a spot of a radius.
		 */
		FBeamLook GoldToward(const FVector& Focus, const double Level, const double Spread)
		{
			return {.Focus = Focus, .Level = Level, .Color = ScoreColors::FromHex(Gold), .Spread = Spread};
		}

		/**
		 * What a head shines at the star's full light, none for one that stays dark on its mark until the show's first
		 * beat: the stage lip's and the back row's before the LED wall, whose shafts would stand before the star, and
		 * most of the rear truss's. The shafts open away from the star as it comes nearer.
		 */
		TOptional<FBeamLook> LookOf(const double Beat, const FRigFixture& Fixture)
		{
			const double Opened = Envelope::SoftFade(Beat, FallBeat, TotalityBeat);

			switch (Fixture.Group)
			{
				case EFixtureGroup::BackRow:
				{
					if (FMath::Abs(Fixture.Cell) < WallCells)
					{
						return {};
					}

					return GoldToward(FVector(FMath::Sign(Fixture.Cell) * FMath::Lerp(0.1, 0.8, Opened), 1.0, 0.3), 0.3, 0.6);
				}
				case EFixtureGroup::RearTruss:
				{
					if (FMath::Abs(Fixture.Cell) > BacklightCells)
					{
						return {};
					}

					// The performer's outline, before anyone has seen him.
					return GoldToward(FVector(-0.05 * Fixture.Cell, -1.0, 0.32), 0.12, 1.4);
				}
				case EFixtureGroup::Rails:
					return GoldToward(FVector(0.11 * Fixture.Cell, FMath::Lerp(0.95, 0.3, Opened), 1.0), 0.14, 0.8);
				case EFixtureGroup::Ladders:
					return GoldToward(FVector(0.4 * Opened * FMath::Sign(Fixture.PlanPosition.X), 0.05 + 0.04 * Fixture.Cell, 1.0), 0.1, 0.8);
				case EFixtureGroup::GapColumns:
					return GoldToward(FanOverAudience(Fixture), 0.1, 0.9);
				case EFixtureGroup::FlownFront:
				case EFixtureGroup::FlownSecond:
				case EFixtureGroup::FlownThird:
				case EFixtureGroup::FlownRear:
					// Straight down from the trusses as they rise, so the audience sees them leave.
					return GoldToward(FVector(0.05 * Fixture.Cell, -1.0, 0.0), 0.08, 0.8);
				case EFixtureGroup::Apron:
					return {};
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
		 * A head: its look, and in the dark of the eclipse its way onto the mark it has in the show's first look, where
		 * a head without a look stands all along, with the flags in for the light of the hit.
		 */
		FFixtureState HeadIn(const double Beat, const FShowState& First, const FRigFixture& Fixture, const FTrussState* const Carrier)
		{
			FFixtureState Channels = FixtureAt(First, Fixture, Carrier);
			Channels.Dimmer = 0.0;
			const TOptional<FBeamLook> Look = LightsThePerformer(Fixture) ? TOptional<FBeamLook>() : LookOf(Beat, Fixture);

			if (!LightsThePerformer(Fixture))
			{
				Tint(Channels, FixtureColor::FiltersFor(ScoreColors::FromHex(Sunlight), Personalities::Profile), 1.0);
			}

			if (!Look)
			{
				return Channels;
			}

			const FixtureAim::FPanTilt Aim = FixtureAim::PanTiltFor(Fixture.Mounting, Carrier ? Carrier->Tilt : 0.0, Look->Focus, Look->PanHome);
			const double Marked = Envelope::SoftFade(Beat, MarkBeat, MarkedBeat);
			Channels.Pan = FMath::Lerp(Aim.Pan, Channels.Pan, Marked);
			Channels.Tilt = FMath::Lerp(Aim.Tilt, Channels.Tilt, Marked);

			if (Beat >= TotalityBeat)
			{
				return Channels;
			}

			const FixtureColor::FFilters Flags = FixtureColor::FiltersFor(Look->Color, Personalities::Profile);

			return {.Pan = Channels.Pan,
				.Tilt = Channels.Tilt,
				.Dimmer = DimmerFor(Look->Level * Sunlit(Beat), Look->Color),
				.Cyan = Flags.Cyan,
				.Magenta = Flags.Magenta,
				.Yellow = Flags.Yellow,
				.Zoom = FMath::RadiansToDegrees(2.0 * FMath::Atan((Look->Spread - LensRadius) / Look->Throw)),
				.FocusDistance = Look->Throw};
		}

		/**
		 * A laser projector: with the corona the low pair's fan opens slowly out of the
		 * stage and sinks over the audience, and with the name the upper pair's comes
		 * down through it. Both leave the last beats to the bead of light at the ring.
		 */
		FLaserState LaserIn(const double Beat, const FLaserProjector& Projector)
		{
			FLaserState Look;

			if (Projector.Bank == ELaserBank::Low)
			{
				const double Opened = Envelope::SoftFade(Beat, TotalityBeat, NameBeat + 8.0);
				Look = Aimed(Projector, -3.0, GrazingElevation(Projector) + FMath::Lerp(16.0, 1.5, Opened), {.Beams = 9, .Width = FMath::Lerp(3.0, 42.0, Opened), .Level = Envelope::Fade(Beat, TotalityBeat, TotalityBeat + 2.0)});
			}
			else if (Projector.Bank == ELaserBank::Upper)
			{
				const double Opened = Envelope::SoftFade(Beat, NameBeat, NameBeat + 10.0);
				Look = Aimed(Projector, -5.0, GrazingElevation(Projector) + FMath::Lerp(9.0, 2.5, Opened), {.Beams = 7, .Width = FMath::Lerp(6.0, 38.0, Opened), .Level = Envelope::Fade(Beat, NameBeat, NameBeat + 2.0)});
			}

			Look.Color = ScoreColors::FromHex(Ice);
			Look.Level *= 1.0 - Envelope::SoftFade(Beat, BlackBeat - 4.0, BlackBeat - 0.5);

			return Look;
		}

		/**
		 * A tube of a pixel line, by its line: runners from the back of the hall to the
		 * stage, one a bar, an arrow of all the lines with the middle one's first. They
		 * fall toward the star with the audience, and go out as the body hides it.
		 */
		FPixelTubeState TubeIn(const double Beat, const int32 Line)
		{
			const double Delay = RunnerDelayBeats * FMath::Abs(Line - PixelLineCount / 2);
			FPixelTubeState Look;
			Look.Level = RunnerLevel * LampsUp(Beat) * Envelope::Fade(Beat, FallBeat, FallBeat + 1.0) * (1.0 - Envelope::SoftFade(Beat, DiscBeat - 1.0, TotalityBeat - 2.0));
			Look.Color = ScoreColors::FromHex(Gold);
			Look.Source = EPixelLineSource::Runner;
			Look.Length = RunnerLength;
			Look.Tail = RunnerTail;
			Look.Speed = -PixelLines::LineLength / SecondsOf(RunnerBeats);
			Look.Spacing = PixelLines::LineLength * RunnerSpacingBeats / RunnerBeats;
			Look.SinceStart = SecondsOf(FMath::Max(Beat - FallBeat, 0.0) + RunnerLeadBeats - Delay);

			return Look;
		}

		/**
		 * How bright what the audience films is, a share of a lit stage,
		 * in sixteenths: hundreds of screens are written at each.
		 */
		double FilmedAt(const double Beat)
		{
			constexpr double Steps = 16.0;
			constexpr double InTheDark = 0.2;
			constexpr double ByTheCorona = 0.4;
			const double Corona = ByTheCorona * Envelope::SoftFade(Beat, TotalityBeat - 2.0, TotalityBeat + 4.0) * (1.0 - Envelope::Fade(Beat, BlackBeat - 0.5, BlackBeat));

			return FMath::RoundToDouble(Steps * FMath::Lerp(InTheDark, 1.0, FMath::Max(Starlit(Beat), Corona))) / Steps;
		}
	}

	FShowState StateAt(const double Seconds)
	{
		const double Beat = BeatsOf(Seconds);
		FShowState State;

		if (Seconds >= LengthSeconds)
		{
			State = Score::StateAt(Seconds - LengthSeconds);
		}
		else
		{
			State.Clock = ClockAt(LoopSeconds - LengthSeconds + Seconds);
			State.Clock.Act = 0;
			State.Clock.Pulse = 0.0;
			State.Palette = {.Primary = ScoreColors::FromHex(Gold), .Secondary = ScoreColors::FromHex(Glowing)};
			State.Screens.Primary = State.Palette.Primary;
			State.Screens.Secondary = State.Palette.Secondary;
			// The baffles close the space over the stage, as the show finds them.
			State.BafflesDown = BafflesDownAt(0.0);
		}

		State.OpeningSeconds = Seconds;
		State.Screens.OpeningBeat = Beat;

		return State;
	}

	bool IsPlaying(const FShowState& State)
	{
		return State.OpeningSeconds.IsSet() && *State.OpeningSeconds < LengthSeconds;
	}

	FShowFrame RigFrom(const FShowState& State)
	{
		const double Beat = BeatsOf(State.OpeningSeconds.Get(0.0));
		const FShowState First = Score::StateAt(0.0);
		FShowFrame Frame;
		Frame.Show = State;
		Frame.DeviceSeconds = State.Clock.Seconds;
		Frame.Crowd.bIsFromOpening = true;
		Frame.Crowd.Filmed = FilmedAt(Beat);

		for (const FRail& Rail : RigLayout::Rails())
		{
			Frame.Rails[Rail.Index] = RailIn(Beat, Rail);
		}

		for (const FFlownBatten& Batten : RigLayout::FlownBattens())
		{
			Frame.Flown[Batten.Index] = FlownIn(Beat, Batten);
		}

		for (int32 Id = 0; Id < FixtureCount; ++Id)
		{
			const FRigFixture& Fixture = RigLayout::Fixtures()[Id];
			Frame.Fixtures[Id] = HeadIn(Beat, First, Fixture, RigLights::CarrierState(Frame, Fixture));
		}

		for (const FLaserProjector& Projector : RigLayout::LaserProjectors())
		{
			Frame.Lasers[Projector.Index] = LaserIn(Beat, Projector);
		}

		for (int32 Place = 0; Place < PixelTubeCount; ++Place)
		{
			Frame.PixelTubes[Place] = TubeIn(Beat, Place / PixelTubesPerLine);
		}

		return Frame;
	}

	double FlaresAt(const FShowState& State)
	{
		const double Beat = BeatsOf(State.OpeningSeconds.Get(0.0)) - Beats;

		return Beat < 0.0 ? 1.0 : Envelope::SoftFade(Beat, 2.0, RingBeats);
	}

	void RingOn(FShowFrame& Frame)
	{
		const double Beat = BeatsOf(Frame.Show.OpeningSeconds.Get(0.0)) - Beats;

		if (Beat < 0.0 || Beat >= RingBeats)
		{
			return;
		}

		Frame.Crowd.bIsFromOpening = true;
		const FLinearColor Sun = ScoreColors::FromHex(Sunlight);
		const FixtureColor::FFilters SunFlags = FixtureColor::FiltersFor(Sun, Personalities::Profile);

		for (int32 Id = 0; Id < FixtureCount; ++Id)
		{
			const FRigFixture& Fixture = RigLayout::Fixtures()[Id];
			FFixtureState& Head = Frame.Fixtures[Id];
			const double Since = Beat - FrontAt(Fixture.PlanPosition);
			const bool bIsPerformers = LightsThePerformer(Fixture);

			// The flags stand in the sun's light before the front comes, so no lamp opens in another.
			if (!bIsPerformers)
			{
				Tint(Head, SunFlags, 1.0 - Envelope::SoftFade(Since, 0.5, 0.5 + TurningBeats));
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
			if (Output > 0.0 && Output < StruckLevel)
			{
				Head.Dimmer = RigLights::DimmerFor(FMath::Lerp(StruckLevel, Output, Envelope::SoftFade(Since, 0.25, RingBeats - 3.0)));
			}
		}

		for (int32 Place = 0; Place < PixelTubeCount; ++Place)
		{
			const int32 Line = Place / PixelTubesPerLine;
			const int32 Tube = Place % PixelTubesPerLine;
			const double Since = PixelLines::HasTube(Line, Tube) ? Beat - FrontAt(PixelLines::MiddleOf(Line, Tube)) : -1.0;
			FPixelTubeState& Look = Frame.PixelTubes[Place];
			const double Struck = StruckLine * FMath::Square(1.0 - FMath::Clamp(Since / LineRingBeats, 0.0, 1.0));

			if (Since < 0.0 && Beat < LineRingBeats)
			{
				Look.Level = 0.0;
			}
			else if (Struck > Look.Level)
			{
				Look.Source = EPixelLineSource::Plain;
				Look.Level = Struck;
				Look.Color = Sun;
			}
		}
	}
}
