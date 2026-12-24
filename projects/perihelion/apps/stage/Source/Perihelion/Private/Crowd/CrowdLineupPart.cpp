#include "Crowd/CrowdLineupPart.h"

#include "Components/SpotLightComponent.h"
#include "Engine/SkeletalMesh.h"
#include "HAL/IConsoleManager.h"

#include "Crowd/CrowdLayout.h"
#include "Crowd/CrowdMotion.h"
#include "Crowd/CrowdPose.h"
#include "Crowd/PersonLife.h"
#include "Crowd/PosedMeshComponent.h"
#include "PerihelionCrowd.h"
#include "StageSpace.h"

namespace
{
	using namespace Perihelion;

	/**
	 * Whether the people are lined up, and under which light.
	 */
	TAutoConsoleVariable<int32> Lineup(TEXT("Perihelion.Crowd.Lineup"), 0, TEXT("Lines twelve people up behind the hall for a portrait, read as the game starts: 1 under white light, 2 blue, 3 red, 4 amber, 5 magenta; 0 leaves them out."));

	/**
	 * How far they are turned from the camera.
	 */
	TAutoConsoleVariable<float> LineupTurn(TEXT("Perihelion.Crowd.LineupTurn"), 0.0f, TEXT("How far the lined-up people turn from the camera, degrees: 0 shows their faces, 90 their left side, 180 their backs."));

	/**
	 * What they do with their arms.
	 */
	TAutoConsoleVariable<int32> LineupMotion(TEXT("Perihelion.Crowd.LineupMotion"), -1, TEXT("The motion the lined-up people's arms play, by its number in EPerihelionCrowdMotion, each at a beat of their own; -1 leaves the arms hanging."));

	/**
	 * Which shadows the studio's lamps cast.
	 */
	TAutoConsoleVariable<int32> LineupShadows(TEXT("Perihelion.Crowd.LineupShadows"), 0, TEXT("0 shadows the lined-up people as the show's heads do (by ray tracing, which they are not in), 1 by virtual shadow maps."));

	/**
	 * How many people stand in a row.
	 */
	constexpr int32 PerRow = 6;

	/**
	 * How far apart they stand, metres.
	 */
	constexpr double Apart = 0.44;

	/**
	 * Where the middle of the lower row's eyes is, metres in the stage plan's frame.
	 */
	const FVector Eyes(0.0, 1.65, 200.0);

	/**
	 * How much higher the row behind stands, metres.
	 */
	constexpr double RowRise = 0.4;

	/**
	 * How far behind it stands, metres.
	 */
	constexpr double RowDepth = 0.7;

	/**
	 * How far the eyes lie below the crown, metres.
	 */
	constexpr double EyesBelowCrown = 0.115;

	/**
	 * The light on the faces from the key, lux: a face of a light skin is a third of the image's white.
	 */
	constexpr double KeyLux = 260.0;

	/**
	 * The light a console's number asks for.
	 */
	FLinearColor LightOf(const int32 Number)
	{
		constexpr FLinearColor Colours[] = {FLinearColor(1.0f, 0.95f, 0.88f), FLinearColor(0.05f, 0.18f, 1.0f), FLinearColor(1.0f, 0.03f, 0.04f), FLinearColor(1.0f, 0.42f, 0.06f), FLinearColor(1.0f, 0.06f, 0.75f)};

		return Colours[FMath::Clamp(Number, 1, static_cast<int32>(UE_ARRAY_COUNT(Colours))) - 1];
	}
}

void UPerihelionCrowdLineupPart::Build()
{
}

