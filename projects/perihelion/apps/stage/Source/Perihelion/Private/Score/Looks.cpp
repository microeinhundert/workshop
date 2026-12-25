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
		/**
		 * The acts that fill the stage: the opening, the breakdown, the build and the drop. The last two leave it
		 * nearly dark, with a few heads picked out.
		 */
		constexpr int32 FullActCount = 4;

		/**
		 * How bright each stage row rests in each full act, 0 to 1 of full output, its rows in `EFixtureGroup`'s order:
		 * the apron, the rear truss, the rails, the ladders and the back row. The ladders wait for their cues, and the
		 * breakdown leaves the floor out too.
		 */
		constexpr double RowLevels[][FullActCount] = {
			{0.14, 0.0, 0.14, 0.22},
			{0.08, 0.025, 0.07, 0.14},
			{0.09, 0.02, 0.09, 0.15},
			{0.0, 0.0, 0.0, 0.0},
			{0.13, 0.0, 0.12, 0.19},
		};

		/**
		 * How bright the rails' centre washes rest in each act.
		 */
		constexpr double WashLevels[ActCount] = {0.1, 0.18, 0.09, 0.11, 0.04, 0.0};

		/**
		 * Where the gap columns pin the performer: their head, over the booth's decks.
		 */
		const FVector BoothPoint = PropsLayout::PerformerHead();

		/**
		 * The beats into an act of the clock's moment: the end of the act the score leaves, and the start of the one it
		 * enters.
		 */
		double ActBeatOf(const FShowClock& Clock, const int32 Act)
		{
			if (Act == Clock.Act)
			{
				return FMath::Fmod(Clock.Beat, static_cast<double>(BeatsPerAct));
			}

			return Act == (Clock.Act + 1) % ActCount ? 0.0 : BeatsPerAct;
		}

		/**
		 * How an act's light swells over its 32 beats, a share of its levels: the opening opens up, the build climbs
		 * from half to full by its last bar, and the last act lets go.
		 */
		double ActSwell(const int32 Act, const double ActBeat)
		{
			switch (Act)
			{
				case 0:
					return FMath::Lerp(0.8, 1.0, Envelope::Fade(ActBeat, 0.0, BeatsPerAct));

				case 2:
					return FMath::Lerp(0.5, 1.0, Envelope::Fade(ActBeat, 0.0, BeatsPerAct - BeatsPerBar));

				case 5:
					return FMath::Lerp(1.0, 0.6, Envelope::Fade(ActBeat, 2.0 * BeatsPerBar, BeatsPerAct));

				default:
					return 1.0;
			}
		}

		/**
		 * What every stage row has in common: its act's level on the circuits that are open, with a slow swell of a
		 * seventh that runs out along the row once a phrase.
		 */
		double RowLevel(const FShowClock& Clock, const int32 Act, const FRigFixture& Fixture)
		{
			const double Breath = 0.85 + 0.15 * FMath::Sin(Envelope::TurnAt(Clock.Beat, BeatsPerPhrase) - FMath::Abs(Fixture.PlanPosition.X) * 0.1);

			return RowLevels[static_cast<int32>(Fixture.Group)][Act] * Breath * CircuitShare(Clock.Beat, Fixture);
		}

		/**
		 * Whether a gap column's head is one of every second that its looks light, so each column stands as beams with
		 * dark between them; the hits and the finale take their own.
		 */
		double AlternateShare(const FRigFixture& Fixture)
		{
			return FMath::RoundToInt32(Fixture.Cell) % 2 == 0 ? 1.0 : 0.0;
		}

		/**
		 * How far from the middle of the performer's head the ring of beams round him passes, metres: near enough to
		 * close on him, and clear of him, the decks and the camera behind him by a beam's width.
		 */
		constexpr double RingRadius = 3.0;

		/**
		 * How far up the ring over the performer's shoulder a column's lowest head stands, degrees; its highest passes
		 * straight over him.
		 */
		constexpr double RingShoulder = 45.0;

		/**
		 * Where a gap column's head points in the build: past the performer, its lowest head at his shoulder and its
		 * highest over his head. On him, they would burn his neck and the decks out of the Booth View and draw a white
		 * cloud before his face in the Stage View; the wall behind him rims him enough.
		 */
		FVector RingFocus(const FRigFixture& Fixture)
		{
			const FVector ToBooth = BoothPoint - Fixture.PlanPosition;
			const FVector Beam = ToBooth.GetSafeNormal();
			// Level and square to the beam, on the column's own side of the performer.
			const FVector Shoulder = (FVector::YAxisVector ^ Beam).GetSafeNormal() * FMath::Sign(Fixture.PlanPosition.X);
			const FVector Over = (Beam ^ Shoulder) * FMath::Sign((Beam ^ Shoulder).Y);
			const double Height = FMath::Clamp((Fixture.PlanPosition.Y - VenueLayout::DeckTop) / Backdrop::WallHeight, 0.0, 1.0);
			const double Round = FMath::DegreesToRadians(FMath::Lerp(RingShoulder, 90.0, Height));

			return ToBooth + RingRadius * (FMath::Cos(Round) * Shoulder + FMath::Sin(Round) * Over);
		}

		/**
		 * The gap columns' look, a wall of light behind the performer: act 0 opens each column's fan over the act, act
		 * 1 runs a slow crest up the columns once a phrase, act 2 closes a ring round the performer with a crest
		 * running up, act 3 fans over the audience between its hits, and in the finale the heads in every fourth place,
		 * from the third up, hold the booth in a narrow beam.
		 */
		FBeamLook ColumnLook(const FShowState& State, const int32 Act, const FRigFixture& Fixture)
		{
			const FVector& Position = Fixture.PlanPosition;
			const FVector ToBooth = BoothPoint - Position;
			const double Side = FMath::Sign(Position.X);
			const double Rise = Envelope::TurnAt(State.Clock.Beat, BeatsPerPhrase);

			switch (Act)
			{
				case 0:
				{
					const double Up = (Position.Y - VenueLayout::ScreenCentreHeight) / (Backdrop::WallHeight / 2.0);
					const double Open = Envelope::SoftFade(ActBeatOf(State.Clock, Act), 0.0, BeatsPerAct - BeatsPerBar);
					return FBeamLook{.Focus = FVector(Side * 0.12 * Open, 0.06 + 0.62 * Up * Open, 1.0), .Level = 0.08 * AlternateShare(Fixture), .Color = State.Palette.Primary, .Spread = 1.3, .Throw = 40.0};
				}

				case 1:
				{
					const double Crest = FMath::Cube(Envelope::Crest(Fixture.Cell * 0.5 - Rise));
					return FBeamLook{.Focus = FVector(-Side * 0.15, 0.35, 1.0), .Level = 0.08 * Crest * AlternateShare(Fixture), .Color = State.Palette.Secondary, .Spread = 1.6, .Throw = 40.0};
				}

				case 2:
				{
					// Each column a little behind the one inside it.
					const double Gap = FMath::Abs(Position.X) / Backdrop::WingPitch;
					const double Climb = FMath::Square(Envelope::Crest(Fixture.Cell * 0.42 - Rise - Gap * 0.4));
					return FBeamLook{.Focus = RingFocus(Fixture), .Level = (0.03 + 0.11 * Climb) * AlternateShare(Fixture), .Color = State.Palette.Primary, .Spread = 0.9, .Throw = ToBooth.Size()};
				}

				case 3:
					return FBeamLook{.Focus = FanOverAudience(Fixture), .Level = 0.05 * AlternateShare(Fixture), .Color = State.Palette.Secondary, .Spread = 1.2, .Throw = 40.0};

				default:
				{
					const bool bIsPicked = FMath::RoundToInt32(Fixture.Cell) % 4 == 2;
					return FBeamLook{.Focus = ToBooth, .Level = bIsPicked ? 0.12 : 0.0, .CueShare = bIsPicked ? 1.0 : 0.0, .Color = Act == 4 ? State.Palette.Primary : State.Palette.Secondary, .Spread = 0.6, .Throw = ToBooth.Size()};
				}
			}
		}

		/**
		 * The stage rows' look in the full acts: each group sweeps on its own figure in its colour.
		 */
		FBeamLook StageLook(const FShowState& State, const int32 Act, const FRigFixture& Fixture)
		{
			const FShowClock& Clock = State.Clock;
			const double X = Fixture.PlanPosition.X;
			const double Side = FMath::Sign(X);
			const double Cell = Fixture.Cell;
			// The sweep every row but the rails and ladders rides: a sine that runs out along the row, one cycle a
			// phrase; the slower one takes an act.
			const double Sweep = FMath::Sin(Envelope::TurnAt(Clock.Beat, BeatsPerPhrase) + FMath::Abs(X) * 0.099);
			const double Drift = Envelope::TurnAt(Clock.Beat, BeatsPerAct);
			const bool bIsFullAct = Act < FullActCount;
			const double Level = bIsFullAct ? RowLevel(Clock, Act, Fixture) : 0.0;

			switch (Fixture.Group)
			{
				case EFixtureGroup::Apron:
					// Up and out over the audience, fanning with the sweep.
					return FBeamLook{.Focus = FVector(X * 0.032 + Side * 0.23 * Sweep, 1.0, 0.34 + 0.21 * Sweep), .Level = Level, .Color = State.Palette.Primary, .Spread = 1.72, .Throw = 32.0};

				case EFixtureGroup::RearTruss:
					// Down across the stage toward the audience, crossing the centre.
					return FBeamLook{.Focus = FVector(-X * 0.026 + Side * 0.39 * Sweep, -0.62 + 0.15 * Sweep, 1.0), .Level = Level, .Color = State.Palette.Secondary, .Spread = 1.82, .Throw = 45.0};

				case EFixtureGroup::Rails:
					// Every rail swings its seven as one fan; its centre head is a wide wash onto the stage, kept off
					// the line straight down, about which a hung head's yoke would spin.
					if (Cell == 0.0)
					{
						const FLinearColor Color = Act <= 1 ? ScoreColors::FromHex(ScoreColors::WashViolet) : State.Palette.Primary;
						const FVector Focus(0.16 * FMath::Sin(Drift + X * 0.17), -1.0, 0.34 + 0.08 * FMath::Cos(Drift));
						return FBeamLook{.Focus = Focus, .Level = WashLevels[Act], .Color = Color, .Spread = 5.1 + 0.73 * FMath::Cos(Drift), .Throw = 23.0};
					}

					return FBeamLook{.Focus = FVector(Side * 0.53 * FMath::Cos(Drift) + Cell * 0.094, -0.1 + 0.07 * Sweep, 1.0), .Level = Level, .Color = State.Palette.Primary, .Spread = 1.75, .Throw = 39.0};

				case EFixtureGroup::Ladders:
					// Across the stage from the sides, the ladder fanning up and down once a phrase.
					return FBeamLook{.Focus = FVector(-Side, 0.029 * (Cell - 6) + 0.32 * FMath::Sin(Envelope::TurnAt(Clock.Beat, BeatsPerPhrase)), 0.6), .Level = Level, .Color = State.Palette.Secondary, .Spread = 1.44, .Throw = 45.0};

				case EFixtureGroup::BackRow:
					// Up behind the wall, rippling along the row.
					return FBeamLook{.Focus = FVector(0.053 * Cell + 0.33 * FMath::Sin(Drift + Cell * 0.23), 0.83, 0.63 + 0.24 * Sweep), .Level = Level, .Color = State.Palette.Secondary, .Spread = 1.75, .Throw = 45.0};

				default:
					checkNoEntry();
					return FBeamLook();
			}
		}

		/**
		 * The stage rows' look in acts 4 and 5: nearly dark, with a few heads picked out, which hold for the whole act.
		 */
		FBeamLook FinaleLook(const FShowState& State, const int32 Act, const FRigFixture& Fixture)
		{
			const int32 Cell = FMath::RoundToInt32(Fixture.Cell);
			FBeamLook Look = StageLook(State, Act, Fixture);
			Look.CueShare = 0.0;

			switch (Fixture.Group)
			{
				case EFixtureGroup::BackRow:
					// Every second head of the back row.
					if (Cell % 2 == 0)
					{
						Look.Level = 0.08;
						Look.CueShare = 1.0;
						Look.Color = State.Palette.Primary;
						Look.Spread = 2.14;
					}
					break;

				case EFixtureGroup::Apron:
					// Every third head of the apron.
					if ((Cell % 3 + 3) % 3 == 1)
					{
						Look.Level = 0.15;
						Look.CueShare = 1.0;
						Look.Color = State.Palette.Secondary;
						Look.Spread = 1.36;
					}
					break;

				case EFixtureGroup::Rails:
					// The rails' centre washes, in act 4 only.
					if (Look.Level > 0.0)
					{
						Look.CueShare = 1.0;
						Look.Spread = 3.6;
					}
					break;

				case EFixtureGroup::RearTruss:
					// Every sixth head of the rear truss, straight down onto the stage.
					if (Cell % 6 == 0)
					{
						Look.Focus = FVector(-Fixture.PlanPosition.X * 0.012, -1.0, 0.49);
						Look.Level = 0.05;
						Look.CueShare = 1.0;
						Look.Color = State.Palette.Primary;
						Look.Spread = 2.2;
					}
					break;

				default:
					break;
			}

			return Look;
		}

		/**
		 * The home pan of a head of the two rear flown banks by its place across the stage, degrees. Their beams swing
		 * to and fro across straight upstage, half a turn from where the heads face: a home to the side keeps a head
		 * from going the whole way round at each crossing.
		 */
		double RearBankHome(const double X)
		{
			return X < 0.0 ? -FixtureAim::FurthestPanHome : FixtureAim::FurthestPanHome;
		}

		/**
		 * A flown bank's look: beams thrown out over the audience (the rear banks back toward the stage), or a wash
		 * down onto it in acts 1, 4 and 5, fanning up into the air as the batten travels down.
		 */
		FBeamLook FlownLook(const FShowState& State, const int32 Act, const FRigFixture& Fixture, const int32 Bank, const double Travel)
		{
			const FShowClock& Clock = State.Clock;
			const double X = Fixture.PlanPosition.X;
			const double Side = FMath::Sign(X);
			const double Cell = Fixture.Cell;
			const double Phase = Envelope::TurnAt(Clock.Beat, BeatsPerPhrase) - Bank * UE_DOUBLE_HALF_PI;
			const double Swing = FMath::Cos(Phase);
			// The banks come and go one after the other, once a phrase: about two of the four are lit at a time.
			const double Swell = Envelope::SoftFade(Envelope::Crest(Phase), 0.4, 1.0);
			const double Circuit = CircuitShare(Clock.Beat, Fixture);
			const bool bIsWash = Act == 1 || Act >= 4;
			const bool bIsRearBank = Bank >= 2;
			const double Throw = bIsRearBank ? -1.0 : 1.0;
			const FLinearColor BankColor = Bank % 2 == 1 ? State.Palette.Primary : State.Palette.Secondary;

			FBeamLook Look;
			Look.PanHome = bIsRearBank ? RearBankHome(X) : 0.0;

			if (bIsWash)
			{
				Look.Focus = FVector(-X * 0.029 + Cell * 0.11, -1.0, Throw * (0.42 + 0.18 * Swing));
				Look.Throw = 25.0;
				Look.Spread = Act == 1 ? 4.7 : 3.3;
				// The breakdown's wash fills the air over the audience with a cloud of its colour, which a show's thin
				// haze takes this much light for.
				Look.Level = (Act == 1 ? 0.056 : 0.03) * Swell * Circuit;
				Look.Color = Act == 4 ? ScoreColors::FromHex(ScoreColors::WashViolet) : BankColor;
			}
			else
			{
				const double Fan = Act == 2 ? 0.07 : 0.19 + 0.09 * Swing;
				Look.Focus = FVector(-Side * (0.38 + 0.39 * Swing) + Cell * Fan, -0.14 - 0.08 * FMath::Sin(Phase + FMath::Abs(X) * 0.1), Throw);
				Look.Throw = 40.0;
				Look.Spread = Act == 2 ? 0.69 : 1.04 + 0.28 * Swing;
				Look.Level = 0.05 * Swell * Circuit;
				Look.Color = BankColor;
			}

			// The rear banks' centre pair drops a narrower beam under the batten, kept off the line straight down.
			if (bIsRearBank && FMath::Abs(Cell) < 1.0)
			{
				Look.Focus = FVector(-X * 0.032 + Cell * 0.17, -1.0, Throw * (0.5 + 0.25 * Swing));
				Look.Spread = bIsWash ? 4.25 : 2.72;
				Look.Throw = 24.0;
				Look.Level = (bIsWash ? 0.03 : 0.04) * Swell;
			}

			// Low over the audience, the fan opens up into the air instead of pooling at eye level.
			const double Lift = Envelope::Fade(Travel, 0.2, 0.55);

			if (Lift > 0.0)
			{
				const double Outward = 0.23 + 0.17 * FMath::Sin(Phase + FMath::Abs(X) * 0.06);
				const FVector Up = FVector(-Side * Outward + Cell * 0.21, 0.48 + 0.24 * FMath::Cos(Phase + Cell * 0.69), Throw).GetSafeNormal();
				Look.Focus = FMath::Lerp(Look.Focus.GetSafeNormal(), Up, Lift);
				Look.Level = FMath::Lerp(Look.Level, (bIsWash ? 0.028 : 0.045) * Swell * Circuit, Lift);
				Look.Throw = FMath::Lerp(Look.Throw, 26.0, Lift);
				Look.Spread = FMath::Lerp(Look.Spread, 1.19, Lift);
			}

			return Look;
		}

		/**
		 * The look an act programs for a head, before the act's swell.
		 */
		FBeamLook GroupLook(const FShowState& State, const int32 Act, const FRigFixture& Fixture, const double CarrierTravel)
		{
			if (const TOptional<int32> Bank = RigLayout::FlownBank(Fixture.Group))
			{
				return FlownLook(State, Act, Fixture, *Bank, CarrierTravel);
			}

			if (Fixture.Group == EFixtureGroup::GapColumns)
			{
				return ColumnLook(State, Act, Fixture);
			}

			return Act < FullActCount ? StageLook(State, Act, Fixture) : FinaleLook(State, Act, Fixture);
		}
	}

	FVector FanOverAudience(const FRigFixture& Fixture)
	{
		// Neighbours lean apart by 13°, so their beams cross and each stays its own.
		const double Lean = FMath::RoundToInt32(Fixture.Cell) % 2 == 0 ? 0.115 : -0.115;

		return FVector(Lean - Fixture.PlanPosition.X * 0.006, 0.026 * Fixture.Cell - 0.06, 1.0);
	}

	FBeamLook ActLook(const FShowState& State, const int32 Act, const FRigFixture& Fixture, const double CarrierTravel)
	{
		FBeamLook Look = GroupLook(State, Act, Fixture, CarrierTravel);
		Look.Level *= ActSwell(Act, ActBeatOf(State.Clock, Act));

		return Look;
	}
}
