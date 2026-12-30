#include "Score/Eclipse.h"

#include "Backdrop.h"
#include "Score/Envelope.h"
#include "Score/Opening.h"

namespace Perihelion::Eclipse
{
	namespace
	{
		/**
		 * The star's radius as the point of light the opening begins with.
		 */
		constexpr double PointRadius = 0.03;

		/**
		 * How much larger the body is than the star it hides, as both are seen.
		 */
		constexpr double BodyRatio = 1.03;

		/**
		 * The body's radius as it comes to stand before the star, before the ring grows to the name.
		 */
		constexpr double ArrivedRadius = 0.86;

		/**
		 * How far away the body is as it passes, a share of its distance as it
		 * stands before the star: ten times as near, it is ten times as large.
		 */
		constexpr double PassingDistance = 0.1;

		/**
		 * The way the star comes free of the body, radians from level: up and to the right.
		 */
		constexpr double FreedAngle = 0.7;

		/**
		 * The beat the hidden star begins to come free on, a bead of light at the ring.
		 */
		constexpr double BeadBeat = 45.0;

		/**
		 * How far the body has moved off by the dark, a share of the star's radius.
		 */
		constexpr double BeadWay = 0.095;

		/**
		 * How far the front stands out from the star as the hit falls: at the ring.
		 */
		constexpr double FrontStart = 1.0;

		/**
		 * How much of a pulse is left at a moment after its stroke,
		 * in the heart's own cycle: up at once, gone in a fifth.
		 */
		double StrokeAt(const double Since)
		{
			return Since < 0.0 ? 0.0 : 1.6 * FMath::Exp(-5.0 * Since) * (1.0 - FMath::Exp(-30.0 * Since));
		}

		/**
		 * How many beats lie between one pair of the heart's strokes and the next.
		 */
		constexpr double PairBeats = 2.0;

		/**
		 * How many beats after the first stroke of a pair the second falls.
		 */
		constexpr double SecondStrokeBeats = 0.45;

		/**
		 * How strong the second is, a share of the first.
		 */
		constexpr double SecondStrokeStrength = 0.6;

		/**
		 * The beat the light no longer beats from.
		 */
		constexpr double StillBeat = Opening::FallBeat + 3.0;

		/**
		 * The point's pulse at a beat, 0 to 1: the heart's two strokes.
		 */
		double PulseAt(const double Beat)
		{
			const double Since = PairBeats * FMath::Frac(Beat / PairBeats);

			return StrokeAt(Since) + SecondStrokeStrength * StrokeAt(Since - SecondStrokeBeats);
		}

		/**
		 * How much of the pulse the light keeps at a beat, 1 to 0: less and less as the fall begins.
		 */
		double BeatingAt(const double Beat)
		{
			return 1.0 - Envelope::Fade(Beat, Opening::FallBeat - 1.0, StillBeat);
		}

		/**
		 * The star's radius at a beat: a point that beats, a globe that comes nearer ever faster and eases to a stop,
		 * the hidden star the name's ring stands round, and the freed one that swells.
		 */
		double StarAt(const double Beat, const double Ring)
		{
			constexpr double Arrived = ArrivedRadius / BodyRatio;
			const double Fallen = 1.0 - FMath::Pow(1.0 - Envelope::SoftFade(Beat, 1.0, Opening::DiscBeat + 2.0), 1.35);
			const double Beating = 1.0 + 0.8 * PulseAt(Beat) * BeatingAt(Beat);
			const double Falling = Beating * PointRadius * FMath::Pow(Arrived / PointRadius, Fallen);
			const double Held = FMath::Lerp(Falling, Ring / BodyRatio, Envelope::SoftFade(Beat, Opening::TotalityBeat + 2.0, Opening::NameBeat + 1.0));
			const double Freed = 0.4 * (1.0 - FMath::Exp(-1.2 * FMath::Max(Beat - Opening::Beats, 0.0)));

			return Held * (1.0 + 0.03 * Envelope::SoftFade(Beat, Opening::NameBeat + 4.0, Opening::BlackBeat) + Freed);
		}

