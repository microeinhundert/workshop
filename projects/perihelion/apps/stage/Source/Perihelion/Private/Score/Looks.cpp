#include "Score.h"

#include "FixtureAim.h"
#include "PropsLayout.h"
#include "Score/BeamLook.h"
#include "Score/Envelope.h"
#include "Score/ScoreColors.h"
#include "VenueLayout.h"

namespace Perihelion::Score
{
	namespace
	{
		/** What every row but the flown banks has in common: the act's level, breathing with the kick and with a wave that runs out along the row every four beats. */
		double RowBreath(const FShowClock& Clock, const double X)
		{
			const double ActLevel = Clock.Act == 1 ? 0.17 : 1.0;
			const double Wave = FMath::Pow(Envelope::Crest(FMath::Abs(X) * 0.56 - Clock.Beat * 1.57), 4.0);

			return ActLevel * (0.45 + 0.42 * Clock.Pulse + 0.7 * Wave);
		}

		/** Where the gap columns pin the performer: their head, over the booth's decks. */
		const FVector BoothPoint = PropsLayout::PerformerHead();

		/** The gap columns' intensity at a full hit in act 3, before the hand-off's accents scale it: enough to open every head to full under the hand-off's floor. */
		constexpr double HitIntensity = 8.0;

		/**
		 * The gap columns' look in acts 0 to 3, a wall of light behind the performer: act 0 opens each column's fan over the act, act 1 runs a slow crest up and down the columns, act 2 pins the
		 * booth with a chase running up and back down, and act 3 fans and chases and turns on the audience at every hit.
		 */
		FBeamLook ColumnLook(const FShowState& State, const FRigFixture& Fixture)
		{
			const FShowClock& Clock = State.Clock;
			const FVector& Position = Fixture.PlanPosition;
			const double Side = FMath::Sign(Position.X);
			const double Up = (Position.Y - VenueLayout::ScreenCentreHeight) / (Backdrop::WallHeight / 2.0);
			const double ActBeat = FMath::Fmod(Clock.Beat, static_cast<double>(BeatsPerAct));
			const double Breath = RowBreath(Clock, Position.X);
			// The chase that runs up the columns and back down every eight beats, each column a beat behind the one inside it.
			const double Gap = FMath::Abs(Position.X) / Backdrop::WingPitch;
			const double Climb = FMath::Pow(Envelope::Crest(Fixture.Cell * 0.42 - FMath::Abs(FMath::Fmod(Clock.Beat + Gap, 8.0) - 4.0) * 1.6), 3.0);

			switch (Clock.Act)
			{
				case 0:
				{
					const double Open = Envelope::SoftFade(ActBeat, 0.0, BeatsPerAct) * (0.8 + 0.2 * FMath::Sin(Clock.Beat * 0.393));
					return FBeamLook{FVector(Side * 0.12 * Open, 0.06 + 0.62 * Up * Open, 1.0).GetSafeNormal(), 0.3 * Breath, State.Palette.Primary, 1.3, 40.0};
				}

				case 1:
				{
					const double Crest = FMath::Pow(Envelope::Crest(Fixture.Cell * 0.5 - Clock.Beat * UE_DOUBLE_PI / 8.0), 4.0);
					return FBeamLook{FVector(-Side * 0.15, 0.35, 1.0).GetSafeNormal(), 0.05 + 0.24 * Crest, State.Palette.Secondary, 1.6, 40.0};
				}

				case 2:
					return FBeamLook{(BoothPoint - Position).GetSafeNormal(), (0.08 + 0.55 * Climb) * Breath, State.Palette.Primary, 0.9, (BoothPoint - Position).Size()};

				default:
				{
					const double Hit = FMath::Pow(Clock.Pulse, 3.0);
					const FVector Fan(Side * 0.3 * FMath::Sin(Clock.Beat * 0.393 + Gap), 0.45 * Up, 1.0);
					// Into the audience's eyes: a touch in toward the hall's centre and down from the heads' height.
					const FVector Audience(-Position.X * 0.01, -0.12, 1.0);
					return FBeamLook{FMath::Lerp(Fan.GetSafeNormal(), Audience.GetSafeNormal(), Hit).GetSafeNormal(), (0.12 + 0.3 * Climb) * Breath + HitIntensity * Hit, State.Palette.Secondary, 1.3 + 2.2 * Hit, 40.0};
				}
			}
		}

