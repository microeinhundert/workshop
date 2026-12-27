#include "Score/Opening.h"

#include "FixtureAim.h"
#include "FixtureColor.h"
#include "PixelLines.h"
#include "RigLights.h"
#include "Score/BeamLook.h"
#include "Score/Envelope.h"
#include "Score/KeyLight.h"
#include "Score/LaserAim.h"
#include "Score/ScoreColors.h"
#include "Score/ScoreSteps.h"

/**
 * The opening's programme (`projects/perihelion/docs/design-sheet.md`, decision 26). It adds one thing at a time, each
 * where the one before it led the eye: a spark on the wall and the runners toward it, the light on its orbit, the back
 * row's shafts round it, the lasers over the audience, the trusses that rise lit, the name. Its colours are the night's
 * deep blue and the sun's gold; the show's own come with its first beat.
 */
namespace Perihelion::Opening
{
	using namespace Score;

	namespace
	{
		/**
		 * The red of the sun's depths, sRGB.
		 */
		constexpr uint32 Glowing = 0xc2320a;

		/**
		 * How bright a runner is that crosses the dark, 0 to 1 of the pixels' full light.
		 */
		constexpr double RunnerLevel = 0.3;

		/**
		 * How bright the runners are under the light of the build.
		 */
		constexpr double BuildRunnerLevel = 0.1;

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
		 * How far the first runners have come as the opening begins, beats: halfway to the stage, where the audience
		 * looks, and not over its head.
		 */
		constexpr double RunnerLeadBeats = 5.0;

		/**
		 * How long the edge of a line that is drawn off is, a share of its length.
		 */
		constexpr double DrawnEdge = 0.08;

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
		constexpr double MarkBeat = BlackBeat;

		/**
		 * The beat they stand on them.
		 */
		constexpr double MarkedBeat = 55.0;

		/**
		 * How far from the middle of its row, in heads, a head of the back row stands that shines past the LED wall and
		 * not in front of it.
		 */
		constexpr double WallCells = 11.5;

		/**
		 * The heads of the rear truss either side of its middle one that stand on the performer's back.
		 */
		constexpr double BacklightCells = 2.0;

		/**
		 * The share of its full light every head of the first look strikes to on the show's first beat: over three
		 * times what the look rests at.
		 */
		constexpr double StruckLevel = 0.3;

		/**
		 * The share of the pixels' full light the lines strike to.
		 */
		constexpr double StruckLine = 0.4;

