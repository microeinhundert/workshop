#include "Misc/AutomationTest.h"

#include "FixtureAim.h"
#include "PropsLayout.h"
#include "RigLayout.h"
#include "Score.h"
#include "VenueLayout.h"

#if WITH_DEV_AUTOMATION_TESTS

BEGIN_DEFINE_SPEC(FGapColumnsSpec, "Perihelion.GapColumns", EAutomationTestFlags::ProductFilter | EAutomationTestFlags_ApplicationContextMask)
END_DEFINE_SPEC(FGapColumnsSpec)

namespace
{
	using namespace Perihelion;

	/** A millimetre, the tolerance of a placement. */
	constexpr double Millimetre = 0.001;

	/** The score's length, seconds, and the step the programme is sampled at. */
	constexpr double ShowSeconds = 90.0;
	constexpr double SampleStep = 0.25;

	/** The screens either side of a column, inner first. */
	TPair<VenueLayout::FPanel, VenueLayout::FPanel> ScreensBeside(const FGapColumn& Column)
	{
		const TConstArrayView<VenueLayout::FPanel> Wings = VenueLayout::Wings();
		const int32 SideStart = Column.Side < 0 ? 0 : Backdrop::WingsPerSide;
		const VenueLayout::FPanel Inner = Column.Out == 0 ? VenueLayout::LedWall() : Wings[SideStart + Column.Out - 1];

		return {Inner, Wings[SideStart + Column.Out]};
	}

	/** The heads of the gap columns, in id order. */
	TArray<const FRigFixture*> ColumnHeads()
	{
		TArray<const FRigFixture*> Heads;

		for (const FRigFixture& Fixture : RigLayout::Fixtures())
		{
			if (Fixture.Group == EFixtureGroup::GapColumns)
			{
				Heads.Add(&Fixture);
			}
		}

		return Heads;
	}

	/** The first moment of an act at which a condition holds, sampled every 50 ms. */
	TOptional<double> FirstMoment(const int32 Act, TFunctionRef<bool(const FShowState&)> Holds)
	{
		for (double Seconds = 0.0; Seconds < ShowSeconds; Seconds += 0.05)
		{
			const FShowState State = Score::StateAt(Seconds, false);

			if (State.Clock.Act == Act && Holds(State))
			{
				return Seconds;
			}
		}

		return {};
	}
}