		/** The stage rows' look in acts 0 to 3: each group sweeps on its own figure in its colour. */
		FBeamLook StageLook(const FShowState& State, const FRigFixture& Fixture)
		{
			const FShowClock& Clock = State.Clock;
			const double X = Fixture.PlanPosition.X;
			const double Side = FMath::Sign(X);
			const double Cell = Fixture.Cell;
			// The sweep every row but the rails and ladders rides: a sine that runs out along the row, one cycle every 16 beats.
			const double Sweep = FMath::Sin(Clock.Beat * 0.393 + FMath::Abs(X) * 0.099);
			const double Breath = RowBreath(Clock, X);

			FBeamLook Look;

			switch (Fixture.Group)
			{
				case EFixtureGroup::Apron:
					// Up and out over the audience, fanning with the sweep.
					Look = FBeamLook{FVector(X * 0.032 + Side * 0.23 * Sweep, 1.0, 0.34 + 0.21 * Sweep), 0.5104 * Breath, State.Palette.Primary, 1.72, 32.0};
					break;

				case EFixtureGroup::RearTruss:
					// Down across the stage toward the audience, crossing the centre.
					Look = FBeamLook{FVector(-X * 0.026 + Side * 0.39 * Sweep, -0.62 + 0.15 * Sweep, 1.0), 0.2288 * Breath, State.Palette.Secondary, 1.82, 45.0};
					break;

				case EFixtureGroup::Rails:
					// Every rail swings its seven as one fan; its centre head is a wide wash onto the stage.
					if (Cell == 0.0)
					{
						const double Seconds = Clock.Seconds;
						const FLinearColor Color = Clock.Act <= 1 ? ScoreColors::FromHex(ScoreColors::WashViolet) : State.Palette.Primary;
						const FVector Focus(0.125 * FMath::Sin(Seconds * 0.71 + X * 0.17), -1.0, 0.035 + 0.052 * FMath::Cos(Seconds * 0.62));
						Look = FBeamLook{Focus, Clock.Act == 1 ? 1.25 : 0.84, Color, 5.1 + 0.73 * FMath::Cos(Seconds * 0.63), 23.0};
						break;
					}

					Look = FBeamLook{FVector(Side * 0.53 * FMath::Cos(Clock.Beat * 0.196) + Cell * 0.094, -0.29 + 0.09 * Sweep, 1.0), 0.2065 * Breath, State.Palette.Primary, 1.75, 39.0};
					break;

				case EFixtureGroup::Ladders:
					// Across the stage from the sides, the ladder fanning up and down every eight beats.
					Look = FBeamLook{FVector(-Side, 0.029 * (Cell - 6) + 0.32 * FMath::Sin(Clock.Beat * 0.393), 0.6), 0.07047 * Breath, State.Palette.Secondary, 1.44, 45.0};
					break;

				case EFixtureGroup::GapColumns:
					return ColumnLook(State, Fixture);

				case EFixtureGroup::BackRow:
					// Up behind the wall, rippling along the row.
					Look = FBeamLook{FVector(0.053 * Cell + 0.33 * FMath::Sin(Clock.Beat * 0.196 + Cell * 0.23), 0.83, 0.63 + 0.24 * Sweep), 0.5104 * Breath, State.Palette.Secondary, 1.75, 45.0};
					break;

				default:
					checkNoEntry();
			}

			Look.Focus = Look.Focus.GetSafeNormal();

			return Look;
		}

		/** The stage rows' look in acts 4 and 5: nearly dark, with a few heads picked out. */
		FBeamLook FinaleLook(const FShowState& State, const FRigFixture& Fixture, const FBeamLook& StageRows)
		{
			const int32 Cell = FMath::RoundToInt32(Fixture.Cell);
			FBeamLook Look = StageRows;
			Look.Intensity = 0.0;

			switch (Fixture.Group)
			{
				case EFixtureGroup::BackRow:
					// Every second head of the back row.
					if (Cell % 2 == 0)
					{
						Look.Intensity = 0.125;
						Look.Color = State.Palette.Primary;
						Look.Spread = 2.14;
					}
					break;

				case EFixtureGroup::Apron:
					// Every third head of the apron.
					if ((Cell % 3 + 3) % 3 == 1)
					{
						Look.Intensity = 0.29;
						Look.Color = State.Palette.Secondary;
						Look.Spread = 1.36;
					}
					break;

				case EFixtureGroup::Rails:
					// The rails' centre washes, in act 4 only.
					if (Cell == 0 && State.Clock.Act == 4)
					{
						Look.Intensity = 0.055;
						Look.Color = State.Palette.Primary;
						Look.Spread = 3.6;
					}
					break;

				case EFixtureGroup::GapColumns:
					// The heads in every fourth place of the gap columns, from the third up, hold the booth in a narrow beam.
					if (Cell % 4 == 2)
					{
						Look.Focus = (BoothPoint - Fixture.PlanPosition).GetSafeNormal();
						Look.Intensity = 0.2;
						Look.Color = State.Clock.Act == 4 ? State.Palette.Primary : State.Palette.Secondary;
						Look.Spread = 0.6;
						Look.Throw = (BoothPoint - Fixture.PlanPosition).Size();
					}
					break;

				case EFixtureGroup::RearTruss:
					// Every sixth head of the rear truss, straight down onto the stage.
					if (Cell % 6 == 0)
					{
						Look.Focus = FVector(-Fixture.PlanPosition.X * 0.012, -1.0, 0.49).GetSafeNormal();
						Look.Intensity = 0.064;
						Look.Color = State.Palette.Primary;
						Look.Spread = 2.2;
					}
					break;

				default:
					break;
			}

			return Look;
		}

