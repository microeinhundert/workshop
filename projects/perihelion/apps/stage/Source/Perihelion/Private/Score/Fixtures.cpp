#include "Score.h"

#include "FixtureAim.h"
#include "FixtureColor.h"
#include "RigLights.h"
#include "Score/AudienceLight.h"
#include "Score/BeamLook.h"
#include "Score/Envelope.h"
#include "Score/JetLight.h"
#include "Score/KeyLight.h"
#include "Score/Phrasing.h"
#include "Score/ScoreSteps.h"
#include "Score/Wheels.h"

namespace Perihelion::Score
{
	namespace
	{
		using FixtureAim::FPanTilt;

		/**
		 * The level every second head of the gap columns strikes to at a hit, 0 to 1 of full output: five times its
		 * rest. Brighter, broader or closer together the beams would fill the haze until none stood out in it.
		 */
		constexpr double HitLevel = 0.4;

		/**
		 * The radius of the spot those heads open to, metres at 40 m: hardly wider than at rest.
		 */
		constexpr double HitSpread = 1.2;

		/**
		 * The first act of the finale.
		 */
		constexpr int32 FinaleAct = 4;

		/**
		 * The radius of the spot a head lights its jet's plume with, metres at the plume: the width of the plume's
		 * head.
		 */
		constexpr double JetSpread = 1.3;

		/**
		 * The radius of the pool a head washes the audience in, metres at its throw: from one batten to the next.
		 */
		constexpr double AudienceSpread = 8.0;

		/**
		 * The distance that pool is measured at, metres: from a batten down to the heads of the crowd at the wash's
		 * slant.
		 */
		constexpr double AudienceThrow = 19.0;

		/**
		 * The beat of a cue the gap columns start turning on the audience, once the cue has taken their light.
		 */
		constexpr double ColumnTurnStart = 1.35;

		/**
		 * The beat of a cue the gap columns have turned by.
		 */
		constexpr double ColumnTurnEnd = 7.0;

		/**
		 * A position part of the way from one to another, moved on pan and tilt as a desk fades a position: each motor
		 * goes straight to its mark, where a beam swung along the straight line between the two would spin the yoke as
		 * it passes near its axis.
		 */
		FPanTilt Between(const FPanTilt& From, const FPanTilt& To, const double Share)
		{
			return FPanTilt{.Pan = FMath::Lerp(From.Pan, To.Pan, Share), .Tilt = FMath::Lerp(From.Tilt, To.Tilt, Share)};
		}

		/**
		 * A look part of the way from one act's to the next's, but for its focus, which moves on pan and tilt.
		 */
		FBeamLook Crossed(const FBeamLook& From, const FBeamLook& To, const double Share)
		{
			FBeamLook Look = To;
			Look.Level = FMath::Lerp(From.Level, To.Level, Share);
			// The act's last cue is the act's to the end: a head it leaves out would flash up in it as the next act
			// came in, so a share eases out with the act but comes in only once it has gone.
			Look.CueShare = Share < 1.0 ? FMath::Min(From.CueShare, FMath::Lerp(From.CueShare, To.CueShare, Share)) : To.CueShare;
			Look.Color = FMath::Lerp(From.Color, To.Color, static_cast<float>(Share));
			Look.Spread = FMath::Lerp(From.Spread, To.Spread, Share);
			Look.Throw = FMath::Lerp(From.Throw, To.Throw, Share);

			return Look;
		}
	}

	FVector PlanPositionOf(const FRigFixture& Fixture, const FTrussState* const Carrier)
	{
		if (Fixture.Carrier == ECarrier::Fixed || Carrier == nullptr)
		{
			return Fixture.PlanPosition;
		}

		return RigLayout::CarrierTransform(Fixture.Carrier, Fixture.CarrierIndex, *Carrier).TransformPosition(Fixture.Position);
	}

	double DimmerFor(const double Level, const FLinearColor& Color)
	{
		const double Brightness = FMath::Min(static_cast<double>(FMath::Max3(Color.R, Color.G, Color.B)), 1.0);

		// Clamped after the brightness: before it, a head asked past full would stand below full in most colours.
		return RigLights::DimmerFor(Level * Brightness);
	}

