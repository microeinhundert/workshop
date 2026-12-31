#include "Misc/AutomationTest.h"

#include "Components/InstancedStaticMeshComponent.h"
#include "Components/StaticMeshComponent.h"
#include "Engine/Engine.h"
#include "Engine/World.h"
#include "Materials/MaterialInstanceDynamic.h"

#include "EffectDevices.h"
#include "JetFog.h"
#include "JetLights.h"
#include "Light/CustomData.h"
#include "Light/FrameLight.h"
#include "PerihelionStage.h"
#include "PropsLayout.h"
#include "RigLayout.h"
#include "Score.h"
#include "ShowFrame.h"
#include "StageSpace.h"

#if WITH_DEV_AUTOMATION_TESTS

/**
 * The fog of the CO2 jets: which heads light it, and how the stage shows it.
 */
BEGIN_DEFINE_SPEC(FJetFogSpec, "Perihelion.JetFog", EAutomationTestFlags::ProductFilter | EAutomationTestFlags_ApplicationContextMask)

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
 * A jet's plume as it stands on the plan's origin: a column 4 m tall under a head 1 m round, 5 m up.
 */
static Perihelion::PlumeBlock::FPlume Standing()
{
	return {
		.StemRadius = 0.05,
		.StemSpread = 0.15,
		.StemLength = 4.0,
		.StemExtinction = 100.0,
		.StallLength = 6.0,
		.CapCentre = FVector(0.0, 5.0, 0.0),
		.CapRadius = 1.0,
		.CapHalfHeight = 1.5,
		.CapExtinction = 5.0,
	};
}

/**
 * A head that stands at a place and looks at another.
 */
static Perihelion::JetLights::FJetLight Looking(const FVector& From, const FVector& At, const double TanHalfAngle)
{
	return {
		.Beam = {.Apex = From, .Axis = (At - From).GetSafeNormal(), .TanHalfAngle = TanHalfAngle, .Start = 0.5, .End = 100.0},
		.FlatShare = 0.8,
		.Candelas = FLinearColor(1.0e6f, 1.0e6f, 1.0e6f),
	};
}

/**
 * How many of the jets' boxes the stage shows.
 */
int32 CountShown() const
{
	int32 Shown = 0;

	for (int32 Jet = 0; Jet < Perihelion::JetCount; ++Jet)
	{
		const FName Name(*FString::Printf(TEXT("JetFog%d"), Jet));
		const UStaticMeshComponent* const Box = FindObjectFast<UStaticMeshComponent>(Stage, Name);
		Shown += Box && Box->IsVisible() ? 1 : 0;
	}

	return Shown;
}

/**
 * The heads that shine in a frame.
 */
static TArray<Perihelion::JetLights::FJetLight> LitIn(const Perihelion::FShowFrame& Frame)
{
	UPerihelionFrameLight& Light = *NewObject<UPerihelionFrameLight>();
	Light.WorkOut(Frame, FTransform::Identity);

	return TArray<Perihelion::JetLights::FJetLight>(Light.LitHeads());
}

/**
 * Tests that every head a jet's fog is lit by carries the tile and the direction
 * of its image as the heads' shafts show them now, and that each jet is lit by some.
 */