void UPerihelionCrowdLineupPart::BeginPlay()
{
	Super::BeginPlay();

	const int32 Asked = Lineup.GetValueOnGameThread();

	if (Asked <= 0)
	{
		return;
	}

	Crowd = LoadObject<UPerihelionCrowd>(nullptr, *FString::Printf(TEXT("%s.%s"), *CrowdAssets::Path(CrowdAssets::Crowd), CrowdAssets::Crowd), nullptr, LOAD_NoWarn | LOAD_Quiet);

	if (!Crowd || Crowd->Bodies.IsEmpty())
	{
		return;
	}

	TArray<double> Heights;

	for (const FPerihelionCrowdBody& Body : Crowd->Bodies)
	{
		Heights.Add(Body.TypicalHeightMetres);
	}

	const TArray<CrowdLayout::FPerson> Laid = CrowdLayout::Lay(2026, Heights);

	for (int32 Place = 0; Place < 2 * PerRow; ++Place)
	{
		// Every body of the cast in turn, each as the first of the crowd who has it.
		const int32 Body = Place % Crowd->Bodies.Num();
		int32 Found = 0;
		const CrowdLayout::FPerson* const Person = Laid.FindByPredicate([&](const CrowdLayout::FPerson& Each) {
			return Each.Body == Body && Found++ == Place / Crowd->Bodies.Num();
		});

		if (!Person)
		{
			continue;
		}

		USkeletalMesh& Mesh = *Crowd->Bodies[Body].ActorMesh;
		const double Scale = Person->Height / Crowd->Bodies[Body].HeightMetres;
		const int32 Row = Place / PerRow;
		const FVector Feet(Eyes.X + (Place % PerRow - 0.5 * (PerRow - 1)) * Apart, Eyes.Y + Row * RowRise - (Person->Height - EyesBelowCrown), Eyes.Z - Row * RowDepth);
		UPerihelionPosedMeshComponent& Standing = NewPiece<UPerihelionPosedMeshComponent>(*FString::Printf(TEXT("Lineup%02d"), Place), *this);
		Standing.SetMobility(EComponentMobility::Movable);
		Standing.SetCollisionEnabled(ECollisionEnabled::NoCollision);
		Standing.SetCastShadow(true);
		Standing.bVisibleInRayTracing = false;
		Standing.SetSkinnedAssetAndUpdate(&Mesh);
		// A body of the cast looks along its mesh's +y, which this turn faces toward the audience, where the camera is.
		Standing.SetWorldTransform(FTransform(FRotator(0.0, 90.0 + LineupTurn.GetValueOnGameThread(), 0.0), StageSpace::Position(Feet), FVector(Person->Build * Scale, (0.5 + 0.5 * Person->Build) * Scale, Scale)));

		for (int32 Look = 0; Look < PerihelionCrowdLookCount; ++Look)
		{
			Standing.SetCustomPrimitiveDataFloat(Look, Person->Look[Look]);
		}

		CrowdMotion::FTrackPose Pose;
		Pose.Layers[static_cast<int32>(CrowdAssets::ELayer::Body)] = {.Motion = EPerihelionCrowdMotion::IdleSway, .Beat = 0.5 + 0.61 * Place, .Weight = 1.0};

		if (const int32 Motion = LineupMotion.GetValueOnGameThread(); Motion >= 0 && Motion < PerihelionCrowdMotionCount)
		{
			Pose.Layers[static_cast<int32>(CrowdAssets::ELayer::Arms)] = {.Motion = static_cast<EPerihelionCrowdMotion>(Motion), .Beat = 0.61 * Place, .Weight = 1.0};
		}

		FCrowdPose(*Crowd, Mesh).Evaluate(Pose, false, Standing.BoneSpaceTransforms);
		// Each at a moment of their own, the head kept to the camera.
		PersonLife::FMoment Moment = PersonLife::At(Place, 11.0 + 2.3 * Place, 0.0, 0.2);
		Moment.EyeYaw = 0.25 * (Moment.EyeYaw + Moment.HeadYaw);
		Moment.EyePitch *= 0.5;
		Moment.HeadYaw *= 0.12;
		Moment.HeadPitch *= 0.4;
		Moment.Lids = FMath::Min(Moment.Lids, 0.25);
		PersonLife::FLaidOver(Mesh.GetRefSkeleton()).Apply(Moment, Standing.BoneSpaceTransforms);
		Standing.ShowPose();
		People.Add(&Standing);
	}

	Light(LightOf(Asked));
}

void UPerihelionCrowdLineupPart::Light(const FLinearColor& Colour)
{
	/**
	 * A lamp of the studio.
	 */
	struct FLamp
	{
		/**
		 * Where it hangs from the middle of the people's eyes, metres in the stage plan's frame.
		 */
		FVector From;

		/**
		 * What it gives there against the key.
		 */
		double Share;
	};

	const FLamp Lamps[] = {{FVector(-3.2, 2.6, 4.2), 1.0}, {FVector(4.5, 0.6, 3.6), 0.16}, {FVector(2.6, 2.8, -4.4), 1.1}};

	for (const FLamp& Lamp : Lamps)
	{
		USpotLightComponent& Light = NewPiece<USpotLightComponent>(*FString::Printf(TEXT("LineupLamp%d"), static_cast<int32>(&Lamp - Lamps)), *this);
		Light.SetMobility(EComponentMobility::Movable);
		Light.SetIntensityUnits(ELightUnits::Candelas);
		Light.SetIntensity(static_cast<float>(KeyLux * Lamp.Share * Lamp.From.SizeSquared()));
		Light.SetLightColor(Colour);
		Light.SetOuterConeAngle(35.0f);
		Light.SetInnerConeAngle(20.0f);
		Light.SetAttenuationRadius(3000.0f);
		Light.SetSourceRadius(12.0f);
		Light.SetVolumetricScatteringIntensity(0.0f);
		Light.bAllowMegaLights = true;
		Light.MegaLightsShadowMethod = LineupShadows.GetValueOnGameThread() != 0 ? EMegaLightsShadowMethod::VirtualShadowMap : EMegaLightsShadowMethod::RayTracing;
		Light.SetCastShadows(true);
		Light.SetWorldLocationAndRotation(StageSpace::Position(Eyes + Lamp.From), StageSpace::Direction(-Lamp.From).Rotation());
	}
}
