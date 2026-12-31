#include "Misc/AutomationTest.h"

#include "ConfettiCannons.h"
#include "HallLayout.h"
#include "RigLayout.h"
#include "Score.h"
#include "StrobeField.h"
#include "VenueLayout.h"

#if WITH_DEV_AUTOMATION_TESTS

/**
 * The strobe field against the design sheet (`projects/perihelion/docs/design-sheet/roof-lights.md#decision-24`): where
 * its strobes hang, what their light is and what a flash, a chase and a sparkle do over time.
 */
BEGIN_DEFINE_SPEC(FStrobeFieldSpec, "Perihelion.StrobeField", EAutomationTestFlags::ProductFilter | EAutomationTestFlags_ApplicationContextMask)

/**
 * A millimetre in metres.
 */
static constexpr double Millimetre = 0.001;

/**
 * How far a strobe's body reaches from its axis along the hall however it is tilted, with room for a hand beside it.
 */
static constexpr double Reach = 0.3;

/**
 * The span the levels here are read over, seconds: a step of the desk.
 */
static constexpr double DeskStep = 1.0 / 44.0;

/**
 * A strobe that flashes, its flashes as old as given.
 */
static Perihelion::FStrobeState Flashing(const double Rate, const double SinceStart)
{
	return {.Intensity = 1.0, .Mode = Perihelion::EStrobeMode::Flash, .Rate = Rate, .SinceStart = SinceStart};
}

/**
 * The strobes of the field that show light, all in one state.
 */
static TArray<int32> LitOf(const Perihelion::FStrobeState& State)
{
	TArray<int32> Lit;

	for (int32 Strobe = 0; Strobe < Perihelion::StrobeCount; ++Strobe)
	{
		if (Perihelion::StrobeField::FlashIn(State, Strobe, DeskStep).Light > 0.0)
		{
			Lit.Add(Strobe);
		}
	}

	return Lit;
}

END_DEFINE_SPEC(FStrobeFieldSpec)

