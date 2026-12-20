#include "StageMap.h"

#include "Camera/CameraActor.h"
#include "Camera/CameraComponent.h"
#include "Components/ExponentialHeightFogComponent.h"
#include "Components/SpotLightComponent.h"
#include "Components/StaticMeshComponent.h"
#include "Engine/ExponentialHeightFog.h"
#include "Engine/PostProcessVolume.h"
#include "Engine/SpotLight.h"
#include "Engine/StaticMeshActor.h"
#include "Engine/World.h"
#include "GameFramework/PlayerStart.h"
#include "Misc/PackageName.h"
#include "UObject/Package.h"

#include "GeneratedAssets.h"
#include "StageMapAssets.h"
#include "StageSpace.h"

namespace Perihelion::StageMap
{
	namespace
	{
		/** One of the rig's spots on the truss: where it hangs and the point on the floor it aims at, in the original's metres, and its colour. */
		struct FTrussSpot
		{
			FVector Position;
			FVector Target;
			FLinearColor Color;
		};

		/** A spot's luminous intensity in candela: about 600 lux where its beam meets the floor 9 m below. */
		constexpr float SpotCandelas = 50000.0f;

		/** The exposure the show is lit for, in stops from the engine's manual exposure; fixed, so a blackout stays black. */
		constexpr float ExposureBias = -3.0f;

		/** Where the audience stands, in the original's metres: at the front of the hall, eye high. */
		const FVector AudiencePosition(0.0, 1.8, 16.0);

		/** Where the audience looks: upstage at the LED wall, slightly up at the rig. */
		const FRotator AudienceRotation(6.0, 0.0, 0.0);

		/** The horizontal field of view in degrees that the original camera's vertical 57 degrees span at 16:9. */
		constexpr float AudienceFieldOfView = 88.0f;

		/** Spawns an actor of a type under a fixed name, so its object path is the same in every run, at a position of the original. */
		template <typename TActor> TActor& Spawn(UWorld& World, const TCHAR* Name, const FVector& OriginalPosition, const FRotator& Rotation = FRotator::ZeroRotator)
		{
			FActorSpawnParameters Parameters;
			Parameters.Name = FName(Name);
			Parameters.NameMode = FActorSpawnParameters::ESpawnActorNameMode::Required_Fatal;
			Parameters.SpawnCollisionHandlingOverride = ESpawnActorCollisionHandlingMethod::AlwaysSpawn;

			TActor* const Actor = World.SpawnActor<TActor>(StageSpace::Position(OriginalPosition), Rotation, Parameters);
			check(Actor);
			Actor->SetActorLabel(Name);

			return *Actor;
		}

		/** Places a mesh at a position of the original. */
		void PlaceMesh(UWorld& World, const TCHAR* Name, UStaticMesh& Mesh, const FVector& OriginalPosition)
		{
			Spawn<AStaticMeshActor>(World, Name, OriginalPosition).GetStaticMeshComponent()->SetStaticMesh(&Mesh);
		}

		/** Hangs a shadow-casting spot at a position of the original, aimed at a point of the original. */
		void HangSpot(UWorld& World, const TCHAR* Name, const FTrussSpot& Spot)
		{
			const FRotator Aim = FRotationMatrix::MakeFromX(StageSpace::Direction(Spot.Target - Spot.Position)).Rotator();
			USpotLightComponent* const Light = Spawn<ASpotLight>(World, Name, Spot.Position, Aim).SpotLightComponent;

			Light->SetMobility(EComponentMobility::Movable);
			Light->SetIntensityUnits(ELightUnits::Candelas);
			Light->SetIntensity(SpotCandelas);
			Light->SetLightColor(Spot.Color);
			Light->SetInnerConeAngle(8.0f);
			Light->SetOuterConeAngle(12.0f);
			Light->SetAttenuationRadius(3000.0f);
			Light->SetCastShadows(true);
		}

		/** Fills the hall with haze that the spots light through volumetric fog. */
		void AddHaze(UWorld& World)
		{
			UExponentialHeightFogComponent* const Fog = Spawn<AExponentialHeightFog>(World, TEXT("Haze"), FVector::ZeroVector).GetComponent();

			Fog->SetFogDensity(0.02f);
			Fog->SetFogHeightFalloff(0.05f);
			Fog->SetFogInscatteringColor(FLinearColor::Black);
			Fog->SetVolumetricFog(true);
			Fog->SetVolumetricFogAlbedo(FColor::White);
		}

