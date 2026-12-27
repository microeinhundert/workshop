#include "Misc/AutomationTest.h"

#include "Components/PrimitiveComponent.h"
#include "Engine/Engine.h"
#include "Engine/World.h"
#include "Materials/Material.h"

#include "Confetti/ConfettiComponent.h"
#include "Confetti/ConfettiLight.h"
#include "Confetti/ConfettiShadowComponent.h"
#include "Confetti/ConfettiVertexFactory.h"
#include "ConfettiFall.h"
#include "LaserBeams.h"
#include "LightReach.h"
#include "PerihelionStage.h"
#include "RigLayout.h"
#include "Score.h"
#include "ScreenAtlas.h"
#include "StageAssets.h"
#include "StageSpace.h"
#include "VenueLayout.h"

#if WITH_DEV_AUTOMATION_TESTS

/**
 * What lights the confetti beside the beams, and what the renderer is told of its pieces.
 */
BEGIN_DEFINE_SPEC(FConfettiLightSpec, "Perihelion.ConfettiLight", EAutomationTestFlags::ProductFilter | EAutomationTestFlags_ApplicationContextMask)

private:
/**
 * The world of a case with a stage.
 */
UWorld* World = nullptr;

/**
 * Its stage.
 */
APerihelionStage* Stage = nullptr;

/**
 * Whether a stretch of a laser's figure crosses the ball about a cell of the hall's air, as `ConfettiLight.usf` asks
 * it, by the stage plan in metres.
 */
static bool IsSwept(const Perihelion::LaserBeams::FBeamLine& Line, const FVector& Middle, const double Radius)
{
	const FVector From = (Line.FromEnd - Line.Start).GetSafeNormal();
	const FVector To = (Line.ToEnd - Line.Start).GetSafeNormal();
	const FVector Ahead = (From + To).GetSafeNormal();
	const FVector Beside = FMath::Abs(Ahead.Y) < 0.9 ? FVector::YAxisVector : FVector::XAxisVector;
	const FVector Normal = (From ^ To).SizeSquared() > 1e-12 ? (From ^ To).GetSafeNormal() : (Ahead ^ Beside).GetSafeNormal();
	const double Half = 0.5 * FMath::Acos(FMath::Clamp(From | To, -1.0, 1.0));
	const FVector Way = Middle - Line.Start;
	const double Along = Way | Ahead;
	const double Aside = FMath::Abs(Way | (Normal ^ Ahead)) - FMath::Max(Along, 0.0) * FMath::Tan(Half);
	const double Longest = FMath::Max(FVector::Dist(Line.FromEnd, Line.Start), FVector::Dist(Line.ToEnd, Line.Start));
	return FMath::Abs(Way | Normal) < Radius && Along > -Radius && Along < Longest + Radius && Aside < Radius / FMath::Cos(Half);
}

END_DEFINE_SPEC(FConfettiLightSpec)

