#include "Misc/AutomationTest.h"

#include "Components/ExponentialHeightFogComponent.h"
#include "Components/InstancedStaticMeshComponent.h"
#include "Engine/Engine.h"
#include "Engine/World.h"
#include "HAL/IConsoleManager.h"
#include "Materials/MaterialParameterCollection.h"
#include "Materials/MaterialParameterCollectionInstance.h"
#include "UObject/Package.h"

#include "Air/AirPart.h"
#include "PerihelionStage.h"
#include "Score.h"
#include "ScreenAtlas.h"
#include "Screens/ScreenCanvas.h"
#include "ShowParameters.h"
#include "StagePart.h"
#include "StageSpace.h"

#if WITH_DEV_AUTOMATION_TESTS

BEGIN_DEFINE_SPEC(FStagePartsSpec, "Perihelion.StageParts", EAutomationTestFlags::ProductFilter | EAutomationTestFlags_ApplicationContextMask)

private:
/**
 * A millimetre in Unreal's centimetres.
 */
static constexpr double Millimetre = 0.1;

/**
 * The world the stage stands in while a test runs.
 */
UWorld* World = nullptr;

/**
 * The stage, built from the Generator's meshes.
 */
APerihelionStage* Stage = nullptr;

/**
 * One of the stage's components by its name.
 */
template <typename TComponent> TComponent* Find(const TCHAR* Name) const
{
	return FindObjectFast<TComponent>(Stage, FName(Name));
}

/**
 * Holds the show at a moment through the stage's own command and ticks
 * the stage once, which hands the frame to its carriers and parts.
 */
void Show(const double Seconds) const
{
	FPerihelionTransport Transport;
	Transport.Seconds = Seconds;
	Transport.bIsPlaying = false;
	Stage->SetTransport(Transport);
	Stage->Tick(0.0f);
}

/**
 * Tests that a component hangs from another.
 */
void TestHangsFrom(const TCHAR* Name, const TCHAR* Parent)
{
	const USceneComponent* const Piece = Find<USceneComponent>(Name);

	if (TestNotNull(Name, Piece))
	{
		TestEqual(FString::Printf(TEXT("%s hangs from"), Name), Piece->GetAttachParent() ? Piece->GetAttachParent()->GetName() : FString(), FString(Parent));
	}
}

/**
 * Tests that a component stands where a rail or flown batten of the design stands: its
 * centre across the stage and along the hall, at a height, tilted about the plan's z.
 */
void TestCarrier(const TCHAR* What, const USceneComponent* Component, const FVector2D& AcrossAndAlong, const Perihelion::FTrussState& Design)
{
	if (!TestNotNull(What, Component))
	{
		return;
	}

	const FTransform Actual = Component->GetComponentTransform();
	const FVector Expected = Perihelion::StageSpace::Position(FVector(AcrossAndAlong.X, Design.Height, AcrossAndAlong.Y));
	const FVector ExpectedAxis = Perihelion::StageSpace::Direction(FVector(FMath::Cos(FMath::DegreesToRadians(Design.Tilt)), FMath::Sin(FMath::DegreesToRadians(Design.Tilt)), 0.0));
	const FVector ActualAxis = Actual.TransformVectorNoScale(Perihelion::StageSpace::Direction(FVector::XAxisVector));
	const double AxisDegrees = FMath::RadiansToDegrees(FMath::Acos(FMath::Clamp(ActualAxis.Dot(ExpectedAxis), -1.0, 1.0)));

	TestTrue(FString::Printf(TEXT("%s at %s, designed at %s"), What, *Actual.GetLocation().ToString(), *Expected.ToString()), Actual.GetLocation().Equals(Expected, Millimetre));
	TestTrue(FString::Printf(TEXT("%s's axis %.3f degrees off the design's tilt of %.3f"), What, AxisDegrees, Design.Tilt), AxisDegrees <= 0.1);
}

/**
 * Tests the number of instances of an instanced piece.
 */
void TestInstances(const TCHAR* Name, const int32 Expected)
{
	const UInstancedStaticMeshComponent* const Piece = Find<UInstancedStaticMeshComponent>(Name);

	if (TestNotNull(FString::Printf(TEXT("%s (the Generator wrote its mesh)"), Name), Piece))
	{
		TestEqual(FString::Printf(TEXT("%s's instances"), Name), Piece->GetInstanceCount(), Expected);
	}
}

/**
 * Tests where one instance of an instanced piece stands in the world.
 */