void TestImagesAreTheShafts(const UInstancedStaticMeshComponent& Beams)
{
	using namespace Perihelion;

	for (int32 Jet = 0; Jet < JetCount; ++Jet)
	{
		const UStaticMeshComponent* const Box = FindObjectFast<UStaticMeshComponent>(Stage, *FString::Printf(TEXT("JetFog%d"), Jet));
		const UMaterialInstanceDynamic* const Fog = Box ? Cast<UMaterialInstanceDynamic>(Box->GetMaterial(0)) : nullptr;

		if (!TestNotNull(*FString::Printf(TEXT("jet %d's fog (the Generator wrote its material)"), Jet), Fog))
		{
			return;
		}

		float Lights = 0.0f;
		Fog->GetScalarParameterValue(FMaterialParameterInfo(JetFog::LightCountParameter), Lights);
		TestTrue(*FString::Printf(TEXT("heads light jet %d"), Jet), Lights > 0.0f);

		for (int32 Light = 0; Light < FMath::RoundToInt32(Lights); ++Light)
		{
			constexpr int32 ImageVector = 3;
			FLinearColor Image;
			Fog->GetVectorParameterValue(FMaterialParameterInfo(*JetFog::LightName(Light * JetFog::VectorsPerLight + ImageVector)), Image);
			const int32 Tile = FMath::RoundToInt32(Image.A);
			const FVector Right = Beams.GetComponentTransform().TransformVectorNoScale(StageSpace::Direction(FVector(Image.R, Image.G, Image.B)));
			bool bIsShown = false;

			for (int32 Head = 0; Head < FixtureCount && !bIsShown; ++Head)
			{
				const TConstArrayView<float> Data = TConstArrayView<float>(Beams.PerInstanceSMCustomData).Slice(Head * RigLights::BeamDataFloats, RigLights::BeamDataFloats);
				bIsShown = FMath::RoundToInt32(Data[RigLights::BeamTileData]) == Tile && FVector(CustomData::Read(Data, RigLights::BeamImageRightData)).Equals(Right, 1e-4);
			}

			TestTrue(*FString::Printf(TEXT("light %d of jet %d has a tile (%d)"), Light, Jet, Tile), Tile >= 0);
			TestTrue(*FString::Printf(TEXT("light %d of jet %d carries a head's image as its shaft shows it"), Light, Jet), bIsShown);
		}
	}
}

END_DEFINE_SPEC(FJetFogSpec)