		/** A flown bank's look: beams thrown out over the audience (the rear banks back toward the stage), or a wash down onto it in acts 1, 4 and 5, fanning up into the air as the batten travels down. */
		FBeamLook FlownLook(const FShowState& State, const FRigFixture& Fixture, const int32 Bank, const double Travel)
		{
			const FShowClock& Clock = State.Clock;
			const double X = Fixture.PlanPosition.X;
			const double Side = FMath::Sign(X);
			const double Cell = Fixture.Cell;
			const double Phase = Clock.Beat * UE_DOUBLE_TWO_PI / BeatsPerPhrase - Bank * UE_DOUBLE_HALF_PI;
			const double Swing = FMath::Cos(Phase);
			const double Chase = FMath::Pow(Envelope::Crest(FMath::Abs(X) * 0.36 - Clock.Beat * UE_DOUBLE_TWO_PI / 4.0 + Bank * UE_DOUBLE_HALF_PI), 5.0);
			const bool bIsWash = Clock.Act == 1 || Clock.Act >= 4;
			const bool bIsRearBank = Bank >= 2;
			const double Throw = bIsRearBank ? -1.0 : 1.0;
			const FLinearColor BankColor = Bank % 2 == 1 ? State.Palette.Primary : State.Palette.Secondary;

			FBeamLook Look;

			if (bIsWash)
			{
				Look.Focus = FVector(-X * 0.029 + Cell * 0.11, -1.0, Throw * (0.29 + 0.23 * Swing));
				Look.Throw = 25.0;
				Look.Spread = Clock.Act == 1 ? 4.7 : 3.3;
				Look.Intensity = (Clock.Act == 1 ? 0.15 : 0.102) * (0.52 + 0.48 * FMath::Cos(Phase * 0.5 + FMath::Abs(X) * 0.15));
				Look.Color = Clock.Act == 4 ? ScoreColors::FromHex(ScoreColors::WashViolet) : BankColor;
			}
			else
			{
				const double Fan = Clock.Act == 2 ? 0.07 : 0.19 + 0.09 * Swing;
				Look.Focus = FVector(-Side * (0.38 + 0.39 * Swing) + Cell * Fan, -0.39 - 0.16 * FMath::Sin(Phase + FMath::Abs(X) * 0.1), Throw);
				Look.Throw = 40.0;
				Look.Spread = Clock.Act == 2 ? 0.69 : 1.04 + 0.28 * Swing;
				Look.Intensity = (0.044 + 0.19 * Chase + 0.084 * Clock.Pulse) * (0.68 + 0.32 * FMath::Cos(Phase));
				Look.Color = BankColor;
			}

			if (bIsRearBank)
			{
				Look.Intensity *= 1.28;
				// Their beams swing to and fro across straight upstage, half a turn from where the heads face: a home to the side keeps a head from going the whole way round at each crossing.
				Look.PanHome = X < 0.0 ? -FixtureAim::FurthestPanHome : FixtureAim::FurthestPanHome;

				// The rear banks' centre pair drops a narrower beam straight under the batten.
				if (FMath::Abs(Cell) < 1.0)
				{
					Look.Focus = FVector(-X * 0.032 + Cell * 0.17, -1.0, Throw * (0.36 + 0.32 * Swing));
					Look.Spread = bIsWash ? 4.25 : 2.72;
					Look.Throw = 24.0;
					Look.Intensity = 0.069 + 0.12 * Chase + 0.031 * Clock.Pulse;
				}
			}

			Look.Focus = Look.Focus.GetSafeNormal();

			// Low over the audience, the fan opens up into the air instead of pooling at eye level.
			const double Lift = Envelope::Fade(Travel, 0.35, 0.92);

			if (Lift > 0.0)
			{
				const double Outward = 0.23 + 0.17 * FMath::Sin(Phase + FMath::Abs(X) * 0.06);
				const FVector Up = FVector(-Side * Outward + Cell * 0.21, 0.48 + 0.24 * FMath::Cos(Phase + Cell * 0.69), Throw).GetSafeNormal();
				Look.Focus = FMath::Lerp(Look.Focus, Up, Lift).GetSafeNormal();
				Look.Intensity = FMath::Lerp(Look.Intensity, 0.048 + 0.11 * Chase + 0.022 * Clock.Pulse, Lift);
				Look.Throw = FMath::Lerp(Look.Throw, 26.0, Lift);
				Look.Spread = FMath::Lerp(Look.Spread, 1.19, Lift);
			}

			return Look;
		}
	}

	FBeamLook ActLook(const FShowState& State, const FRigFixture& Fixture, const double CarrierTravel)
	{
		if (const TOptional<int32> Bank = RigLayout::FlownBank(Fixture.Group))
		{
			return FlownLook(State, Fixture, *Bank, CarrierTravel);
		}

		const FBeamLook StageRows = StageLook(State, Fixture);

		return State.Clock.Act >= 4 ? FinaleLook(State, Fixture, StageRows) : StageRows;
	}
}