void TestInstanceAt(const TCHAR* Name, const int32 Instance, const FVector& PlanPosition)
{
	const UInstancedStaticMeshComponent* const Piece = Find<UInstancedStaticMeshComponent>(Name);
	FTransform Actual;

	if (TestNotNull(Name, Piece) && TestTrue(FString::Printf(TEXT("%s has instance %d"), Name, Instance), Piece->GetInstanceTransform(Instance, Actual, true)))
	{
		const FVector Expected = Perihelion::StageSpace::Position(PlanPosition);
		TestTrue(FString::Printf(TEXT("%s %d at %s, designed at %s"), Name, Instance, *Actual.GetLocation().ToString(), *Expected.ToString()), Actual.GetLocation().Equals(Expected, Millimetre));
	}
}

/**
 * Ticks the stage's air parts once, as the world would, so they take the haze's share; answers how many there are.
 */
int32 TickAirParts() const
{
	const TInlineComponentArray<UPerihelionAirPart*> Parts(Stage);

	for (UPerihelionAirPart* const Part : Parts)
	{
		Part->TickComponent(0.0f, LEVELTICK_All, nullptr);
	}

	return Parts.Num();
}

/**
 * What the materials read of a field of the show's collection in the stage's world; -1 where it has none.
 */
float ReadField(const TCHAR* const Field) const
{
	float Value = -1.0f;

	if (const UMaterialParameterCollection* const Collection = Perihelion::ShowParameters::FindCollection())
	{
		World->GetParameterCollectionInstance(Collection)->GetScalarParameterValue(Field, Value);
	}

	return Value;
}

/**
 * Tests that a console switch of the air reaches the field the materials read
 * it from within a tick, and that the field is as designed before and after.
 */
void TestAirSwitch(const TCHAR* const Switch, const TCHAR* const Field)
{
	IConsoleVariable* const Variable = IConsoleManager::Get().FindConsoleVariable(Switch);

	if (!TestNotNull(Switch, Variable))
	{
		return;
	}

	const FString Before = Variable->GetString();
	TickAirParts();
	TestEqual(FString::Printf(TEXT("%s as designed"), Field), ReadField(Field), 1.0f);

	Variable->Set(TEXT("0.25"), ECVF_SetByConsole);
	TickAirParts();
	TestEqual(FString::Printf(TEXT("%s at a quarter"), Field), ReadField(Field), 0.25f);

	Variable->Set(*Before, ECVF_SetByConsole);
	TickAirParts();
	TestEqual(FString::Printf(TEXT("%s given back"), Field), ReadField(Field), 1.0f);
}

END_DEFINE_SPEC(FStagePartsSpec)

