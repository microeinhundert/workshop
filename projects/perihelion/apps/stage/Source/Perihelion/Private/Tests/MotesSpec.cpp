#include "Misc/AutomationTest.h"

#include "Components/StaticMeshComponent.h"
#include "Engine/Engine.h"
#include "Engine/World.h"

#include "Air/MotesPart.h"
#include "Light/CustomData.h"
#include "Motes.h"
#include "PerihelionStage.h"
#include "Score.h"
#include "StageHaze.h"

#if WITH_DEV_AUTOMATION_TESTS

/**
 * The dust that shows in the beams near a camera: how much of it the
 * air holds, how it drifts, and which lights it is held against.
 */
BEGIN_DEFINE_SPEC(FMotesSpec, "Perihelion.Motes", EAutomationTestFlags::ProductFilter | EAutomationTestFlags_ApplicationContextMask)

private:
/**
 * The world the stage stands in while a test runs.
 */
UWorld* World = nullptr;

/**
 * The stage, built from the Generator's meshes.
 */
APerihelionStage* Stage = nullptr;

/**
 * A moving head's beam straight up from a place, 8° wide, 20 m long.
 */
static Perihelion::RigLights::FHeadBeam BeamUpFrom(const FVector& Lens)
{
	Perihelion::RigLights::FHeadBeam Beam;
	Beam.TanHalfAngle = FMath::Tan(FMath::DegreesToRadians(4.0));
	Beam.Start = 0.139 / Beam.TanHalfAngle;
	Beam.End = Beam.Start + 20.0;
	Beam.Apex = Lens - Beam.Start * FVector::YAxisVector;
	Beam.Axis = FVector::YAxisVector;
	return Beam;
}

/**
 * What that beam's instance holds at an intensity, candela, with a head's number.
 */
static TArray<float> DataOf(const float Candelas, const float Head)
{
	TArray<float> Data;
	Data.Init(0.0f, Perihelion::RigLights::BeamDataFloats);
	Perihelion::CustomData::Write(Data, Perihelion::RigLights::BeamIntensityData, FVector3f(Candelas));
	Data[Perihelion::RigLights::BeamHeadData] = Head;
	return Data;
}

/**
 * Shows the motes before a camera, and says whether any are drawn.
 */
bool AreShownBefore(const FVector& Camera, const FVector& Looking) const
{
	Stage->FindComponentByClass<UPerihelionMotesPart>()->ShowBefore(Camera, Looking);
	const UStaticMeshComponent* const Dust = FindObjectFast<UStaticMeshComponent>(Stage, TEXT("Motes"));
	return Dust != nullptr && Dust->IsVisible();
}

END_DEFINE_SPEC(FMotesSpec)