	FFixtureState FixtureAt(const FShowState& State, const FRigFixture& Fixture, const FTrussState* const Carrier, const TOptional<int32> WaitingGobo)
	{
		checkf(Fixture.Carrier == ECarrier::Fixed || Carrier != nullptr, TEXT("A head on a rail or flown batten needs its carrier's state."));

		const FCueState& Cue = State.Cue;
		const FCueTiming Timing = CueTimingOf(State);
		const FActChange Change = ActChangeOf(State);
		const double CarrierTilt = Carrier != nullptr ? Carrier->Tilt : 0.0;
		const double Travel = Carrier != nullptr ? Carrier->Travel : 0.0;
		const FVector PlanPosition = PlanPositionOf(Fixture, Carrier);

		if (LightsThePerformer(Fixture))
		{
			return KeyLightAt(State, Fixture, PlanPosition, CarrierTilt);
		}

		// The act's look, on its way from the act before where the score crosses between two.
		const FBeamLook Entering = ActLook(State, Change.Entering, Fixture, Travel);

		/**
		 * The pan and tilt that point the head along a focus. A head keeps one home through every act and cue, so its
		 * positions blend on the pan it is asked for.
		 */
		const auto PositionOf = [&Fixture, CarrierTilt, PanHome = Entering.PanHome](const FVector& Focus) {
			return FixtureAim::PanTiltFor(Fixture.Mounting, CarrierTilt, Focus, PanHome);
		};
		FBeamLook Look = Entering;
		FPanTilt Aim = PositionOf(Entering.Focus);

		if (Change.Leaving != Change.Entering)
		{
			const FBeamLook Leaving = ActLook(State, Change.Leaving, Fixture, Travel);
			Look = Crossed(Leaving, Entering, Change.Light);

			// Into the finale the columns turn from the audience to the booth, across the watchers: lit on the way,
			// they would sweep through the eyes of the hall.
			if (Fixture.Group == EFixtureGroup::GapColumns && Change.Leaving < FinaleAct && Change.Entering >= FinaleAct)
			{
				Look.Level = Leaving.Level * (1.0 - Change.Light) + Entering.Level * Envelope::SoftFade(Change.Aim, 0.9, 1.0);
			}
			Aim = Between(PositionOf(Leaving.Focus), Aim, Change.Aim);
		}

		// Its position: easing out of the last cue's, onto the look's, and into this cue's. The last cue's movement
		// runs on, so nothing stops short.
		const FCueShape Shape = CueShapeOf(Cue.Cue.Focus, Cue.Beat, Fixture, PlanPosition, Look.Level);

		if (Timing.LastAim > 0.0)
		{
			if (const FCueShape Last = CueShapeOf(Timing.Last, Cue.Beat + BeatsPerPhrase, Fixture, PlanPosition, Look.Level); Last.Focus.IsSet())
			{
				Aim = Between(Aim, PositionOf(*Last.Focus), Timing.LastAim);
			}
		}

		const bool bIsTaken = IsTaken(Cue.Cue.Focus, Fixture.Group);

		if (Shape.Focus.IsSet())
		{
			Aim = Between(Aim, PositionOf(*Shape.Focus), bIsTaken ? Timing.Aim : Timing.Aim * Envelope::SoftFade(Cue.Beat, ColumnTurnStart, ColumnTurnEnd));
		}

		// Its light: the look's, dark while a head this cue or the next one takes finds its mark, then the cue's.
		const double Standby = FMath::Max(bIsTaken ? Timing.Standby : 0.0, IsTaken(Timing.Next, Fixture.Group) ? Timing.NextStandby : 0.0);
		Look.Level = FMath::Lerp(Look.Level * (1.0 - Standby), Shape.Level * Look.CueShare, bIsTaken ? Cue.Level : FMath::Max(Cue.Level, Timing.Clear)) * BreathBeforeDrop(State.Clock.Beat);
		Look.Spread = FMath::Lerp(Look.Spread, Shape.Spread.Get(Look.Spread), Cue.Level);
		// The stage takes most of the gel, the flown banks about half.
		Look.Color = FMath::Lerp(Look.Color, Cue.Cue.Gel, static_cast<float>(Cue.Level * (RigLayout::FlownBank(Fixture.Group).IsSet() ? 0.55 : 0.83)));

		if (Fixture.Group == EFixtureGroup::GapColumns && FMath::RoundToInt32(Fixture.Cell) % 2 == 0)
		{
			const double Hit = HitAt(State.Clock.Beat);
			Look.Level = FMath::Lerp(Look.Level, HitLevel, Hit);
			Look.Spread = FMath::Lerp(Look.Spread, HitSpread, Hit);
		}

		// The heads that light the jets are given to them over the finale, out of its looks and cues.
		if (const FJetLight Jet = JetLightAt(State, Fixture); Jet.Share > 0.0)
		{
			const FVector ToPlume = Jet.Middle - PlanPosition;
			Aim = Between(Aim, PositionOf(ToPlume), Jet.Share);
			Look.Level = FMath::Lerp(Look.Level, Jet.Level, Jet.Share);
			Look.Spread = FMath::Lerp(Look.Spread, JetSpread, Jet.Share);
			Look.Throw = FMath::Lerp(Look.Throw, ToPlume.Size(), Jet.Share);
		}

		// The flown heads that light the audience leave their looks for it.
		const FAudienceLight Audience = AudienceLightAt(State, Fixture);

		if (Audience.Away > 0.0)
		{
			Aim = Between(Aim, PositionOf(AudienceFocus(Fixture)), Audience.Aim);
			Look.Level = FMath::Lerp(Look.Level, Audience.Level, Audience.Away);
			Look.Spread = FMath::Lerp(Look.Spread, AudienceSpread, Audience.Aim);
			Look.Throw = FMath::Lerp(Look.Throw, AudienceThrow, Audience.Aim);
		}

		const FixtureColor::FFilters Flags = FixtureColor::FiltersFor(Look.Color, Personalities::Profile);

		const FWheels Wheels = WheelsAt(State.Clock.Beat, Fixture, WaitingGobo);

		FFixtureState Channels;
		Channels.Pan = Aim.Pan;
		Channels.Tilt = Aim.Tilt;
		Channels.Dimmer = DimmerFor(Look.Level * Wheels.Gain, Look.Color);
		Channels.Cyan = Flags.Cyan;
		Channels.Magenta = Flags.Magenta;
		Channels.Yellow = Flags.Yellow;
		Channels.Zoom = FMath::Max(FMath::RadiansToDegrees(2.0 * FMath::Atan(FMath::Max(Look.Spread - LensRadius, 0.0) / Look.Throw)), Wheels.LeastZoom);
		Channels.FocusDistance = Look.Throw;
		Channels.RotatingGobo = Wheels.Gobo;
		Channels.RotatingGoboAngle = Wheels.GoboAngle;
		Channels.Prism = Wheels.Prism;
		Channels.PrismAngle = Wheels.PrismAngle;
		Channels.HeavyFrost = FMath::Max(Wheels.Frost, Audience.Aim);

		return Channels;
	}
}