void FGapColumnsSpec::Define()
{
	Describe(TEXT("the layout"), [this]() {
		It(TEXT("stands a column in each of the ten gaps, 15, 14, 13, 13 and 12 places from the wall out, two of them laser projectors a third and two thirds up"), [this]() {
			const int32 Places[] = {15, 14, 13, 13, 12};
			const int32 Lower[] = {5, 4, 4, 4, 4};
			const int32 Upper[] = {9, 9, 8, 8, 7};
			const TConstArrayView<FGapColumn> Columns = RigLayout::GapColumns();

			if (!TestEqual(TEXT("Columns"), Columns.Num(), 10))
			{
				return;
			}

			for (const FGapColumn& Column : Columns)
			{
				const FString Where = FString::Printf(TEXT("Column %d"), Column.Index);
				TestEqual(*(Where + TEXT(" side")), Column.Side, Column.Index < 5 ? -1 : 1);
				TestEqual(*(Where + TEXT(" gap")), Column.Out, Column.Index < 5 ? 4 - Column.Index : Column.Index - 5);
				TestEqual(*(Where + TEXT(" places")), Column.Places, Places[Column.Out]);
				TestEqual(*(Where + TEXT(" lower projector")), Column.ProjectorPlaces[0], Lower[Column.Out]);
				TestEqual(*(Where + TEXT(" upper projector")), Column.ProjectorPlaces[1], Upper[Column.Out]);
			}

			TestEqual(TEXT("Column heads"), ColumnHeads().Num(), 114);
			TestEqual(TEXT("Heads"), FixtureCount, 498);
			TestEqual(TEXT("Projectors"), LaserProjectorCount, 26);
			TestEqual(TEXT("Beams"), LaserBeamCount, 268);
		});

		It(TEXT("keeps every place's whole pan sweep a hand clear of the screens' edges either side, and the column a hand inside the shorter screen's top and bottom"), [this]() {
			const double Sweep = Personalities::Profile.PanSweepRadius();

			TestEqual(TEXT("Sweep from the Robe drawing"), 2.0 * Sweep, 0.761, Millimetre);

			for (const FGapColumn& Column : RigLayout::GapColumns())
			{
				const FString Where = FString::Printf(TEXT("Column %d"), Column.Index);
				const TPair<VenueLayout::FPanel, VenueLayout::FPanel> Screens = ScreensBeside(Column);
				const double X = FMath::Abs(Column.FirstPlace.X);
				const double InnerEdge = FMath::Abs(Screens.Key.Centre.X) + Screens.Key.Width / 2.0;
				const double OuterEdge = FMath::Abs(Screens.Value.Centre.X) - Screens.Value.Width / 2.0;
				const double Bottom = FMath::Max(Screens.Key.Centre.Y - Screens.Key.Height / 2.0, Screens.Value.Centre.Y - Screens.Value.Height / 2.0);
				const double Top = FMath::Min(Screens.Key.Centre.Y + Screens.Key.Height / 2.0, Screens.Value.Centre.Y + Screens.Value.Height / 2.0);

				TestEqual(*(Where + TEXT(" gap")), OuterEdge - InnerEdge, Backdrop::GapWidth, Millimetre);
				TestTrue(*(Where + TEXT(" clear of the inner screen")), X - Sweep - InnerEdge >= Backdrop::Hand);
				TestTrue(*(Where + TEXT(" clear of the outer screen")), OuterEdge - (X + Sweep) >= Backdrop::Hand);
				TestTrue(*(Where + TEXT(" above the bottom")), Column.FirstPlace.Y - Personalities::Profile.FrontReach - Bottom >= Backdrop::Hand - 1e-9);
				TestTrue(*(Where + TEXT(" under the top")), Top - (Column.PlaceAt(Column.Places - 1).Y + Backdrop::ShelfRise + Backdrop::ShelfThickness / 2.0) >= Backdrop::Hand - 1e-9);
			}
		});

		It(TEXT("hangs the heads up each column at the ladders' pitch in the nearer screen's plane, the mast behind them on the deck"), [this]() {
			for (const FGapColumn& Column : RigLayout::GapColumns())
			{
				const FString Where = FString::Printf(TEXT("Column %d"), Column.Index);
				TestEqual(*(Where + TEXT(" plane")), Column.FirstPlace.Z, ScreensBeside(Column).Value.Centre.Z, Millimetre);
				TestEqual(*(Where + TEXT(" pitch")), Column.PlaceAt(1).Y - Column.PlaceAt(0).Y, 1.067, Millimetre);
			}

			const TArray<const FRigFixture*> Heads = ColumnHeads();

			for (int32 Head = 1; Head < Heads.Num(); ++Head)
			{
				const FRigFixture& Below = *Heads[Head - 1];
				const FRigFixture& Above = *Heads[Head];

				if (Below.PlanPosition.X == Above.PlanPosition.X)
				{
					TestTrue(FString::Printf(TEXT("Head %d above the one before"), Head), Above.Cell > Below.Cell && Above.PlanPosition.Y > Below.PlanPosition.Y);
				}
			}

			const double DeckBack = VenueLayout::PlatformCentreZ - VenueLayout::PlatformDepth / 2.0;
			const double MastHalfDepth = VenueLayout::TrussSection(VenueLayout::ETrussSection::Tower).Depth / 2.0;
			int32 Masts = 0;

			for (const PropsLayout::FTrussPlacement& Mast : PropsLayout::MountTrusses())
			{
				if (Mast.Type.Section != VenueLayout::ETrussSection::Tower)
				{
					continue;
				}

				const FVector Centre = Mast.Placement.GetTranslation();
				TestTrue(FString::Printf(TEXT("Mast %d on the deck"), Masts), Centre.Z - MastHalfDepth >= DeckBack);
				TestEqual(FString::Printf(TEXT("Mast %d foot"), Masts), Centre.Y - Mast.Type.Length / 2.0, PropsLayout::DeckTop, Millimetre);
				TestTrue(FString::Printf(TEXT("Mast %d hidden behind its heads"), Masts), MastHalfDepth <= Personalities::Profile.PanSweepRadius());
				++Masts;
			}

			TestEqual(TEXT("Masts"), Masts, 10);
		});
	});

	Describe(TEXT("the programme"), [this]() {
		It(TEXT("keeps every column head's channels and every gap projector's beams in range through the whole score"), [this]() {
			const TArray<const FRigFixture*> Heads = ColumnHeads();
			const int32 FirstId = ReferenceFixtureCount;
			int32 Faults = 0;

			for (double Seconds = 0.0; Seconds < ShowSeconds && Faults < 5; Seconds += SampleStep)
			{
				const FShowFrame Frame = Score::FrameAt(Seconds, false);

				for (int32 Head = 0; Head < Heads.Num(); ++Head)
				{
					const FFixtureState& State = Frame.Fixtures[FirstId + Head];
					const bool bIsInRange = FMath::IsWithinInclusive(State.Pan, -180.0, 180.0) && FMath::IsWithinInclusive(State.Tilt, 0.0, 180.0) && FMath::IsWithinInclusive(State.Dimmer, 0.0, 1.0) && FMath::IsWithinInclusive(State.Zoom, 0.0, 90.0) &&
											FMath::IsWithinInclusive(State.Shutter, 0.0, 1.0) && State.Color.R >= 0.0f && State.Color.G >= 0.0f && State.Color.B >= 0.0f;

					if (!bIsInRange)
					{
						AddError(FString::Printf(TEXT("Head %d at %.2f s: pan %g, tilt %g, dimmer %g, zoom %g, shutter %g"), FirstId + Head, Seconds, State.Pan, State.Tilt, State.Dimmer, State.Zoom, State.Shutter));
						++Faults;
					}
				}

				for (int32 Beam = ReferenceLaserBeamCount; Beam < LaserBeamCount; ++Beam)
				{
					const FLaserBeam& State = Frame.LaserBeams[Beam];

					if (!FMath::IsWithinInclusive(State.Level, 0.0, 1.0) || !FMath::IsFinite(State.Pan) || !FMath::IsWithinInclusive(State.Tilt, -90.0, 90.0))
					{
						AddError(FString::Printf(TEXT("Beam %d at %.2f s: pan %g, tilt %g, level %g"), Beam, Seconds, State.Pan, State.Tilt, State.Level));
						++Faults;
					}
				}
			}
		});

		It(TEXT("lights the columns in every act"), [this]() {
			double Brightest[ActCount] = {};

			for (double Seconds = 0.0; Seconds < ShowSeconds; Seconds += SampleStep)
			{
				const FShowFrame Frame = Score::FrameAt(Seconds, false);

				for (int32 Id = ReferenceFixtureCount; Id < FixtureCount; ++Id)
				{
					Brightest[Frame.Show.Clock.Act] = FMath::Max(Brightest[Frame.Show.Clock.Act], Frame.Fixtures[Id].Dimmer * Frame.Fixtures[Id].Shutter);
				}
			}

			for (int32 Act = 0; Act < ActCount; ++Act)
			{
				TestTrue(FString::Printf(TEXT("Act %d lights a column head (brightest %.3f)"), Act, Brightest[Act]), Brightest[Act] > 0.015);
			}
		});

		It(TEXT("pins the booth with every column head in act 2 away from a cue"), [this]() {
			const TOptional<double> Moment = FirstMoment(2, [](const FShowState& State) {
				return State.Cue.Level == 0.0;
			});

			if (!TestTrue(TEXT("A moment of act 2 without a cue"), Moment.IsSet()))
			{
				return;
			}

			const FShowState State = Score::StateAt(*Moment, false);
			const FVector Booth(0.0, 4.0, -2.6);

			for (const FRigFixture* Head : ColumnHeads())
			{
				const FFixtureState Channels = Score::FixtureAt(State, *Head, nullptr);
				const FVector Aim = FixtureAim::Direction(Head->Mounting, 0.0, {Channels.Pan, Channels.Tilt});
				const FVector ToBooth = Booth - Head->PlanPosition;
				const double Miss = (ToBooth - Aim * FVector::DotProduct(ToBooth, Aim)).Size();
				TestTrue(FString::Printf(TEXT("Head at %s misses the booth by %.3f m"), *Head->PlanPosition.ToString(), Miss), Miss < 0.1);
			}
		});

		It(TEXT("turns the columns on the audience at a full hit in act 3"), [this]() {
			// The pulse falls to a third within a fifth of a beat, so the hit is taken on the beat itself: the next whole beat after a moment of act 3 without a cue, a microsecond past it.
			const TOptional<double> Before = FirstMoment(3, [](const FShowState& State) {
				return State.Cue.Level == 0.0;
			});

			if (!TestTrue(TEXT("A moment of act 3 without a cue"), Before.IsSet()))
			{
				return;
			}

			const FShowClock Clock = Score::StateAt(*Before, false).Clock;
			const FShowState State = Score::StateAt((FMath::FloorToDouble(Clock.Beat) + 1.0) * 60.0 / Clock.Tempo + 1.0e-6, false);

			if (!TestTrue(TEXT("A full hit in act 3 without a cue"), State.Clock.Act == 3 && State.Cue.Level == 0.0 && State.Clock.Pulse > 0.99))
			{
				return;
			}

			for (const FRigFixture* Head : ColumnHeads())
			{
				const FFixtureState Channels = Score::FixtureAt(State, *Head, nullptr);
				const FVector Aim = FixtureAim::Direction(Head->Mounting, 0.0, {Channels.Pan, Channels.Tilt});
				const double OffAudience = FMath::RadiansToDegrees(FMath::Acos(FMath::Clamp(Aim.Z, -1.0, 1.0)));
				TestTrue(FString::Printf(TEXT("Head at %s aims %.1f degrees off the hall's axis"), *Head->PlanPosition.ToString(), OffAudience), OffAudience < 20.0);
				TestTrue(FString::Printf(TEXT("Head at %s aims down into the audience (%.3f)"), *Head->PlanPosition.ToString(), Aim.Y), Aim.Y < 0.0);
				TestTrue(FString::Printf(TEXT("Head at %s at dimmer %.3f"), *Head->PlanPosition.ToString(), Channels.Dimmer), Channels.Dimmer > 0.25);
			}
		});

		It(TEXT("joins every laser cue with the gap projectors, the lower ones in the sheet, the upper ones in the split and all of them in the orbit"), [this]() {
			for (const ELaserCue Cue : {ELaserCue::Sheet, ELaserCue::Split, ELaserCue::Orbit})
			{
				FShowState State = Score::StateAt(20.0, false);
				State.Cue.Cue.Laser = Cue;
				State.Cue.Level = 1.0;

				for (const FLaserProjector& Projector : RigLayout::LaserProjectors())
				{
					if (Projector.Bank != ELaserBank::Gaps)
					{
						continue;
					}

					const bool bIsUpper = (Projector.Index - ReferenceLaserProjectorCount) % 2 == 1;
					const bool bShouldJoin = Cue == ELaserCue::Orbit || (Cue == ELaserCue::Sheet) != bIsUpper;
					const FLaserState Laser = Score::LaserAt(State, Projector);
					TestEqual(FString::Printf(TEXT("Projector %d in cue %d"), Projector.Index, static_cast<int32>(Cue)), Laser.bIsCued, bShouldJoin);
					TestEqual(FString::Printf(TEXT("Projector %d level in cue %d"), Projector.Index, static_cast<int32>(Cue)), Laser.Level, bShouldJoin ? 1.95 / 2.1 : 0.0, 1e-9);
				}
			}
		});

		It(TEXT("plays the same columns and gap beams twice for the same moment"), [this]() {
			for (const double Seconds : {3.1, 31.25, 46.4, 77.0})
			{
				const FShowFrame First = Score::FrameAt(Seconds, false);
				const FShowFrame Second = Score::FrameAt(Seconds, false);

				for (int32 Id = ReferenceFixtureCount; Id < FixtureCount; ++Id)
				{
					const FFixtureState& A = First.Fixtures[Id];
					const FFixtureState& B = Second.Fixtures[Id];
					TestTrue(FString::Printf(TEXT("Head %d at %.2f s"), Id, Seconds), A.Pan == B.Pan && A.Tilt == B.Tilt && A.Dimmer == B.Dimmer && A.Color == B.Color && A.Zoom == B.Zoom && A.Shutter == B.Shutter);
				}

				for (int32 Beam = ReferenceLaserBeamCount; Beam < LaserBeamCount; ++Beam)
				{
					const FLaserBeam& A = First.LaserBeams[Beam];
					const FLaserBeam& B = Second.LaserBeams[Beam];
					TestTrue(FString::Printf(TEXT("Beam %d at %.2f s"), Beam, Seconds), A.Pan == B.Pan && A.Tilt == B.Tilt && A.Level == B.Level);
				}
			}
		});
	});
}

#endif
