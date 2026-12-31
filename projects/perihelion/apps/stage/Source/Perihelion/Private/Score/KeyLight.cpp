#include "Score/KeyLight.h"

#include "FixtureAim.h"
#include "FixtureColor.h"
#include "FixturePersonality.h"
#include "PropsLayout.h"
#include "RigLights.h"
#include "Score.h"
#include "Score/Phrasing.h"

namespace Perihelion::Score
{
	namespace
	{
		/**
		 * How an act lights the performer.
		 */
		struct FKeyLook
		{
			/**
			 * The light on his face, turned to the audience, of the key and the fill together, lux.
			 */
			double Lux = 0.0;

			/**
			 * The fill's share of it, 0 to 1.
			 */
			double Fill = 0.0;

			/**
			 * The colour temperature of both, kelvin.
			 */
			double Kelvin = 0.0;
		};

		/**
		 * The acts' looks: warm against the opening's blue and the build's red, a third of the light, cooler and all
		 * but from one side in the breakdown, full and neutral in the drop's amber, and none in the finale.
		 */
		constexpr FKeyLook Looks[ActCount] = {
			{.Lux = 300.0, .Fill = 0.33, .Kelvin = 4200.0},
			{.Lux = 130.0, .Fill = 0.17, .Kelvin = 5600.0},
			{.Lux = 300.0, .Fill = 0.33, .Kelvin = 4200.0},
			{.Lux = 430.0, .Fill = 0.33, .Kelvin = 5000.0},
			{.Lux = 0.0, .Fill = 0.33, .Kelvin = 5000.0},
			{.Lux = 0.0, .Fill = 0.33, .Kelvin = 4200.0},
		};

		/**
		 * The look of a loaded Score, the first act's: warm skin before whatever its Clips show.
		 */
		constexpr FKeyLook SteadyLook = Looks[0];

		/**
		 * A head's place on the flown battens.
		 */
		struct FPlace
		{
			/**
			 * The batten, counted from the front bank's inner left one.
			 */
			int32 Batten = 0;

			/**
			 * The place along it, counted from its middle.
			 */
			double Cell = 0.0;

			/**
			 * Whether a head hangs there.
			 */
			bool Holds(const FRigFixture& Fixture) const
			{
				return Fixture.Carrier == FCarrier{ECarrierKind::FlownBatten, Batten} && Fixture.Cell == Cell;
			}
		};

		/**
		 * The key's place: the outer end of the front bank's inner
		 * right batten, 8.8 m out, on the side the deck's camera sees.
		 */
		constexpr FPlace KeyPlace{.Batten = 1, .Cell = 3.5};

		/**
		 * The fill's place: next to the outer end of its inner left batten, 7.7 m out. Neither is one of the heads that
		 * light the audience (`AudienceLight.h`), which take every second one from the outer left end.
		 */
		constexpr FPlace FillPlace{.Batten = 0, .Cell = -2.5};

		/**
		 * How far under the middle of his head the light's middle lies, metres.
		 */
		constexpr double AimDrop = 0.15;

		/**
		 * Half the height the blades leave of it, metres at the performer: from a hand
		 * over his head to the decks under his hands, and off the booth's screens.
		 */
		constexpr double HalfHeight = 0.6;

		/**
		 * Half the width they leave, metres at the performer: his shoulders and the reach of his elbows.
		 */
		constexpr double HalfWidth = 0.55;

		/**
		 * The radius of the gate's image, metres at the performer: the cut's corners lie in its even light.
		 */
		constexpr double GateRadius = 1.03;

		/**
		 * How far in the colour correction goes for a colour temperature, kelvin, 0 to 1: its share of the way from the
		 * source's white to the warmest the head reaches in mireds, the scale a filter shifts any white evenly on.
		 */
		double CorrectionFor(const double Kelvin)
		{
			const FFixturePersonality& Head = Personalities::Profile;

			return FMath::Clamp((1.0 / Kelvin - 1.0 / Head.SourceKelvin) / (1.0 / Head.WarmestKelvin - 1.0 / Head.SourceKelvin), 0.0, 1.0);
		}

		/**
		 * How far a blade goes in to leave so much of the image on its side of the middle, metres at the performer, 0
		 * to 1: it closes the gate from its edge, at 0, to the far one, at 1.
		 */
		double InsertionFor(const double Left)
		{
			return (1.0 - Left / GateRadius) / 2.0;
		}

		/**
		 * The share of a look's light on his face that a head of the two gives, lux.
		 */
		double LuxOf(const FKeyLook& Look, const FRigFixture& Fixture)
		{
			return Look.Lux * (KeyPlace.Holds(Fixture) ? 1.0 - Look.Fill : Look.Fill);
		}

		/**
		 * The channels of a head that gives his face so much light, lux, of a colour temperature, kelvin.
		 */
		FFixtureState Lit(const double Lux, const double Kelvin, const FRigFixture& Fixture, const FVector& PlanPosition, const double CarrierTilt)
		{
			const FVector ToPerformer = PropsLayout::PerformerHead() - FVector(0.0, AimDrop, 0.0) - PlanPosition;
			const double Distance = ToPerformer.Size() - RigLights::LensDistance;
			const FixtureAim::FPanTilt Aim = FixtureAim::PanTiltFor(Fixture.Mounting, CarrierTilt, ToPerformer);

			FFixtureState Channels;
			Channels.Pan = Aim.Pan;
			Channels.Tilt = Aim.Tilt;
			Channels.Cto = CorrectionFor(Kelvin);
			Channels.Zoom = FMath::RadiansToDegrees(2.0 * FMath::Atan(GateRadius / Distance));
			Channels.FocusDistance = Distance;
			Channels.Framing[0].Insertion = Channels.Framing[2].Insertion = InsertionFor(HalfHeight);
			Channels.Framing[1].Insertion = Channels.Framing[3].Insertion = InsertionFor(HalfWidth);

			// What his face takes in falls with the square of the distance and by the slant it falls at.
			const double Slant = -ToPerformer.Z / ToPerformer.Size();
			const double Candelas = Lux * FMath::Square(Distance) / Slant;
			const double Full = RigLights::FullCandelas(Channels.Zoom) * FixtureColor::OutputOf({.Cto = Channels.Cto}, Personalities::Profile);
			Channels.Dimmer = RigLights::DimmerFor(Candelas / Full);

			return Channels;
		}
	}

	bool LightsThePerformer(const FRigFixture& Fixture)
	{
		return KeyPlace.Holds(Fixture) || FillPlace.Holds(Fixture);
	}

	FFixtureState KeyLightAt(const FShowState& State, const FRigFixture& Fixture, const FVector& PlanPosition, const double CarrierTilt)
	{
		const FActChange Change = ActChangeOf(State);
		const FKeyLook& Leaving = Looks[Change.Leaving];
		const FKeyLook& Entering = Looks[Change.Entering];

		return Lit(FMath::Lerp(LuxOf(Leaving, Fixture), LuxOf(Entering, Fixture), Change.Light), FMath::Lerp(Leaving.Kelvin, Entering.Kelvin, Change.Light), Fixture, PlanPosition, CarrierTilt);
	}

	FFixtureState SteadyKeyLightAt(const FRigFixture& Fixture, const FVector& PlanPosition, const double CarrierTilt)
	{
		return Lit(LuxOf(SteadyLook, Fixture), SteadyLook.Kelvin, Fixture, PlanPosition, CarrierTilt);
	}
}
