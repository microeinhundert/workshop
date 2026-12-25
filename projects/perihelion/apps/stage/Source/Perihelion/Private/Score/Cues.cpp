#include "Score.h"

#include "Score/BeamLook.h"
#include "Score/Envelope.h"

namespace Perihelion::Score
{
	namespace
	{
		/**
		 * The beats a cue plays, over which its movement turns once.
		 */
		constexpr double CueBeats = BeatsPerPhrase / 2.0;

		/**
		 * The point the Iris cue closes on, metres: 9 m over the pit, circling 4 m toward the audience and back, never
		 * straight under a rail, where a hung head would have to spin about its axis.
		 */
		FVector IrisPoint(const double Swing)
		{
			return FVector(0.0, 9.0, 11.0 + 4.0 * FMath::Cos(Swing));
		}

		/**
		 * How much of its look's level a group the cue does not take keeps under it, 0 to 1. One row carries on below
		 * each cue and the rest of the rig goes out, so the cue is drawn on black; the iris is drawn alone.
		 */
		double KeptShare(const ECueFocus Focus, const EFixtureGroup Group)
		{
			switch (Focus)
			{
				case ECueFocus::Open:
					return Group == EFixtureGroup::Rails ? 0.6 : 0.0;

				case ECueFocus::Cross:
					return Group == EFixtureGroup::Apron ? 0.6 : 0.0;

				case ECueFocus::Halo:
				case ECueFocus::Relay:
					return Group == EFixtureGroup::GapColumns ? 0.5 : 0.0;

				case ECueFocus::Blade:
					return Group == EFixtureGroup::GapColumns ? 0.6 : 0.0;

				case ECueFocus::Iris:
					return 0.0;
			}

			return 0.0;
		}
	}

	bool IsTaken(const ECueFocus Focus, const EFixtureGroup Group)
	{
		switch (Focus)
		{
			case ECueFocus::Open:
				return Group == EFixtureGroup::Apron || Group == EFixtureGroup::BackRow;

			case ECueFocus::Cross:
				return Group == EFixtureGroup::RearTruss || Group == EFixtureGroup::Ladders;

			case ECueFocus::Halo:
			case ECueFocus::Relay:
				return false;

			case ECueFocus::Blade:
				return Group == EFixtureGroup::Apron || Group == EFixtureGroup::RearTruss;

			case ECueFocus::Iris:
				return Group == EFixtureGroup::Rails || Group == EFixtureGroup::Ladders || Group == EFixtureGroup::BackRow;
		}

		return false;
	}

	FCueShape CueShapeOf(const ECueFocus Focus, const double CueBeat, const FRigFixture& Fixture, const FVector& PlanPosition, const double LookLevel)
	{
		const double X = Fixture.PlanPosition.X;
		const double Distance = FMath::Abs(X);
		const double Side = FMath::Sign(X);
		const TOptional<int32> Bank = RigLayout::FlownBank(Fixture.Group);
		const double Up = Fixture.Mounting == EMounting::Upright ? 1.0 : -1.0;
		const double Swing = Envelope::TurnAt(CueBeat, CueBeats);
		const bool bIsTaken = IsTaken(Focus, Fixture.Group);
		const FCueShape Kept{.Level = LookLevel * KeptShare(Focus, Fixture.Group), .Spread = {}, .Focus = {}};

		switch (Focus)
		{
			case ECueFocus::Open:
				// The floor's heads open from the centre out, eight metres a beat, each over two beats, and stand.
				return bIsTaken ? FCueShape{.Level = 0.22 * Envelope::SoftFade(CueBeat - Distance / 8.0, 0.0, 2.0), .Spread = 1.1, .Focus = FVector(X * 0.056, Up, 0.43)} : Kept;

			case ECueFocus::Cross:
				return bIsTaken ? FCueShape{.Level = Fixture.Group == EFixtureGroup::RearTruss ? 0.18 : 0.08, .Spread = 0.74, .Focus = FVector(-Side * (0.55 + 0.35 * FMath::Sin(Swing)) - 0.025 * X, 0.71 * Up, 0.81)} : Kept;

			case ECueFocus::Halo:
				if (Bank.IsSet())
				{
					return FCueShape{.Level = 0.05 * FMath::Cube(Envelope::Crest(Distance * 0.2 - Swing)), .Spread = 2.9, .Focus = {}};
				}

				// The rails' centre washes swell and open under the ring the flown banks draw.
				return Fixture.Group == EFixtureGroup::Rails && Fixture.Cell == 0.0 ? FCueShape{.Level = LookLevel * 1.35, .Spread = 5.8, .Focus = {}} : Kept;

			case ECueFocus::Relay:
				return Bank.IsSet() ? FCueShape{.Level = 0.075 * FMath::Square(Envelope::Crest(*Bank * UE_DOUBLE_HALF_PI - Swing)), .Spread = 2.3, .Focus = {}} : Kept;

			case ECueFocus::Blade:
				// One cut across the stage from house left to house right, at rest at both ends.
				return bIsTaken ? FCueShape{.Level = Fixture.Group == EFixtureGroup::Apron ? 0.27 : 0.21, .Spread = 0.55, .Focus = FVector(-0.62 * FMath::Cos(UE_DOUBLE_PI * FMath::Clamp(CueBeat / CueBeats, 0.0, 1.0)), Up, 0.8)} : Kept;

			case ECueFocus::Iris:
				if (Fixture.Group == EFixtureGroup::GapColumns)
				{
					// The columns go out and turn on the audience in black, ready to strike on the next phrase's first
					// beat.
					return FCueShape{.Level = 0.0, .Spread = {}, .Focus = FanOverAudience(Fixture)};
				}

				return bIsTaken ? FCueShape{.Level = 0.2, .Spread = 0.83, .Focus = IrisPoint(Swing) - PlanPosition} : Kept;
		}

		return Kept;
	}
}