void FConfettiLightSpec::Define()
{
	using namespace Perihelion;

	It(TEXT("is every screen's, the flown ones' where their trusses hold them"), [this]() {
		FShowFrame Frame = Score::FrameAt(46.0);
		const TArray<ConfettiLight::FRegion> Before = ConfettiLight::RegionsOf(Frame);
		double Area = 0.0;

		for (const ConfettiLight::FRegion& Region : Before)
		{
			Area += Region.Area;
			TestTrue(TEXT("a region faces the audience"), Region.Normal.Z > 0.99f && FMath::IsNearlyEqual(Region.Normal.Size(), 1.0f, 1e-4f));
		}

		double Screens = VenueLayout::LedWall().Width * VenueLayout::LedWall().Height;

		for (const VenueLayout::FPanel& Wing : VenueLayout::Wings())
		{
			Screens += Wing.Width * Wing.Height;
		}

		Screens += RailCount * VenueLayout::RailScreen().Width * VenueLayout::RailScreen().Height + FlownBattenCount * VenueLayout::BattenScreen().Width * VenueLayout::BattenScreen().Height;
		TestEqual(TEXT("All of every screen, m²"), Area, Screens, 0.01 * Screens);

		Frame.Flown[FlownBattenCount - 1].Height += 1.5;
		const TArray<ConfettiLight::FRegion> After = ConfettiLight::RegionsOf(Frame);
		TestEqual(TEXT("A flown batten's light goes up with it, m"), static_cast<double>(After.Last().Place.Y - Before.Last().Place.Y), 1.5, 1e-3);
		TestEqual(TEXT("and no other's"), After[0].Place, Before[0].Place);
	});

	It(TEXT("has every region of a screen read its own part of that screen's picture"), [this]() {
		const FShowFrame Frame = Score::FrameAt(46.0);
		const TArray<ConfettiLight::FRegion> Regions = ConfettiLight::RegionsOf(Frame);

		for (const ScreenAtlas::FFace& Face : ScreenAtlas::Faces())
		{
			const FBox2D Picture = ScreenAtlas::Coordinates(Face);
			const TConstArrayView<FTrussState> Trusses = Face.Carrier == ECarrier::Rail ? TConstArrayView<FTrussState>(Frame.Rails) : TConstArrayView<FTrussState>(Frame.Flown);
			const FTransform Carrier = Face.Carrier == ECarrier::Fixed ? FTransform::Identity : RigLayout::CarrierTransform(Face.Carrier, Face.CarrierIndex, Trusses[Face.CarrierIndex]);
			double Area = 0.0;

			for (const ConfettiLight::FRegion& Region : Regions)
			{
				if (Picture.IsInside(FVector2D(Region.OnAtlas)))
				{
					const FVector Away = Carrier.InverseTransformPosition(FVector(Region.Place)) - Face.Panel.Centre;
					TestTrue(TEXT("Read where it hangs"), FVector2D(Region.OnAtlas).Equals(ScreenAtlas::CoordinatesAt(Face, FVector2D(Away)), 1e-5));
					Area += Region.Area;
				}
			}

			// The booth's front and the battens' faces to the stage throw their light away from the pieces.
			const bool bIsLeftOut = Face.bIsBack || Face.Panel.Centre.Equals(VenueLayout::BoothScreen().Centre);
			TestEqual(TEXT("The area read, m²"), Area, bIsLeftOut ? 0.0 : Face.Panel.Width * Face.Panel.Height, 1e-3);
		}
	});

	It(TEXT("is the flames' while they burn, two rows to a flame"), [this]() {
		TestTrue(TEXT("None at a moment without fire or flash"), ConfettiLight::FiresOf(Score::FrameAt(20.0)).IsEmpty());
		const TArray<FVector4f> Burning = ConfettiLight::FiresOf(Score::FrameAt(45.4));
		TestTrue(FString::Printf(TEXT("As the drop's flames burn, %d rows"), Burning.Num()), Burning.Num() >= 2 && Burning.Num() % 2 == 0);

		for (int32 Row = 1; Row < Burning.Num(); Row += 2)
		{
			TestTrue(TEXT("Fire is warm and bright"), Burning[Row].X > 100.0f && Burning[Row].X > Burning[Row].Z);
			TestTrue(TEXT("and burns over the stage's lip"), Burning[Row - 1].Y > 1.0f && Burning[Row - 1].Y < 12.0f);
		}
	});

	It(TEXT("is the strobe field's in a flash, two rows to a light, marked as one that a bar throws"), [this]() {
		FShowFrame Frame = Score::FrameAt(20.0);

		for (FStrobeState& Strobe : Frame.Strobes)
		{
			Strobe.Intensity = 1.0;
			Strobe.Flashed = 1.0;
		}

		const TArray<FVector4f> Flash = ConfettiLight::FiresOf(Frame);
		TestEqual(TEXT("Rows, three lights to each of eight rows of strobes"), Flash.Num(), 2 * 3 * StrobeRowCount);

		for (int32 Row = 0; Row + 1 < Flash.Num(); Row += 2)
		{
			TestEqual(TEXT("A strobe's"), Flash[Row].W, 1.0f);
			TestTrue(TEXT("It hangs under the roof"), Flash[Row].Y > 23.0f && Flash[Row].Y < 24.0f);
			TestTrue(TEXT("and is white and bright"), Flash[Row + 1].Y > 10000.0f && FMath::IsNearlyEqual(Flash[Row + 1].X, Flash[Row + 1].Z, 0.35f * Flash[Row + 1].Y));
		}
	});

	It(TEXT("is the lasers' too, each stretch from its aperture between its edges, with the flux it carries"), [this]() {
		TArray<LaserBeams::FBeamLine> Lines;
		LaserBeams::LinesOf(Score::FrameAt(52.0), {}, Lines);
		const TArray<FVector4f> Rows = ConfettiLight::LasersOf(Lines);
		TestTrue(TEXT("The lasers run after the drop"), !Lines.IsEmpty());

		if (!TestEqual(TEXT("Rows"), Rows.Num(), ConfettiLayout::ConfettiLaserRows * Lines.Num()))
		{
			return;
		}

		for (int32 Index = 0; Index < Lines.Num(); ++Index)
		{
			const LaserBeams::FBeamLine& Line = Lines[Index];
			const FVector4f* const Row = &Rows[ConfettiLayout::ConfettiLaserRows * Index];
			const FVector Aperture(Row[0].X, Row[0].Y, Row[0].Z);
			const FIntPoint Run = LaserBeams::RaysOf(Line, Index).Texel;
			TestEqual(TEXT("Where its first edge ends"), StageSpace::PlanPosition(Aperture + Row[0].W * FVector(Row[1].X, Row[1].Y, Row[1].Z)), Line.FromEnd, 0.01f);
			TestEqual(TEXT("Where the other does"), StageSpace::PlanPosition(Aperture + Row[1].W * FVector(Row[2].X, Row[2].Y, Row[2].Z)), Line.ToEnd, 0.01f);
			TestEqual(TEXT("Its run of the reach texture"), FMath::RoundToInt32(Row[2].W), Run.Y * LightReachLayout::ReachWidth + Run.X);
			TestTrue(TEXT("Its flux"), Row[3].X == Line.Flux.R && Row[3].Y == Line.Flux.G && Row[3].Z == Line.Flux.B);
		}
	});

	It(TEXT("leaves no laser out: as many stretches as cross one cell of the air at any moment of the show have their place there"), [this]() {
		using namespace ConfettiLayout;
		const double Radius = 0.5 * FMath::Sqrt(3.0) * ConfettiCellSide;
		int32 Most = 0;
		double At = 0.0;

		for (int32 Quarter = 0; Quarter < FMath::CeilToInt32(4.0 * Score::LoopSeconds); ++Quarter)
		{
			const double Seconds = 0.25 * Quarter;
			TArray<LaserBeams::FBeamLine> Lines;
			LaserBeams::LinesOf(Score::FrameAt(Seconds), {}, Lines);

			for (int32 Cell = 0; Cell < ConfettiCells[0] * ConfettiCells[1] * ConfettiCells[2]; ++Cell)
			{
				const int32 Row = Cell / ConfettiCells[0];
				const int32 Layer = Row / ConfettiCells[1];
				const FVector Place(Cell % ConfettiCells[0] + 0.5, Row % ConfettiCells[1] + 0.5, Layer + 0.5);
				const FVector Middle = FVector(ConfettiGroundLow[0], 0.0, ConfettiGroundLow[1]) + Place * ConfettiCellSide;
				int32 Crossing = 0;

				for (const LaserBeams::FBeamLine& Line : Lines)
				{
					Crossing += IsSwept(Line, Middle, Radius) ? 1 : 0;
				}

				At = Crossing > Most ? Seconds : At;
				Most = FMath::Max(Most, Crossing);
			}
		}

		TestTrue(TEXT("Lasers cross the hall"), Most > 0);
		TestTrue(FString::Printf(TEXT("At %.2f s %d cross one cell, which has room for %d"), At, Most, ConfettiLasersNear), Most <= ConfettiLasersNear);
	});

	It(TEXT("falls on the side of a piece it is seen from: the engine's front is where its face points"), [this]() {
		/**
		 * A corner in the piece's own axes: along its length, across it and out of its face.
		 */
		const auto CornerAt = [](const int32 Corner) {
			return FVector(Corner & 1, (Corner >> 1) & 1, 0.0);
		};

		for (int32 First = 0; First < static_cast<int32>(UE_ARRAY_COUNT(FConfettiCorners::Order)); First += 3)
		{
			const FVector Start = CornerAt(FConfettiCorners::Order[First]);
			const FVector Second = CornerAt(FConfettiCorners::Order[First + 1]) - Start;
			const FVector Third = CornerAt(FConfettiCorners::Order[First + 2]) - Start;
			// The engine takes a triangle's front from its third corner to its second (`FStaticMeshOperations`).
			TestEqual(FString::Printf(TEXT("The front of triangle %d"), First / 3), Third.Cross(Second), FVector::ZAxisVector);
		}
	});

	It(TEXT("is the engine's on one lit surface: where the pixel chose between lit and unlit, no head's light fell on any piece"), [this]() {
		const UMaterial* const Material = LoadObject<UMaterial>(nullptr, *StageAssets::ObjectPath(StageAssets::MaterialPath(StageAssets::ConfettiMaterial)), nullptr, LOAD_NoWarn | LOAD_Quiet);

		if (TestNotNull(TEXT("The material the Generator saved"), Material))
		{
			TestFalse(TEXT("The pixel chooses"), Material->IsShadingModelFromMaterialExpression());
			TestTrue(TEXT("It is a lit surface"), Material->GetShadingModels().HasOnlyShadingModel(MSM_DefaultLit));
		}
	});

	Describe(TEXT("The pieces on the stage"), [this]() {
		BeforeEach([this]() {
			World = UWorld::CreateWorld(EWorldType::Game, false, TEXT("ConfettiLightSpec"));
			GEngine->CreateNewWorldContext(EWorldType::Game).SetCurrentWorld(World);
			Stage = World->SpawnActor<APerihelionStage>();
		});

		AfterEach([this]() {
			GEngine->DestroyWorldContext(World);
			World->DestroyWorld(false);
			World = nullptr;
			Stage = nullptr;
		});

		It(TEXT("are out of ray tracing and cast no shadow of their own"), [this]() {
			const UPerihelionConfettiComponent* const Confetti = Stage->FindComponentByClass<UPerihelionConfettiComponent>();

			if (TestNotNull(TEXT("The confetti"), Confetti))
			{
				TestFalse(TEXT("Ray tracing sees them"), static_cast<bool>(Confetti->bVisibleInRayTracing));
				TestFalse(TEXT("They cast shadows"), static_cast<bool>(Confetti->CastShadow));
				TestFalse(TEXT("They light the hall"), static_cast<bool>(Confetti->bAffectDynamicIndirectLighting));
			}
		});

		It(TEXT("cast theirs through a thing no picture shows, which only the lights' shadows meet"), [this]() {
			const UPerihelionConfettiShadowComponent* const Shadows = Stage->FindComponentByClass<UPerihelionConfettiShadowComponent>();

			if (TestNotNull(TEXT("Their shadows"), Shadows))
			{
				TestTrue(TEXT("No picture shows it"), static_cast<bool>(Shadows->bHiddenInGame));
				TestTrue(TEXT("It casts a shadow all the same"), Shadows->bCastHiddenShadow && Shadows->CastShadow);
				TestTrue(TEXT("The ray-traced scene has it"), static_cast<bool>(Shadows->bVisibleInRayTracing));
				TestFalse(TEXT("The light the hall throws back meets it"), Shadows->bAffectDynamicIndirectLighting || Shadows->bAffectIndirectLightingWhileHidden);
			}
		});

		It(TEXT("keep to the one lighting channel, since a second costs every pixel of the picture"), [this]() {
			TArray<UPrimitiveComponent*> Pieces;
			Stage->GetComponents(Pieces);

			for (const UPrimitiveComponent* const Piece : Pieces)
			{
				TestTrue(*FString::Printf(TEXT("%s is in the first channel alone"), *Piece->GetName()), Piece->LightingChannels.bChannel0 && !Piece->LightingChannels.bChannel1 && !Piece->LightingChannels.bChannel2);
			}
		});
	});
}

#endif