void FStagePartsSpec::Define()
{
	using namespace Perihelion;

	BeforeEach([this]() {
		World = UWorld::CreateWorld(EWorldType::Game, false, TEXT("StagePartsSpec"));
		GEngine->CreateNewWorldContext(EWorldType::Game).SetCurrentWorld(World);
		Stage = World->SpawnActor<APerihelionStage>();
	});

	AfterEach([this]() {
		GEngine->DestroyWorldContext(World);
		World->DestroyWorld(false);
		World = nullptr;
		Stage = nullptr;
	});

	Describe(TEXT("The rails and flown battens"), [this]() {
		It(TEXT("stand where the design poses them at two moments of the show, the venue's trusses and the props' clamps alike"), [this]() {
			// Rail 1 stands 20 m house left, 1.75 m behind the centre rail's z of 2.4 for each
			// step out; flown batten 13 is the third bank's house-right 15 m one, at z 8 + 2 × 18.
			const FVector2D Rail1(-20.0, 2.4 - 2.0 * 1.75);
			const FVector2D Flown13(15.0, 8.0 + 2.0 * 18.0);

			// Beat 16, a quarter of the rails' cycle: rail 1 is two steps of .95 rad out in the wave of height and
			// one of 1 rad along in the wave of tilt. The third bank has reached the crown at its high trim,
			// 14.85 + 2 × .35 m, by beat 28.5, which holds bay 1 level about it and leans it 1.32 m over its 10 m.
			Show(7.5);
			TestCarrier(TEXT("Rail 1 at beat 16"), Find<USceneComponent>(TEXT("Rail1")), Rail1, {.Height = 17.6 + 1.45 * -0.32329, .Tilt = 5.4431 * 0.540302});
			Show(13.5);
			TestCarrier(TEXT("Flown batten 13 at beat 28.8"), Find<USceneComponent>(TEXT("Flown13")), Flown13, {.Height = 15.55, .Tilt = -7.5196});

			// Beat 62: the bank hangs halfway to its low trim of 5.298 m and keeps 85 % of its lean.
			Show(29.0625);
			TestCarrier(TEXT("Flown batten 13 at beat 62"), Find<USceneComponent>(TEXT("Flown13")), Flown13, {.Height = 10.424, .Tilt = -6.4020});
		});

		It(TEXT("carry the venue's trusses and the props' clamps, one carrier each"), [this]() {
			TestHangsFrom(TEXT("Rail1Truss"), TEXT("Rail1"));
			TestHangsFrom(TEXT("PropsRail1Clamps"), TEXT("Rail1"));
			TestHangsFrom(TEXT("Flown13Truss"), TEXT("Flown13"));
			TestHangsFrom(TEXT("PropsFlown13Clamps"), TEXT("Flown13"));
		});

		It(TEXT("stay in the picture from every View"), [this]() {
			for (int32 Index = 0; Index < ViewCount; ++Index)
			{
				Stage->SetView({.View = static_cast<EPerihelionView>(Index)});
				Show(10.0);

				TestTrue(FString::Printf(TEXT("Rail 1 from View %d"), Index), Find<USceneComponent>(TEXT("Rail1"))->IsVisible());
				TestTrue(FString::Printf(TEXT("Its truss from View %d"), Index), Find<USceneComponent>(TEXT("Rail1Truss"))->IsVisible());
			}
		});
	});

	Describe(TEXT("The screens"), [this]() {
		It(TEXT("have the canvas their content is drawn on"), [this]() {
			TestNotNull(TEXT("The canvas"), Find<UPerihelionScreenCanvas>(TEXT("ScreenCanvas")));
		});

		It(TEXT("on the rails and flown battens each say where on the atlas their own picture lies"), [this]() {
			/**
			 * Tests that a carrier's screen holds the offset of its own rectangle.
			 */
			const auto TestOffset = [this](const TCHAR* const Name, const FCarrier& Carrier) {
				const UStaticMeshComponent* const Screen = Find<UStaticMeshComponent>(Name);

				if (!TestNotNull(FString::Printf(TEXT("%s (the Generator wrote its mesh)"), Name), Screen))
				{
					return;
				}

				const TConstArrayView<float> Data = Screen->GetCustomPrimitiveData().Data;
				const FVector2D Expected = ScreenAtlas::CarrierOffset(Carrier);

				if (TestTrue(FString::Printf(TEXT("%s holds an offset"), Name), Data.Num() >= ScreenAtlas::CarrierOffsetData + 2))
				{
					const FVector2D Actual(Data[ScreenAtlas::CarrierOffsetData], Data[ScreenAtlas::CarrierOffsetData + 1]);
					TestTrue(FString::Printf(TEXT("%s's offset %s is %s"), Name, *Actual.ToString(), *Expected.ToString()), Actual.Equals(Expected, 1e-6));
				}
			};

			TestOffset(TEXT("Rail1Screen"), FCarrier{ECarrierKind::Rail, 1});
			TestOffset(TEXT("Rail6Screen"), FCarrier{ECarrierKind::Rail, 6});
			TestOffset(TEXT("Flown13Screen"), FCarrier{ECarrierKind::FlownBatten, 13});
		});
	});

	Describe(TEXT("The props"), [this]() {
		It(TEXT("instance every repeated prop the design sheet counts"), [this]() {
			TestInstances(TEXT("BasePads"), 55 + 29);
			TestInstances(TEXT("StageClamps"), 65);
			TestInstances(TEXT("PropsRail0Clamps"), 7);
			TestInstances(TEXT("PropsFlown0Clamps"), 8);
			TestInstances(TEXT("PitUnits"), 40);
			TestInstances(TEXT("Barricades"), 54);
			TestInstances(TEXT("ApronLeads"), 55);
			TestInstances(TEXT("Co2Nozzles"), 6);
			TestInstances(TEXT("PyroJets"), 10);
			TestInstances(TEXT("LaserProjectors"), 6 + 20);
			TestInstances(TEXT("Players"), 4);
			TestInstances(TEXT("PlayerRails"), 2);
			TestInstances(TEXT("MonitorCabinets"), 6);
		});

		It(TEXT("set the pads under the standing heads' pivots and the clamps at the hung heads' pivots"), [this]() {
			Show(0.0);

			TestInstanceAt(TEXT("BasePads"), 0, FVector(-38.4, 2.025 - 0.568, 5.0));
			TestInstanceAt(TEXT("StageClamps"), 0, FVector(-38.4, 18.19, -8.0));

			// Rail 0's first head hangs 83 cm under the rail, 3 × 1.29 m house left of its
			// centre: the rail at rest, 17.6 m up, is level at the show's first frame.
			const FTrussState Rail0 = Score::FrameAt(0.0).Rails[0];
			TestInstanceAt(TEXT("PropsRail0Clamps"), 0,
				FVector(-30.0 - 3.0 * 1.29 * FMath::Cos(FMath::DegreesToRadians(Rail0.Tilt)) + 0.83 * FMath::Sin(FMath::DegreesToRadians(Rail0.Tilt)),
					Rail0.Height - 3.0 * 1.29 * FMath::Sin(FMath::DegreesToRadians(Rail0.Tilt)) - 0.83 * FMath::Cos(FMath::DegreesToRadians(Rail0.Tilt)), -2.85));
			TestInstanceAt(TEXT("PyroJets"), 9, FVector(25.2, 1.63, 5.3));
			TestInstanceAt(TEXT("LaserProjectors"), 0, FVector(-8.4, 4.7, 1.8));
		});
	});

	Describe(TEXT("A stage the map loaded"), [this]() {
		It(TEXT("builds a part again as it begins play, so a game shows what the code builds now rather than what the map saved"), [this]() {
			UPerihelionStagePart* const Venue = Find<UPerihelionStagePart>(TEXT("PerihelionVenuePart"));
			USceneComponent* const Saved = Find<USceneComponent>(TEXT("Rail1Truss"));

			if (!TestNotNull(TEXT("The venue part"), Venue) || !TestNotNull(TEXT("Rail1Truss as built"), Saved))
			{
				return;
			}

			// A map saved before the piece existed: the part's last build left no such piece.
			Saved->DestroyComponent();
			Saved->Rename(nullptr, GetTransientPackage(), REN_DontCreateRedirectors | REN_NonTransactional | REN_DoNotDirty);
			TestNull(TEXT("Rail1Truss before play"), Find<USceneComponent>(TEXT("Rail1Truss")));

			Venue->SetFlags(RF_WasLoaded);
			Venue->BeginPlay();

			const USceneComponent* const Built = Find<USceneComponent>(TEXT("Rail1Truss"));
			TestTrue(TEXT("Rail1Truss built again as the part begins play"), IsValid(Built));
		});
	});

	Describe(TEXT("The air"), [this]() {
		It(TEXT("clears the haze at a share of 0 and keeps the volumetric fog pass, so a frame without haze is drawn by the same pipeline"), [this]() {
			IConsoleVariable* const Haze = IConsoleManager::Get().FindConsoleVariable(TEXT("Perihelion.Air.Haze"));

			if (!TestNotNull(TEXT("Perihelion.Air.Haze"), Haze))
			{
				return;
			}

			const FString Before = Haze->GetString();
			Haze->Set(TEXT("0"), ECVF_SetByConsole);
			Show(10.0);

			const int32 AirParts = TickAirParts();
			const UExponentialHeightFogComponent* const Fog = Find<UExponentialHeightFogComponent>(TEXT("Haze"));
			const UStaticMeshComponent* const Band = Find<UStaticMeshComponent>(TEXT("HazeBand"));

			if (TestEqual(TEXT("Air parts"), AirParts, 1) && TestNotNull(TEXT("The height fog"), Fog) && TestNotNull(TEXT("The haze's band (the Generator wrote its material)"), Band))
			{
				TestTrue(TEXT("The height fog keeps a density, without which the engine leaves out the volumetric fog"), Fog->FogDensity > 0.0f);
				TestTrue(TEXT("The volumetric fog stays on"), Fog->bEnableVolumetricFog);
				TestTrue(TEXT("The band is still drawn"), Band->IsVisible());
			}

			Haze->Set(*Before, ECVF_SetByConsole);
		});

		It(TEXT("thins the haze and evens the mist for every beam that reads the air, as the console says, and gives both back"), [this]() {
			TestAirSwitch(TEXT("Perihelion.Air.Haze"), ShowParameters::Haze);
			TestAirSwitch(TEXT("Perihelion.Air.Mist"), ShowParameters::Mist);
		});
	});
}

#endif