		/**
		 * Puts the body where it is before the star is hidden: it comes over the audience from the right, so near that
		 * its limb spans the hall, sinks away to the left and moves in before the star.
		 */
		void PlacePassing(FMoment& Moment, const double Beat)
		{
			const double Distance = FMath::Lerp(PassingDistance, 1.0, Envelope::SoftFade(Beat, Opening::FallBeat + 2.0, Opening::DiscBeat));
			const double Near = FMath::Lerp(1.5, 1.19, Envelope::SoftFade(Beat, Opening::FallBeat - 2.0, 11.0));
			const double Aside = FMath::Lerp(Near, 1.95, Envelope::SoftFade(Beat, 11.0, 20.0));
			const double Side = FMath::Max(Aside * (1.0 - Envelope::SoftFade(Beat, 18.0, Opening::TotalityBeat + 0.5)), 0.012);
			const double Over = FMath::DegreesToRadians(FMath::Lerp(28.0, 165.0, Envelope::SoftFade(Beat, 3.0, 20.0)));
			const double Angle = FMath::Lerp(Over, UE_DOUBLE_PI + FreedAngle, Envelope::SoftFade(Beat, 20.0, Opening::TotalityBeat));
			Moment.BodyRadius = ArrivedRadius / Distance;
			Moment.Body = Side * Moment.BodyRadius * FVector2D(FMath::Cos(Angle), FMath::Sin(Angle));
		}
	}

	TArray<FStroke> Strokes()
	{
		TArray<FStroke> All;
		const int32 Pairs = FMath::CeilToInt32(StillBeat / PairBeats);

		for (int32 Pair = 0; Pair < Pairs; ++Pair)
		{
			const double First = Pair * PairBeats;
			const double Second = First + SecondStrokeBeats;
			All.Add({.Beat = First, .Strength = BeatingAt(First)});
			All.Add({.Beat = Second, .Strength = SecondStrokeStrength * BeatingAt(Second)});
		}

		return All;
	}

	FMoment At(const double Beat, const double Ring)
	{
		FMoment Moment{.StarRadius = StarAt(Beat, Ring)};

		if (Beat < Opening::TotalityBeat)
		{
			PlacePassing(Moment, Beat);

			return Moment;
		}

		const double Since = Beat - Opening::Beats;
		const double Settling = 0.012 * (1.0 - Envelope::Fade(Beat, Opening::TotalityBeat, Opening::TotalityBeat + 4.0));
		const double Bead = BeadWay * FMath::Pow(FMath::Clamp((Beat - BeadBeat) / (Opening::BlackBeat - BeadBeat), 0.0, 1.0), 1.2);
		const double Off = Since < 0.0 ? Settling + Bead : 0.35 + 2.6 * FMath::Pow(Since, 1.2);
		// The star swells past the hit, and the body keeps the size it hid it with.
		const double Hiding = Since < 0.0 ? Moment.StarRadius : StarAt(Opening::Beats, Ring);
		Moment.BodyRadius = BodyRatio * Hiding;
		Moment.Body = -Off * Hiding * FVector2D(FMath::Cos(FreedAngle), FMath::Sin(FreedAngle));
		Moment.Front = Since < 0.0 ? 0.0 : FrontStart + Opening::FrontSpeed * Since / (0.5 * Backdrop::WallHeight);

		return Moment;
	}

	double LightAt(const double Beat)
	{
		const FMoment Moment = At(Beat, RingRadius);
		const double Shown = FMath::Clamp(0.5 * (Moment.Body.Size() + Moment.StarRadius - Moment.BodyRadius) / Moment.StarRadius, 0.0, 1.0);

		return FMath::Pow(Shown, 1.5) * FMath::Min(Moment.StarRadius * BodyRatio / ArrivedRadius, 1.0);
	}
}
