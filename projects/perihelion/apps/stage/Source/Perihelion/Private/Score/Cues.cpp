#include "Score.h"

#include "Score/BeamLook.h"
#include "Score/Envelope.h"

namespace Perihelion::Score
{
	namespace
	{
		/** How a cue reshapes one head: the intensity it multiplies by at full, the spot radius it opens or closes to, and where it refocuses the head, if it does. */
		struct FCueShape
		{
			double Gain = 0.14;
			double Spread = 1.1;
			TOptional<FVector> Focus;
		};

		/** The point the Iris cue closes on, metres: over the pit, circling 6 m toward the audience and back. */
		FVector IrisPoint(const double Swing)
		{
			return FVector(0.0, 9.0, 8.0 + 6.0 * FMath::Cos(Swing));
		}

		FCueShape ShapeFor(const FCueState& Cue, const FRigFixture& Fixture, const FVector& PlanPosition)
		{
			const double X = Fixture.PlanPosition.X;
			const double Distance = FMath::Abs(X);
			const double Side = FMath::Sign(X);
			const TOptional<int32> Bank = RigLayout::FlownBank(Fixture.Group);
			const bool bIsOnStage = !Bank.IsSet();
			const bool bIsFloorRow = Fixture.Group == EFixtureGroup::Apron || Fixture.Group == EFixtureGroup::BackRow;
			const double Down = bIsFloorRow ? 1.0 : -1.0;
			const double Row = Bank.IsSet() ? *Bank : static_cast<int32>(Fixture.Group) * 0.5;
			// The cue's movement: one turn over its eight beats.
			const double Swing = Cue.Beat * UE_DOUBLE_TWO_PI / 8.0;

			FCueShape Shape;

			switch (Cue.Cue.Focus)
			{
				case ECueFocus::Open:
					Shape.Gain = bIsOnStage ? 0.19 + 2.6 * FMath::Exp(-0.062 * FMath::Square(Distance - 3.0 * Cue.Beat)) : 0.28;
					if (bIsOnStage)
					{
						Shape.Focus = FVector(X * 0.056, Down, 0.43);
					}
					break;

				case ECueFocus::Cross:
					Shape.Gain = bIsOnStage ? 1.54 : 0.23;
					Shape.Spread = 0.74;
					if (bIsOnStage)
					{
						Shape.Focus = FVector(-Side * (0.55 + 0.45 * FMath::Sin(Swing)) - 0.025 * X, Down * 0.71, 0.81);
					}
					break;

				case ECueFocus::Halo:
					Shape.Gain = bIsOnStage ? (Fixture.Group == EFixtureGroup::Rails ? 1.2 : 0.04) : 0.23 + 2.7 * FMath::Pow(Envelope::Crest(Distance * 0.33 - Swing), 5.0);
					Shape.Spread = bIsOnStage ? 3.7 : 2.9;
					break;

				case ECueFocus::Relay:
					Shape.Gain = bIsOnStage ? 0.2 : 0.12 + 3.45 * FMath::Pow(Envelope::Crest(Row * UE_DOUBLE_HALF_PI - Cue.Beat * UE_DOUBLE_HALF_PI), 3.0);
					Shape.Spread = 2.3;
					break;

				case ECueFocus::Blade:
					Shape.Gain = bIsOnStage ? 1.44 + 0.79 * FMath::Sin(Swing * 2.0 + Side * UE_DOUBLE_HALF_PI) : 0.11;
					Shape.Spread = 0.62;
					if (bIsOnStage)
					{
						Shape.Focus = FVector(0.82 * FMath::Sin(Swing * 2.0), Down, 0.3);
					}
					break;

				case ECueFocus::Iris:
					Shape.Gain = bIsOnStage ? 1.82 : 0.42;
					Shape.Spread = 0.83;
					if (bIsOnStage)
					{
						Shape.Focus = IrisPoint(Swing) - PlanPosition;
					}
					break;
			}

			return Shape;
		}
	}

	FBeamLook WithAnswerCue(const FBeamLook& Look, const FShowState& State, const FRigFixture& Fixture, const FVector& PlanPosition)
	{
		const FCueState& Cue = State.Cue;

		if (Cue.Level <= 0.0)
		{
			return Look;
		}

		const FCueShape Shape = ShapeFor(Cue, Fixture, PlanPosition);
		const bool bIsOnStage = !RigLayout::FlownBank(Fixture.Group).IsSet();

		FBeamLook Cued = Look;
		Cued.Intensity *= 1.0 + Cue.Level * (Shape.Gain - 1.0);
		Cued.Spread = FMath::Lerp(Look.Spread, Shape.Spread, Cue.Level);
		// The stage takes most of the gel, the flown banks about half.
		Cued.Color = FMath::Lerp(Look.Color, Cue.Cue.Gel, static_cast<float>(Cue.Level * (bIsOnStage ? 0.83 : 0.55)));

		if (Shape.Focus.IsSet())
		{
			Cued.Focus = FMath::Lerp(Look.Focus, Shape.Focus->GetSafeNormal(), Cue.Level).GetSafeNormal();
		}

		return Cued;
	}
}