		/**
		 * Places the camera the game sees the stage through, which takes over the first player's view at the start, so neither
		 * the pawn nor the mouse moves it.
		 */
		void PlaceAudienceCamera(UWorld& World)
		{
			ACameraActor& Camera = Spawn<ACameraActor>(World, TEXT("AudienceCamera"), AudiencePosition, AudienceRotation);

			Camera.GetCameraComponent()->SetFieldOfView(AudienceFieldOfView);
			Camera.GetCameraComponent()->SetConstraintAspectRatio(false);

			// ACameraActor keeps the player it takes over private and offers no setter: set it as the details panel does.
			FByteProperty* const AutoActivate = CastFieldChecked<FByteProperty>(ACameraActor::StaticClass()->FindPropertyByName(TEXT("AutoActivateForPlayer")));
			AutoActivate->SetPropertyValue_InContainer(&Camera, EAutoReceiveInput::Player0);
		}

		/** Fixes the exposure for the whole map. */
		void FixExposure(UWorld& World)
		{
			APostProcessVolume& Volume = Spawn<APostProcessVolume>(World, TEXT("Exposure"), FVector::ZeroVector);

			Volume.bUnbound = true;
			Volume.Settings.bOverride_AutoExposureMethod = true;
			Volume.Settings.AutoExposureMethod = AEM_Manual;
			Volume.Settings.bOverride_AutoExposureApplyPhysicalCameraExposure = true;
			Volume.Settings.AutoExposureApplyPhysicalCameraExposure = false;
			Volume.Settings.bOverride_AutoExposureBias = true;
			Volume.Settings.AutoExposureBias = ExposureBias;
		}
	}

	TValueOrError<void, FString> Generate(const FString& PackageName, const FStageMapAssets& Assets)
	{
		UPackage* const Package = CreatePackage(*PackageName);
		const FWorldInitializationValues Values = FWorldInitializationValues().CreateAISystem(false).CreateNavigation(false).CreateWorldPartition(false).ShouldSimulatePhysics(false);
		UWorld* const World = UWorld::CreateWorld(EWorldType::Inactive, false, FName(FPackageName::GetShortName(PackageName)), Package, true, ERHIFeatureLevel::Num, &Values);
		World->SetFlags(RF_Public | RF_Standalone);

		PlaceMesh(*World, TEXT("Floor"), Assets.Floor, FVector(0.0, -0.1, -5.0));
		PlaceMesh(*World, TEXT("LedWall"), Assets.LedWall, FVector(0.0, 9.5, -16.9));
		PlaceMesh(*World, TEXT("PillarLeft"), Assets.Pillar, FVector(-11.0, 0.0, -12.0));
		PlaceMesh(*World, TEXT("PillarRight"), Assets.Pillar, FVector(11.0, 0.0, -12.0));
		PlaceMesh(*World, TEXT("SpeakerLeft"), Assets.Speaker, FVector(-14.0, 0.0, -8.0));
		PlaceMesh(*World, TEXT("SpeakerRight"), Assets.Speaker, FVector(14.0, 0.0, -8.0));
		PlaceMesh(*World, TEXT("Truss"), Assets.Truss, FVector(0.0, 9.0, -8.0));

		const FLinearColor Warm(1.0f, 0.78f, 0.55f);
		const FLinearColor Magenta(1.0f, 0.15f, 0.6f);
		const FLinearColor Cyan(0.15f, 0.7f, 1.0f);

		HangSpot(*World, TEXT("SpotFarLeft"), {FVector(-8.0, 8.7, -8.0), FVector(-5.0, 0.0, -11.0), Cyan});
		HangSpot(*World, TEXT("SpotLeft"), {FVector(-4.0, 8.7, -8.0), FVector(-2.5, 0.0, -4.0), Magenta});
		HangSpot(*World, TEXT("SpotCentre"), {FVector(0.0, 8.7, -8.0), FVector(0.0, 0.0, -11.0), Warm});
		HangSpot(*World, TEXT("SpotRight"), {FVector(4.0, 8.7, -8.0), FVector(2.5, 0.0, -4.0), Magenta});
		HangSpot(*World, TEXT("SpotFarRight"), {FVector(8.0, 8.7, -8.0), FVector(5.0, 0.0, -11.0), Cyan});

		AddHaze(*World);
		FixExposure(*World);

		Spawn<APlayerStart>(*World, TEXT("Audience"), AudiencePosition, AudienceRotation);
		PlaceAudienceCamera(*World);

		const TValueOrError<void, FString> Saved = GeneratedAssets::Save(*World);

		World->RemoveFromRoot();
		World->DestroyWorld(false);

		return Saved;
	}
}
