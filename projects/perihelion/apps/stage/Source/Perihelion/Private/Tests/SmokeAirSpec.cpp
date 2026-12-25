#include "Misc/AutomationTest.h"

#include "Components/StaticMeshComponent.h"
#include "Engine/Engine.h"
#include "Engine/World.h"
#include "Materials/MaterialParameterCollection.h"
#include "Materials/MaterialParameterCollectionInstance.h"
#include "Math/RandomStream.h"

#include "LightReach.h"
#include "PerihelionStage.h"
#include "Score.h"
#include "ShowParameters.h"
#include "Smoke/SmokeFrame.h"
#include "Smoke/SmokePart.h"
#include "SmokePlume.h"
#include "VenueLayout.h"

#if WITH_DEV_AUTOMATION_TESTS

/**
 * The smoke machines' smoke as the stage hangs it in the air: what its pass is handed, and when.
 */
BEGIN_DEFINE_SPEC(FSmokeAirSpec, "Perihelion.SmokeAir", EAutomationTestFlags::ProductFilter | EAutomationTestFlags_ApplicationContextMask)

private:
/**
 * The world the stage stands in while a test runs.
 */
UWorld* World = nullptr;

/**
 * The stage.
 */
APerihelionStage* Stage = nullptr;

/**
 * What a puff still has of its middle's extinction where it ends for the pass that draws it.
 */
static double AtItsRim()
{
	return FMath::Exp(-0.5 * FMath::Square(static_cast<double>(Perihelion::StageSmokeLayout::SmokePuffReach)));
}

/**
 * A puff's extinction at a point: none past its rim.
 */
static double At(const Perihelion::SmokeAir::FSmokePuffData& Puff, const FVector& Point)
{
	const FVector From = Point - FVector(Puff.Middle);
	const double Along = From | FVector(Puff.Axis);
	const double Share = FMath::Exp(-0.5 * ((From.SizeSquared() - Along * Along) / FMath::Square(Puff.Across) + FMath::Square(Along / Puff.Along)));
	return Share > AtItsRim() ? Puff.Extinction * Share : 0.0;
}

/**
 * The extinction at a point of all the puffs that reach it.
 */
static double Reaching(const TConstArrayView<Perihelion::SmokePlume::FPuff> Smoke, const FVector& Point)
{
	double Sum = 0.0;

	for (const Perihelion::SmokePlume::FPuff& Puff : Smoke)
	{
		const double Here = Perihelion::SmokePlume::ExtinctionAt(MakeConstArrayView(&Puff, 1), Point);
		Sum += Here > Puff.Extinction * AtItsRim() ? Here : 0.0;
	}

	return Sum;
}

/**
 * The sum of the puffs a grid lists at a point's cell, and whether the list runs from the smallest on.
 */
static TPair<double, bool> ListedAt(const Perihelion::SmokeAir::FSmokeLists& Lists, const TArray<uint32>& Heads, const int32 (&Cells)[3], const FVector& Point, const TFunctionRef<double(double)>& Share)
{
	using namespace Perihelion::StageSmokeLayout;

	const FIntVector Cell(FMath::FloorToInt32((Point.X - SmokeLow[0]) / SmokeSpan[0] * Cells[0]), FMath::FloorToInt32((Point.Y - SmokeLow[1]) / SmokeSpan[1] * Cells[1]), FMath::FloorToInt32((Point.Z - SmokeLow[2]) / SmokeSpan[2] * Cells[2]));
	const uint32 Head = Heads[(Cell.Z * Cells[1] + Cell.Y) * Cells[0] + Cell.X];
	double Sum = 0.0;
	float Before = 0.0f;
	bool bIsSorted = true;

	for (uint32 Index = 0; Index < Head >> 20U; ++Index)
	{
		const uint32 Listed = Lists.Listed[static_cast<int32>((Head & 0xfffffU) + Index)];
		const Perihelion::SmokeAir::FSmokePuffData& Puff = Lists.Puffs[static_cast<int32>(Listed)];
		Sum += Share(Puff.Across) * At(Puff, Point);
		bIsSorted &= Puff.Across >= Before;
		Before = Puff.Across;
	}

	return {Sum, bIsSorted};
}

/**
 * Whether the show's collection says there is smoke in the air.
 */
float SmokeShown() const
{
	float Value = -1.0f;
	World->GetParameterCollectionInstance(Perihelion::ShowParameters::FindCollection())->GetScalarParameterValue(Perihelion::ShowParameters::Smoke, Value);
	return Value;
}

END_DEFINE_SPEC(FSmokeAirSpec)