void FMotesSpec::Define()
{
	using namespace Perihelion;

	It(TEXT("hangs as many motes in the air as a room that no filter keeps clean holds, fewer the larger they are"), [this]() {
		// ISO 14644-1's class 9, room air: 293,000 particles of 5 µm and more a cubic metre, falling as the 2.08 power
		// of their size, which leaves about 570 of a tenth of a millimetre.
		const double Tenth = Motes::NumberPerCubicMetre(100e-6);
		TestTrue(FString::Printf(TEXT("%.0f a cubic metre of a tenth of a millimetre and more, 300 to 1,100"), Tenth), Tenth >= 300.0 && Tenth <= 1100.0);
		TestEqual(TEXT("A quarter as many twice as large"), Motes::NumberPerCubicMetre(200e-6) / Tenth, 0.237, 0.01);
		TestEqual(TEXT("The design's motes in one block"), StageMoteLayout::MoteCount, 79000);
	});

	It(TEXT("drifts with the haze, whole blocks in a loop, so no mote jumps as the show starts over"), [this]() {
		const FVector Drift = FVector(StageMoteLayout::MoteDrift[0], StageMoteLayout::MoteDrift[1], StageMoteLayout::MoteDrift[2]) * StageMoteLayout::MoteBlock / Score::LoopSeconds;
		TestTrue(FString::Printf(TEXT("%.2f m/s, 0.1 to 0.35 as the haze"), Drift.Size()), Drift.Size() >= 0.1 && Drift.Size() <= 0.35);
		TestTrue(TEXT("Toward the audience"), Drift.Z > 0.1);
	});

	Describe(TEXT("the lights"), [this]() {
		It(TEXT("are the beams that cross the block of air the camera looks into, lit ones alone"), [this]() {
			// A camera 2 m up at the plan's zero line that looks at the audience: its block is about 1.9 m before it.
			Motes::FMoteLights Lights(Motes::MiddleBefore(FVector(0.0, 2.0, 0.0), FVector::ZAxisVector));

			Lights.Take(BeamUpFrom(FVector(0.0, 0.5, 2.0)), DataOf(1000.0f, 3.0f));
			TestEqual(TEXT("A beam before the lens"), Lights.Num(), 1);
			Lights.Take(BeamUpFrom(FVector(12.0, 0.5, 2.0)), DataOf(1000.0f, 4.0f));
			TestEqual(TEXT("And one 12 m to its side"), Lights.Num(), 1);
			Lights.Take(BeamUpFrom(FVector(0.5, 0.5, 2.0)), DataOf(0.0f, 5.0f));
			TestEqual(TEXT("And a dark one before the lens"), Lights.Num(), 1);
			TestEqual(TEXT("The row's head"), Lights.Texels()[StageMoteLayout::MoteLightTexels - 1].W, 3.0f);
		});

		It(TEXT("hold a laser's light beside the heads', told apart by its last number"), [this]() {
			Motes::FMoteLights Lights(FVector(0.0, 3.0, 20.0));
			TArray<float> Data;
			Data.Init(1.0f, LaserBeams::InstanceDataFloats);

			LaserBeams::FBeamLine Line;
			Line.Start = FVector(0.0, 4.0, 0.0);
			Line.FromEnd = FVector(-1.0, 3.0, 60.0);
			Line.ToEnd = FVector(1.0, 3.0, 60.0);
			Line.Flux = FLinearColor(100.0f, 0.0f, 0.0f);
			Lights.Take(Line, Data);
			TestEqual(TEXT("A sheet over the camera"), Lights.Num(), 1);
			TestTrue(TEXT("Marked as a laser's"), Lights.Texels()[StageMoteLayout::MoteLightTexels - 1].W < 0.0f);

			Line.Start.X = Line.FromEnd.X = Line.ToEnd.X = 30.0;
			Lights.Take(Line, Data);
			TestEqual(TEXT("And one 30 m to its side"), Lights.Num(), 1);
		});

		It(TEXT("are the strongest where more cross the block than there is room for"), [this]() {
			Motes::FMoteLights Lights(FVector(0.0, 2.0, 0.0));

			for (int32 Head = 0; Head < StageMoteLayout::MoteLights + 20; ++Head)
			{
				Lights.Take(BeamUpFrom(FVector(0.0, 0.5, 0.0)), DataOf(100.0f + static_cast<float>(Head), static_cast<float>(Head)));
			}

			TestEqual(TEXT("Lights"), Lights.Num(), StageMoteLayout::MoteLights);
			TestEqual(TEXT("The first row's head"), Lights.Texels()[StageMoteLayout::MoteLightTexels - 1].W, static_cast<float>(StageMoteLayout::MoteLights + 19));
		});
	});

	Describe(TEXT("the part"), [this]() {
		BeforeEach([this]() {
			World = UWorld::CreateWorld(EWorldType::Game, false, TEXT("MotesSpec"));
			GEngine->CreateNewWorldContext(EWorldType::Game).SetCurrentWorld(World);
			Stage = World->SpawnActor<APerihelionStage>();
		});

		AfterEach([this]() {
			GEngine->DestroyWorldContext(World);
			World->DestroyWorld(false);
			World = nullptr;
			Stage = nullptr;
		});

		It(TEXT("draws the dust where a beam crosses the air before the camera, and nothing where none does"), [this]() {
			const TInlineComponentArray<UPerihelionStagePart*> Parts(Stage);

			// The opening's first cue, under which the apron's heads shine up from the stage's lip.
			for (UPerihelionStagePart* const Part : Parts)
			{
				Part->ShowFrame(Score::FrameAt(6.1));
			}

			TestTrue(TEXT("A camera 3 m before the apron"), AreShownBefore(FVector(0.0, 3.0, 8.0), -FVector::ZAxisVector));
			TestFalse(TEXT("A camera high in the stands, past the last beam's end, that looks at the back wall"), AreShownBefore(FVector(47.0, 20.0, 60.0), FVector::ZAxisVector));
		});

		It(TEXT("keeps the dust out of the ray-traced scene and of every shadow"), [this]() {
			const UStaticMeshComponent* const Dust = FindObjectFast<UStaticMeshComponent>(Stage, TEXT("Motes"));

			if (TestNotNull(TEXT("The dust (the Generator wrote its mesh)"), Dust))
			{
				TestFalse(TEXT("Seen by the light's rays"), Dust->bVisibleInRayTracing);
				TestFalse(TEXT("Casts a shadow"), Dust->CastShadow);
			}
		});
	});
}

#endif