void FStrobeFieldSpec::Define()
{
	using namespace Perihelion;
	using namespace Perihelion::StrobeField;

	Describe(TEXT("The layout"), [this]() {
		It(TEXT("hangs 56 strobes in eight rows of seven over the whole audience, one under a beam of the grid each"), [this]() {
			TestEqual(TEXT("Strobes"), StrobeCount, 56);
			TestEqual(TEXT("The first, over the pit at house left"), PlaceOf(0), FVector(-36.0, 23.6, 4.0), Millimetre);
			TestEqual(TEXT("The last, at the back at house right"), PlaceOf(StrobeCount - 1), FVector(36.0, 23.6, 63.5), Millimetre);

			for (int32 Strobe = 0; Strobe < StrobeCount; ++Strobe)
			{
				const FVector Place = PlaceOf(Strobe);
				TestTrue(FString::Printf(TEXT("%s hangs under a beam"), *Place.ToCompactString()), HallLayout::RiggingBeams().ContainsByPredicate([&Place](const double X) {
					return FMath::IsNearlyEqual(X, Place.X, Millimetre);
				}));
				TestTrue(TEXT("Its bracket has room under the beam"), HallLayout::GridUnderside - Place.Y >= 0.3 && HallLayout::GridUnderside - Place.Y <= 0.5);
			}
		});

		It(TEXT("keeps every strobe clear of the trusses, the carriers, their rods and slings, the hoists and the confetti cannons"), [this]() {
			for (int32 Strobe = 0; Strobe < StrobeCount; ++Strobe)
			{
				const FVector Place = PlaceOf(Strobe);

				for (int32 Truss = 0; Truss < VenueLayout::RoofTrussCount; ++Truss)
				{
					const double Z = VenueLayout::FirstRoofTrussZ + VenueLayout::RoofTrussSpacing * Truss;
					TestTrue(FString::Printf(TEXT("%s beside the roof truss at z %.1f"), *Place.ToCompactString(), Z), FMath::Abs(Place.Z - Z) > Reach + 0.3);
				}

				for (const double Z : VenueLayout::Carriers())
				{
					TestTrue(FString::Printf(TEXT("%s beside the carrier at z %.2f"), *Place.ToCompactString(), Z), FMath::Abs(Place.Z - Z) > Reach);
				}

				for (const TConstArrayView<FVector> Points : {HallLayout::RoofTrussSlings(), HallLayout::CarrierRods(), ConfettiCannons::Cannons()})
				{
					for (const FVector& Point : Points)
					{
						TestTrue(FString::Printf(TEXT("%s beside what hangs at %s"), *Place.ToCompactString(), *Point.ToCompactString()), FVector2D(Place.X - Point.X, Place.Z - Point.Z).Size() > Reach);
					}
				}

				for (const VenueLayout::FHoist& Hoist : VenueLayout::Hoists())
				{
					TestTrue(FString::Printf(TEXT("%s beside the hoist at %s"), *Place.ToCompactString(), *Hoist.Anchor.ToCompactString()), FVector2D(Place.X - Hoist.Anchor.X, Place.Z - Hoist.Anchor.Z).Size() > Reach + 0.2);
				}
			}
		});

		It(TEXT("turns every face 20 degrees from straight down toward the back of the hall"), [this]() {
			TestEqual(TEXT("Off straight down"), FMath::RadiansToDegrees(FMath::Acos(-Beam().Y)), 20.0, 0.01);
			TestTrue(TEXT("Toward the back"), Beam().Z > 0.0);
			TestEqual(TEXT("The lens"), FaceOf(0).Y, 23.46, 0.01);
		});
	});

	Describe(TEXT("The light"), [this]() {
		It(TEXT("throws a bar's 47,000 lm as 49,000 cd in a fan of 110 by 35 degrees to half and 140 by 45 to a tenth"), [this]() {
			TestEqual(TEXT("On the axis"), BarLumens * CandelasPerLumen(BarFan), 49000.0, 1000.0);
			TestEqual(TEXT("Half across"), FanAt(BarFan, 55.0, 0.0), 0.5, 0.001);
			TestEqual(TEXT("A tenth across"), FanAt(BarFan, 70.0, 0.0), 0.1, 0.001);
			TestEqual(TEXT("Half along"), FanAt(BarFan, 17.5, 90.0), 0.5, 0.001);
			TestEqual(TEXT("A tenth along"), FanAt(BarFan, 22.5, 90.0), 0.1, 0.001);
			TestEqual(TEXT("Nothing behind it"), FanAt(BarFan, 95.0, 0.0), 0.0);
		});

		It(TEXT("spreads as far toward a place of the hall as round its axis"), [this]() {
			const FVector Middle = FaceOf(24);

			TestEqual(TEXT("Where it looks"), FanToward(BarFan, Beam()), 1.0, 0.001);
			TestEqual(TEXT("Across the hall"), FanToward(BarFan, Beam() + FMath::Tan(FMath::DegreesToRadians(55.0)) * FVector::XAxisVector), 0.5, 0.001);
			TestEqual(TEXT("Straight down, 20 degrees along it"), FanToward(BarFan, -FVector::YAxisVector), FanAt(BarFan, 20.0, 90.0), 0.001);
			TestTrue(TEXT("On the booth behind it, next to nothing"), FanToward(BarFan, FVector(0.0, 1.0, -6.0) - Middle) < 0.001);
		});

		It(TEXT("lies in a light's profile as the engine reads one, its own z across the hall"), [this]() {
			TestEqual(TEXT("Ahead"), FanInProfile(BarFan, FVector2D(0.0, 0.5)), 1.0, 0.001);
			TestEqual(TEXT("Half across, along z"), FanInProfile(BarFan, FVector2D(55.0 / 180.0, 0.75)), 0.5, 0.001);
			TestEqual(TEXT("Half along, along y"), FanInProfile(BarFan, FVector2D(17.5 / 180.0, 0.5)), 0.5, 0.001);
			TestEqual(TEXT("Behind"), FanInProfile(BarFan, FVector2D(0.75, 0.5)), 0.0);
		});

		It(TEXT("comes from a zone as what its strobes show together, spread as most of it is"), [this]() {
			TArray<FStrobeState> States;
			States.SetNum(StrobeCount);
			const FZone Zone = ZonesOf(3)[1];

			TestEqual(TEXT("Dark"), LightOf(Zone, States).Candelas.GetLuminance(), 0.0f);

			for (const int32 Strobe : Zone.Strobes)
			{
				States[Strobe] = {.Intensity = 1.0};
			}

			TestEqual(TEXT("Three bars"), LightOf(Zone, States).Candelas.GetLuminance(), 147900.0f, 2000.0f);
			TestTrue(TEXT("As bars spread"), LightOf(Zone, States).bIsBars);
			TestEqual(TEXT("The field's lumens"), FluxOf(States).GetLuminance(), 141000.0f, 500.0f);

			for (const int32 Strobe : Zone.Strobes)
			{
				States[Strobe] = {.Plates = 1.0, .Color = FLinearColor::Red};
			}

			const FZoneLight Plates = LightOf(Zone, States);
			TestFalse(TEXT("As plates spread"), Plates.bIsBars);
			TestTrue(TEXT("In their colour"), Plates.Candelas.R > 10000.0f && Plates.Candelas.G == 0.0f && Plates.Candelas.B == 0.0f);
		});

		It(TEXT("asks for rays from its face over the fan of its bar, in a tile of its own under the heads'"), [this]() {
			using namespace LightReachLayout;
			TSet<FIntPoint> Tiles;

			for (int32 Strobe = 0; Strobe < StrobeCount; ++Strobe)
			{
				const FLightRays Rays = RaysOf(Strobe);
				Tiles.Add(Rays.Texel);
				TestTrue(TEXT("Under the heads' tiles, in the texture"), Rays.Texel.Y >= StrobeRows && Rays.Texel.Y + Rays.Size.Y <= ReachHeight && Rays.Texel.X + Rays.Size.X <= ReachWidth);
				TestTrue(TEXT("From its face"), Rays.Start.Equals(FaceOf(Strobe), Millimetre));
			}

			TestEqual(TEXT("A tile each"), Tiles.Num(), StrobeCount);
			TestEqual(TEXT("The first at a tenth across and along"), FanToward(BarFan, RaysOf(0).First), 0.01, 0.002);
			TestTrue(TEXT("The heads' tiles end above them"), ReachWidth / HeadSamples * ((StrobeRows - HeadRows) / HeadSamples) >= FixtureCount);
		});

		It(TEXT("dims a strobe by the square of its dimmer and by its lit segments"), [this]() {
			TestEqual(TEXT("At half"), AskedOf({.Intensity = 0.5}).Bar, BarLumens / 4.0, 0.1);
			TestEqual(TEXT("With three segments"), AskedOf({.Intensity = 1.0, .Segments = 7}).Bar, BarLumens / 4.0, 0.1);
			TestEqual(TEXT("Plates in red"), FVector3f(AskedOf({.Plates = 1.0, .Color = FLinearColor::Red}).Plates), FVector3f(static_cast<float>(PlatesLumens), 0.0f, 0.0f));
			TestEqual(TEXT("Shown as far as its flash is"), ShownOf({.Intensity = 1.0, .Flashed = 0.25}).Bar, BarLumens / 4.0, 0.1);
		});

		It(TEXT("parts the field into a light a strobe, three a row or one a row, each strobe in one of them"), [this]() {
			for (const TPair<int32, int32>& Wanted : {TPair<int32, int32>(7, 56), TPair<int32, int32>(3, 24), TPair<int32, int32>(1, 8)})
			{
				const TArray<FZone> Zones = ZonesOf(Wanted.Key);
				int32 Strobes = 0;

				for (const FZone& Zone : Zones)
				{
					Strobes += Zone.Strobes.Num();
				}

				TestEqual(TEXT("Zones"), Zones.Num(), Wanted.Value);
				TestEqual(TEXT("Strobes in them"), Strobes, StrobeCount);
			}

			TestEqual(TEXT("The middle zone's length"), ZonesOf(3)[1].Length, 24.0, Millimetre);
			TestEqual(TEXT("A side's middle"), ZonesOf(3)[0].Middle.X, -30.0, Millimetre);
		});
	});

	Describe(TEXT("A flash"), [this]() {
		It(TEXT("strikes once with a rate of 0, at full from its first moment, and is gone after a twentieth of a second"), [this]() {
			TestEqual(TEXT("Before it"), FlashIn(Flashing(0.0, -0.01), 0, DeskStep).Light, 0.0);
			TestEqual(TEXT("On its first moment"), FlashIn(Flashing(0.0, 0.0), 0, DeskStep).Light, 1.0);
			TestEqual(TEXT("In a step it ended in"), FlashIn(Flashing(0.0, 0.06), 0, DeskStep).Light, 1.0);
			TestEqual(TEXT("After it"), FlashIn(Flashing(0.0, 0.05 + 2.0 * DeskStep), 0, DeskStep).Light, 0.0);
			TestEqual(TEXT("A minute later"), FlashIn(Flashing(0.0, 60.0), 0, DeskStep).Light, 0.0);
		});

		It(TEXT("dies away over its tail"), [this]() {
			FStrobeState State = Flashing(0.0, 0.15 + DeskStep);
			State.TailSeconds = 0.2;

			TestEqual(TEXT("Half through the tail"), FlashIn(State, 0, DeskStep).Light, 0.25, 0.001);
		});

		It(TEXT("comes round again at its rate, three a second 334 ms apart"), [this]() {
			TestEqual(TEXT("The second"), FlashIn(Flashing(2.0, 0.5), 0, DeskStep).Light, 1.0);
			TestEqual(TEXT("Between them"), FlashIn(Flashing(2.0, 0.4), 0, DeskStep).Light, 0.0);
			TestEqual(TEXT("When the third of three a second began"), FlashIn(Flashing(3.0, 0.7), 0, DeskStep).BeganAt.Get(0.0), 0.668, 1e-9);
		});

		It(TEXT("burns steadily where it does not flash"), [this]() {
			TestEqual(TEXT("Its light"), FlashIn({.Intensity = 1.0}, 0, DeskStep).Light, 1.0);
			TestFalse(TEXT("It has no beginning"), FlashIn({.Intensity = 1.0}, 0, DeskStep).BeganAt.IsSet());
		});
	});

	Describe(TEXT("A chase"), [this]() {
		It(TEXT("runs row by row from the stage to the back over its beats, and the other way under 0"), [this]() {
			constexpr double Beat = 60.0 / Score::Tempo;
			FStrobeState State = Flashing(0.0, 0.0);
			State.SpreadAlong = 7.0 / 2.0;
			State.BeatSeconds = Beat;

			for (int32 Row = 0; Row < StrobeRowCount; ++Row)
			{
				State.SinceStart = Row * Beat / 2.0;
				const TArray<int32> Lit = LitOf(State);

				if (TestEqual(FString::Printf(TEXT("Strobes lit half a beat after row %d"), Row - 1), Lit.Num(), StrobeColumnCount))
				{
					TestEqual(TEXT("Their row"), RowOf(Lit[0]), Row);
				}
			}

			State.SpreadAlong = -State.SpreadAlong;
			State.SinceStart = 0.0;
			const TArray<int32> First = LitOf(State);

			TestTrue(TEXT("The back row first"), First.Num() == StrobeColumnCount && RowOf(First[0]) == StrobeRowCount - 1);
		});

		It(TEXT("runs column by column across the hall"), [this]() {
			FStrobeState State = Flashing(0.0, 0.0);
			State.SpreadAcross = 3.0;
			State.BeatSeconds = 60.0 / Score::Tempo;
			const TArray<int32> First = LitOf(State);

			TestTrue(TEXT("House left's column first"), First.Num() == StrobeRowCount && ColumnOf(First[0]) == 0);
		});
	});

	Describe(TEXT("A sparkle"), [this]() {
		It(TEXT("lights three strobes at once at most, every strobe within a second, and the same at the same moment"), [this]() {
			FStrobeState State{.Intensity = 1.0, .Mode = EStrobeMode::Sparkle};
			TSet<int32> Seen;

			for (int32 Slot = 0; Slot < 20; ++Slot)
			{
				State.SinceStart = (Slot + 0.8) * State.FlashSeconds;
				const TArray<int32> Lit = LitOf(State);
				TestTrue(FString::Printf(TEXT("%d lit"), Lit.Num()), Lit.Num() >= 1 && Lit.Num() <= 3);
				TestTrue(TEXT("The same again"), LitOf(State) == Lit);
				Seen.Append(Lit);
			}

			TestEqual(TEXT("Strobes that flashed"), Seen.Num(), StrobeCount);
		});
	});
}

#endif