void FSmokeAirSpec::Define()
{
	using namespace Perihelion;

	Describe(TEXT("The lists of a frame's puffs"), [this]() {
		It(TEXT("give every point of the air all the smoke that reaches it, the smallest puffs first"), [this]() {
			using namespace StageSmokeLayout;

			// The drop: the columns stand and the bed has spread, so there are puffs of every size.
			const TArray<SmokePlume::FPuff> Smoke = SmokePlume::SmokeIn(Score::FrameAt(50.0).Show.Effects.Devices);
			const SmokeAir::FSmokeLists Lists = SmokeAir::ListsOf(Smoke);

			if (!TestTrue(TEXT("There is smoke"), Smoke.Num() > 100 && Lists.Puffs.Num() == Smoke.Num()))
			{
				return;
			}

			/**
			 * The share of a puff that counts as wide, as the shader has it.
			 */
			const auto Wide = [](const double Across) {
				return FMath::SmoothStep(static_cast<double>(SmokeWideFrom), static_cast<double>(SmokeWideAt), Across);
			};
			const FRandomStream Places(2750);
			double Worst = 0.0;
			bool bAreSorted = true;

			for (int32 Try = 0; Try < 400; ++Try)
			{
				const SmokePlume::FPuff& Near = Smoke[Places.RandHelper(Smoke.Num())];
				const FVector Point = Near.Middle + Near.Across * FVector(Places.FRandRange(-2.0f, 2.0f), Places.FRandRange(-2.0f, 2.0f), Places.FRandRange(-2.0f, 2.0f));

				if (!Lists.Bounds.IsInside(Point))
				{
					continue;
				}

				const TPair<double, bool> Small = ListedAt(Lists, Lists.Bricks, SmokeBricks, Point, [&Wide](const double Across) {
					return 1.0 - Wide(Across);
				});
				const TPair<double, bool> Large = ListedAt(Lists, Lists.Tiles, SmokeTiles, Point, Wide);
				const double Whole = Reaching(Smoke, Point);
				Worst = FMath::Max(Worst, FMath::Abs(Small.Key + Large.Key - Whole) / FMath::Max(Whole, 0.01));
				bAreSorted &= Small.Value && Large.Value;
			}

			// The lists hold numbers of half the precision, and nothing else tells the two sums apart.
			TestTrue(FString::Printf(TEXT("The most a point lacks, %.3f %%"), 100.0 * Worst), Worst < 0.005);
			TestTrue(TEXT("Each list runs from the smallest on"), bAreSorted);
		});

		It(TEXT("are empty where there is no smoke"), [this]() {
			const SmokeAir::FSmokeLists Lists = SmokeAir::ListsOf({});
			TestTrue(TEXT("No puff and no box"), Lists.Puffs.IsEmpty() && Lists.Bricks.IsEmpty() && Lists.Bounds.IsValid == 0);
		});
	});

	It(TEXT("takes the screens' light from regions that cover the LED wall and its ten wings"), [this]() {
		double Area = 0.0;

		for (const SmokeAir::FSmokeRegion& Region : SmokeAir::ScreenRegions())
		{
			Area += Region.Wide * Region.High;
		}

		double Screens = VenueLayout::LedWall().Width * VenueLayout::LedWall().Height;

		for (const VenueLayout::FPanel& Wing : VenueLayout::Wings())
		{
			Screens += Wing.Width * Wing.Height;
		}

		TestEqual(TEXT("Their area, m²"), Area, Screens, 0.1);
	});

	Describe(TEXT("The smoke on the stage"), [this]() {
		BeforeEach([this]() {
			World = UWorld::CreateWorld(EWorldType::Game, false, TEXT("SmokeAirSpec"));
			GEngine->CreateNewWorldContext(EWorldType::Game).SetCurrentWorld(World);
			Stage = World->SpawnActor<APerihelionStage>();
		});

		AfterEach([this]() {
			GEngine->DestroyWorldContext(World);
			World->DestroyWorld(false);
			World = nullptr;
			Stage = nullptr;
		});

		It(TEXT("is drawn, and looked for by what shines in the air, only while there is some"), [this]() {
			UPerihelionSmokePart* const Part = Stage->FindComponentByClass<UPerihelionSmokePart>();
			const UStaticMeshComponent* const Box = FindObjectFast<UStaticMeshComponent>(Stage, TEXT("Smoke"));

			if (!TestNotNull(TEXT("the smoke's part"), Part) || !TestNotNull(TEXT("the box it is drawn on, as the Generator writes it"), Box))
			{
				return;
			}

			Part->ShowFrame(Score::FrameAt(20.0));
			TestFalse(TEXT("The box before the build"), Box->IsVisible());
			TestEqual(TEXT("What the materials are told"), SmokeShown(), 0.0f);
			Part->ShowFrame(Score::FrameAt(47.0));
			TestTrue(TEXT("The box after the drop"), Box->IsVisible());
			TestEqual(TEXT("What the materials are told"), SmokeShown(), 1.0f);
			Part->ShowFrame(Score::FrameAt(5.0));
			TestFalse(TEXT("The box as the show has started over"), Box->IsVisible());
			TestEqual(TEXT("What the materials are told"), SmokeShown(), 0.0f);
			TestFalse(TEXT("It is no solid thing that light could end on"), Box->bVisibleInRayTracing);
		});

		It(TEXT("follows the rays of every light: the smoke's part comes after all that ask for some"), [this]() {
			UPerihelionLightReach* const Reach = Stage->FindComponentByClass<UPerihelionLightReach>();
			const FShowFrame Frame = Score::FrameAt(47.0);
			int32 BeforeSmoke = -1;
			Reach->Forget();

			for (UPerihelionStagePart* const Part : TInlineComponentArray<UPerihelionStagePart*>(Stage))
			{
				Part->ShowFrame(Frame);
			}

			for (UPerihelionStagePart* const Part : TInlineComponentArray<UPerihelionStagePart*>(Stage))
			{
				BeforeSmoke = Part->IsA<UPerihelionSmokePart>() ? Reach->Asked().Num() : BeforeSmoke;
				Part->ShowLight(Frame, *Reach);
			}

			TestTrue(TEXT("Lights ask for rays"), Reach->Asked().Num() > 50);
			TestEqual(TEXT("Asked for before the smoke's turn"), BeforeSmoke, Reach->Asked().Num());
		});
	});
}

#endif