		/**
		 * The beats they ring out over.
		 */
		constexpr double LineRingBeats = 2.0;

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
		 * How much of its light the rig keeps as everything but the name goes dark, 0 to 1.
		 */
		double Kept(const double Beat)
		{
			return 1.0 - Envelope::SoftFade(Beat, PullBeat, BlackBeat);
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
		 * A flown batten, level where it waits and leaning into the show's opening pose as it rises, the bank nearest
		 * the stage first.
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
		 * A look whose light comes up over some beats from a beat.
		 */
		FBeamLook Rising(FBeamLook Look, const double Beat, const double Start, const double BeatsLong)
		{
			Look.Level *= Envelope::SoftFade(Beat, Start, Start + BeatsLong);

			return Look;
		}

		/**
		 * The back row: narrow shafts that stand up out of the floor from the middle out as the light on the wall
		 * starts on its way, and open like a hand. Those before the wall leave it to the name.
		 */
		FBeamLook BackRowLook(const double Beat, const FRigFixture& Fixture)
		{
			const double Out = FMath::Abs(Fixture.Cell);
			const double Lean = Fixture.Cell / 14.0 * Envelope::SoftFade(Beat, 24.0, PullBeat);
			const double Cleared = Out < WallCells ? 1.0 - Envelope::SoftFade(Beat, NameBeat - 3.0, NameBeat) : 1.0;

			return Rising({.Focus = FVector(0.9 * Lean, 1.0, 0.18), .Level = 0.3 * Cleared, .Color = ScoreColors::FromHex(Night), .Spread = 0.6}, Beat, WallBeat + 2.0 + 0.5 * Out, 4.0);
		}

		/**
		 * The rails: a comb of shafts under each, high over the audience at first and sinking toward it, the middle
		 * rail's first.
		 */
		FBeamLook RailsLook(const double Beat, const FRigFixture& Fixture)
		{
			const double Up = FMath::Lerp(0.95, 0.22, Envelope::SoftFade(Beat, LasersBeat, PullBeat));

			return Rising({.Focus = FVector(0.11 * Fixture.Cell, Up, 1.0), .Level = 0.18, .Color = ScoreColors::FromHex(Night), .Spread = 0.8}, Beat, LasersBeat + FMath::Abs(Fixture.CarrierIndex - 3), 4.0);
		}

		/**
		 * The flown banks: straight down from the trusses as they rise, bank after bank toward the back of the hall, so
		 * the audience sees them leave.
		 */
		FBeamLook FlownLook(const double Beat, const FRigFixture& Fixture, const int32 Bank)
		{
			return Rising({.Focus = FVector(0.05 * Fixture.Cell, -1.0, 0.0), .Level = 0.12, .Color = ScoreColors::FromHex(Ice), .Spread = 0.8}, Beat, LasersBeat + 2.0 * Bank, 4.0);
		}

		/**
		 * What a head shines in the opening, none for one that stays dark on its mark until the show's first beat: the
		 * stage lip's, whose shafts would stand before the wall, and most of the rear truss's.
		 */
		TOptional<FBeamLook> LookOf(const double Beat, const FRigFixture& Fixture)
		{
			switch (Fixture.Group)
			{
				case EFixtureGroup::BackRow:
					return BackRowLook(Beat, Fixture);
				case EFixtureGroup::RearTruss:
				{
					if (FMath::Abs(Fixture.Cell) > BacklightCells)
					{
						return {};
					}

					// The performer's outline, before anyone has seen him.
					return Rising({.Focus = FVector(-0.05 * Fixture.Cell, -1.0, 0.32), .Level = 0.09, .Color = ScoreColors::FromHex(Gold), .Spread = 1.4}, Beat, LasersBeat, 8.0);
				}
				case EFixtureGroup::Rails:
					return RailsLook(Beat, Fixture);
				case EFixtureGroup::Ladders:
				{
					const double Side = FMath::Sign(Fixture.PlanPosition.X);
					return Rising({.Focus = FVector(0.3 * Side, 0.05 + 0.04 * Fixture.Cell, 1.0), .Level = 0.08, .Color = ScoreColors::FromHex(Gold), .Spread = 0.8}, Beat, NameBeat - 4.0 + 0.4 * Fixture.Cell, 3.0);
				}
				case EFixtureGroup::GapColumns:
				{
					// The sunrise reaches the audience from the floor up, with the name.
					FBeamLook Look = Rising({.Focus = FanOverAudience(Fixture), .Level = 0.09, .Color = ScoreColors::FromHex(Gold), .Spread = 0.9}, Beat, NameBeat + 0.3 * Fixture.Cell, 4.0);
					return Look;
				}
				case EFixtureGroup::FlownFront:
				case EFixtureGroup::FlownSecond:
				case EFixtureGroup::FlownThird:
				case EFixtureGroup::FlownRear:
					return FlownLook(Beat, Fixture, RigLayout::FlownBank(Fixture.Group).Get(0));
				case EFixtureGroup::Apron:
					return {};
			}

			return {};
		}

		/**
		 * A head: its look, and in the dark before the hit its way onto the mark it has in the show's first look, which
		 * a head without a look stands on all along.
		 */
		FFixtureState HeadIn(const double Beat, const FShowState& First, const FRigFixture& Fixture, const FTrussState* const Carrier)
		{
			FFixtureState Channels = FixtureAt(First, Fixture, Carrier);
			Channels.Dimmer = 0.0;
			const TOptional<FBeamLook> Look = LightsThePerformer(Fixture) ? TOptional<FBeamLook>() : LookOf(Beat, Fixture);

			if (!Look)
			{
				return Channels;
			}

			const FixtureAim::FPanTilt Aim = FixtureAim::PanTiltFor(Fixture.Mounting, Carrier ? Carrier->Tilt : 0.0, Look->Focus, Look->PanHome);
			const double Marked = Envelope::SoftFade(Beat, MarkBeat, MarkedBeat);
			Channels.Pan = FMath::Lerp(Aim.Pan, Channels.Pan, Marked);
			Channels.Tilt = FMath::Lerp(Aim.Tilt, Channels.Tilt, Marked);

			if (Beat >= BlackBeat)
			{
				return Channels;
			}

			const FixtureColor::FFilters Flags = FixtureColor::FiltersFor(Look->Color, Personalities::Profile);

			return {.Pan = Channels.Pan,
				.Tilt = Channels.Tilt,
				.Dimmer = DimmerFor(Look->Level * Kept(Beat), Look->Color),
				.Cyan = Flags.Cyan,
				.Magenta = Flags.Magenta,
				.Yellow = Flags.Yellow,
				.Zoom = FMath::RadiansToDegrees(2.0 * FMath::Atan((Look->Spread - LensRadius) / Look->Throw)),
				.FocusDistance = Look->Throw};
		}

		/**
		 * A laser projector: the low pair's fan opens slowly and sinks over the audience, and with the name the upper
		 * pair's comes down through it in the sun's gold.
		 */
		FLaserState LaserIn(const double Beat, const FLaserProjector& Projector)
		{
			FLaserState Look;

			if (Projector.Bank == ELaserBank::Low)
			{
				const double Opened = Envelope::SoftFade(Beat, LasersBeat, PullBeat - 2.0);
				Look = Aimed(Projector, -3.0, GrazingElevation(Projector) + FMath::Lerp(16.0, 1.5, Opened), {.Beams = 9, .Width = FMath::Lerp(3.0, 42.0, Opened), .Level = Envelope::Fade(Beat, LasersBeat, LasersBeat + 2.0)});
				Look.Color = ScoreColors::FromHex(Ice);
			}
			else if (Projector.Bank == ELaserBank::Upper)
			{
				const double Opened = Envelope::SoftFade(Beat, NameBeat, PullBeat);
				Look = Aimed(Projector, -5.0, GrazingElevation(Projector) + FMath::Lerp(9.0, 2.5, Opened), {.Beams = 7, .Width = FMath::Lerp(6.0, 38.0, Opened), .Level = Envelope::Fade(Beat, NameBeat, NameBeat + 2.0)});
				Look.Color = ScoreColors::FromHex(Gold);
			}

			Look.Level *= Kept(Beat);

			return Look;
		}

		/**
		 * A tube of a pixel line, by its line and its place along it: runners from the back of the hall to the stage,
		 * one a bar, an arrow of all the lines with the middle one's first. They are the light of the dark, step back
		 * as the wall takes over and turn from ice to gold as the sun rises, until the lines are drawn off into the
		 * stage.
		 */
		FPixelTubeState TubeIn(const double Beat, const int32 Line, const int32 Tube)
		{
			const double FromBack = (PixelLines::LineLength - Tube - 0.5) / PixelLines::LineLength;
			const double Delay = RunnerDelayBeats * FMath::Abs(Line - PixelLineCount / 2);
			const double Front = (Beat - PullBeat) / (BlackBeat - PullBeat) * (1.0 + DrawnEdge);
			const double Built = Envelope::SoftFade(Beat, WallBeat, WallBeat + 8.0);
			const double Risen = Envelope::SoftFade(Beat, NameBeat - 4.0, NameBeat + 2.0);
			FPixelTubeState Look;
			Look.Level = Envelope::Fade(Beat, 0.0, 1.0) * FMath::Lerp(RunnerLevel, BuildRunnerLevel, Built) * (1.0 - Envelope::Fade(Front - FromBack, 0.0, DrawnEdge));
			Look.Color = FMath::Lerp(ScoreColors::FromHex(Ice), ScoreColors::FromHex(Gold), static_cast<float>(Risen));
			Look.Source = EPixelLineSource::Runner;
			Look.Length = RunnerLength;
			Look.Tail = RunnerTail;
			Look.Speed = -PixelLines::LineLength / SecondsOf(RunnerBeats);
			Look.Spacing = PixelLines::LineLength * RunnerSpacingBeats / RunnerBeats;
			Look.SinceStart = SecondsOf(Beat + RunnerLeadBeats - Delay);

			return Look;
		}

		/**
		 * How bright what the audience films is, a share of a lit stage, in sixteenths: hundreds of screens are written
		 * at each.
		 */
		double FilmedAt(const double Beat)
		{
			constexpr double Steps = 16.0;
			constexpr double InTheDark = 0.3;
			const double Risen = Envelope::SoftFade(Beat, NameBeat - 4.0, PullBeat);

			return FMath::RoundToDouble(Steps * FMath::Lerp(InTheDark, 1.0, Risen * Kept(Beat))) / Steps;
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
			Frame.PixelTubes[Place] = TubeIn(Beat, Place / PixelTubesPerLine, Place % PixelTubesPerLine);
		}

		return Frame;
	}