void FJetFogSpec::Define()
{
	using namespace Perihelion;

	Describe(TEXT("The heads that light a jet"), [this]() {
		It(TEXT("are those whose beams cross it, not those that pass it by, look away or go over it"), [this]() {
			const JetLights::FJetLight Crossing = Looking(FVector(-10.0, 5.0, 0.0), FVector(0.0, 5.0, 0.0), 0.05);
			const JetLights::FJetLight PassingBy = Looking(FVector(-10.0, 5.0, 6.0), FVector(0.0, 5.0, 6.0), 0.05);
			const JetLights::FJetLight LookingAway = Looking(FVector(-10.0, 5.0, 0.0), FVector(-20.0, 5.0, 0.0), 0.05);
			const JetLights::FJetLight Overhead = Looking(FVector(-10.0, 12.0, 0.0), FVector(0.0, 12.0, 0.0), 0.05);
			const JetLights::FJetLight Grazing = Looking(FVector(-10.0, 5.0, 3.0), FVector(0.0, 5.0, 3.0), 0.3);

			TestEqual(TEXT("heads that light it"), JetLights::LightsOn(Standing(), {PassingBy, Crossing, LookingAway, Overhead}).Num(), 1);
			TestEqual(TEXT("a wide wash that grazes it"), JetLights::LightsOn(Standing(), {Grazing}).Num(), 1);
		});

		It(TEXT("are the strongest where more cross it than it can take, by the light that lands on it"), [this]() {
			TArray<JetLights::FJetLight> Lit;

			for (int32 Farther = 11; Farther >= 0; --Farther)
			{
				Lit.Add(Looking(FVector(-6.0 - Farther, 5.0, 0.0), FVector(0.0, 5.0, 0.0), 0.05));
			}

			const TArray<JetLights::FJetLight> Chosen = JetLights::LightsOn(Standing(), Lit);

			if (TestEqual(TEXT("heads chosen of twelve"), Chosen.Num(), 8))
			{
				TestEqual(TEXT("the nearest first, m"), Chosen[0].Beam.Apex.X, -6.0, 1e-6);
				TestEqual(TEXT("the eighth nearest last, m"), Chosen.Last().Beam.Apex.X, -13.0, 1e-6);
			}
		});

		It(TEXT("are found in a frame of the show, each with a beam and light in it, and none whose dimmer is closed"), [this]() {
			FShowFrame Frame = Score::FrameAt(61.0);
			const TArray<JetLights::FJetLight> Lit = LitIn(Frame);
			TestTrue(*FString::Printf(TEXT("%d heads shine"), Lit.Num()), Lit.Num() > 0);

			for (const JetLights::FJetLight& Light : Lit)
			{
				TestTrue(TEXT("a head that shines throws light in a beam"), Light.Candelas.GetLuminance() > 0.0f && Light.Beam.TanHalfAngle > 0.0);
			}

			for (FFixtureState& State : Frame.Fixtures)
			{
				State.Dimmer = 0.0;
			}

			TestEqual(TEXT("heads that shine with every dimmer closed"), LitIn(Frame).Num(), 0);
		});
	});

	Describe(TEXT("A head with a gobo in its gate"), [this]() {
		It(TEXT("glows into the fog beside its beam and into the hall with the light its gobo passes, about half"), [this]() {
			FShowFrame Open = Score::FrameAt(61.0);

			for (FFixtureState& State : Open.Fixtures)
			{
				State.RotatingGobo = 0;
				State.StaticGobo = 0;
				State.Iris = 1.0;
			}

			FShowFrame Broken = Open;

			for (FFixtureState& State : Broken.Fixtures)
			{
				State.RotatingGobo = 1;
			}

			const TArray<JetLights::FJetLight> Whole = LitIn(Open);
			const TArray<JetLights::FJetLight> Half = LitIn(Broken);

			if (TestTrue(TEXT("Heads shine"), !Whole.IsEmpty()) && TestEqual(TEXT("The same heads"), Half.Num(), Whole.Num()))
			{
				TestEqual(TEXT("An open head passes all"), Whole[0].Passes, 1.0);
				TestEqual(TEXT("A gobo passes"), Half[0].Passes, 0.5, 1e-9);
				TestTrue(TEXT("The hall takes less of it"), JetLights::HallLight(Half).GetLuminance() < 0.75f * JetLights::HallLight(Whole).GetLuminance());
			}
		});
	});

	Describe(TEXT("The light on a blasting jet"), [this]() {
		It(TEXT("is that of two heads or more from a third of a second after it fires until its valve closes, so no jet stands black"), [this]() {
			for (int32 Step = 0; Step < 48; ++Step)
			{
				const double Seconds = 60.35 + Step / 30.0;
				const FShowFrame Frame = Score::FrameAt(Seconds);
				const TArray<JetLights::FJetLight> Lit = LitIn(Frame);

				for (int32 Jet = 0; Jet < JetCount; ++Jet)
				{
					const FVector Outlet = PropsLayout::Co2Outlets()[Jet];
					const TOptional<PlumeBlock::FPlume> Plume = PlumeBlock::JetPlumeAt(Frame.Show.Effects.Devices.Co2Jets[Jet].Shot, Outlet);

					if (TestTrue(*FString::Printf(TEXT("jet %d blasts at %.2f s"), Jet, Seconds), Plume.IsSet()))
					{
						const int32 Heads = JetLights::LightsOn(*Plume, Lit).Num();
						TestTrue(*FString::Printf(TEXT("%d heads on jet %d at %.2f s"), Heads, Jet, Seconds), Heads >= 2);
					}
				}
			}
		});

		It(TEXT("has what the hall scatters of every head's: none with the heads out, 1.52 nits of 126,000 lumens"), [this]() {
			// Between the stands and under the rigging grid the hall is a box of 66 by 24 by 99 m.
			const JetLights::FJetLight Head = {.Lumens = FLinearColor(1.26e5f, 1.26e5f, 1.26e5f)};

			TestEqual(TEXT("nits with the heads out"), JetLights::HallLight({}).GetLuminance(), 0.0f);
			TestEqual(TEXT("nits of one head"), JetLights::HallLight({Head}).GetLuminance(), 1.52f, 0.01f);
			TestEqual(TEXT("nits of two"), JetLights::HallLight({Head, Head}).GetLuminance(), 3.05f, 0.02f);
		});
	});

	Describe(TEXT("The jets' fog on the stage"), [this]() {
		BeforeEach([this]() {
			World = UWorld::CreateWorld(EWorldType::Game, false, TEXT("JetFogSpec"));
			GEngine->CreateNewWorldContext(EWorldType::Game).SetCurrentWorld(World);
			Stage = World->SpawnActor<APerihelionStage>();
		});

		AfterEach([this]() {
			GEngine->DestroyWorldContext(World);
			World->DestroyWorld(false);
			World = nullptr;
			Stage = nullptr;
		});

		It(TEXT("stands over each jet that blasts, lit by heads of the frame, and is gone once spent"), [this]() {
			TestEqual(TEXT("jets with fog before any fires"), CountShown(), 0);

			// Act 4 blasts every jet from 60 s on.
			Stage->ShowParts(Score::FrameAt(61.0));
			TestEqual(TEXT("jets with fog a second into the blast"), CountShown(), 6);

			FShowFrame Spent = Score::FrameAt(61.0);

			for (FCo2JetState& Jet : Spent.Show.Effects.Devices.Co2Jets)
			{
				Jet.Shot.SinceFiredSeconds = 30.0;
			}

			Stage->ShowParts(Spent);
			TestEqual(TEXT("jets with fog half a minute on"), CountShown(), 0);
		});

		It(TEXT("hands each jet its own plume and the heads that cross it"), [this]() {
			const UStaticMeshComponent* const Box = FindObjectFast<UStaticMeshComponent>(Stage, TEXT("JetFog4"));

			if (!TestNotNull(TEXT("the fifth jet's box"), Box))
			{
				return;
			}

			FShowFrame Frame = Score::FrameAt(61.0);

			for (int32 Jet = 0; Jet < JetCount; ++Jet)
			{
				// Only the third and the fifth jet have fog, so the fifth's is the second plume of the block.
				Frame.Show.Effects.Devices.Co2Jets[Jet].Shot.bHasFired = Jet == 2 || Jet == 4;
			}

			Stage->ShowParts(Frame);
			const UMaterialInstanceDynamic* const Fog = Cast<UMaterialInstanceDynamic>(Box->GetMaterial(0));

			if (TestNotNull(TEXT("the fog's material"), Fog))
			{
				float Plume = -1.0f;
				Fog->GetScalarParameterValue(FMaterialParameterInfo(JetFog::PlumeParameter), Plume);
				TestEqual(TEXT("the plume it draws"), Plume, 1.0f);
			}
		});

		It(TEXT("takes the images of the heads that cross it from the frame it is shown in, though that is the only one, as in a held show"), [this]() {
			const UInstancedStaticMeshComponent* const Beams = FindObjectFast<UInstancedStaticMeshComponent>(Stage, TEXT("FixtureBeams"));

			if (!TestNotNull(TEXT("the heads' shafts"), Beams))
			{
				return;
			}

			FPerihelionFixtures Gobos;

			for (int32 Group = 0; Group < FixtureGroupCount; ++Group)
			{
				FPerihelionFixture& Entry = Gobos.Fixtures.AddDefaulted_GetRef();
				Entry.Group = static_cast<EPerihelionFixtureGroup>(Group);
				Entry.Parameters.RotatingGobo = FPerihelionCounts::Hard(1);
				Entry.Parameters.RotatingGoboAngle = FPerihelionNumbers::Hard(0.0);
			}

			// The jump lands the wheels where the command has them; after it they would still turn in the first frame.
			Stage->SetFixtures(Gobos);
			Stage->SetTransport({.Seconds = 61.0, .bIsPlaying = false});
			Stage->Tick(1.0f / 30.0f);

			TestEqual(TEXT("jets with fog"), CountShown(), 6);
			TestImagesAreTheShafts(*Beams);
		});
	});
}

#endif