	void RingOn(FShowFrame& Frame)
	{
		const double Beat = BeatsOf(Frame.Show.OpeningSeconds.Get(0.0)) - Beats;

		if (Beat < 0.0 || Beat >= RingBeats)
		{
			return;
		}

		Frame.Crowd.bIsFromOpening = true;
		const double Struck = 1.0 - Envelope::SoftFade(Beat, 0.25, RingBeats);

		for (int32 Id = 0; Id < FixtureCount; ++Id)
		{
			FFixtureState& Head = Frame.Fixtures[Id];
			const double Output = RigLights::Output(Head);

			// A head the first look leaves dark stays so, and the performer's keep to him.
			if (Output > 0.0 && Output < StruckLevel && !LightsThePerformer(RigLayout::Fixtures()[Id]))
			{
				Head.Dimmer = RigLights::DimmerFor(FMath::Lerp(Output, StruckLevel, Struck));
			}
		}

		const double LineLevel = StruckLine * FMath::Square(1.0 - FMath::Min(Beat / LineRingBeats, 1.0));

		for (FPixelTubeState& Tube : Frame.PixelTubes)
		{
			if (LineLevel > Tube.Level)
			{
				Tube.Source = EPixelLineSource::Plain;
				Tube.Level = LineLevel;
			}
		}
	}
}
