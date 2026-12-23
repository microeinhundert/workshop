#include "Misc/AutomationTest.h"

#include "Camera/PlayerCameraManager.h"
#include "CineCameraActor.h"
#include "CineCameraComponent.h"
#include "Engine/Engine.h"
#include "Engine/World.h"
#include "GameFramework/PlayerController.h"

#include "Capture/CaptureCamera.h"
#include "Image/CameraLens.h"
#include "PerihelionStage.h"
#include "ViewExposure.h"

#if WITH_DEV_AUTOMATION_TESTS

/**
 * The stage's cine camera in a world that plays, as the engine reads it: how it is exposed from View to View, and which
 * changes reach the renderer as a cut.
 */
BEGIN_DEFINE_SPEC(FStageCameraSpec, "Perihelion.StageCamera", EAutomationTestFlags::ProductFilter | EAutomationTestFlags_ApplicationContextMask)

/**
 * The world the stage plays in while a test runs.
 */
UWorld* World = nullptr;

/**
 * The stage.
 */
APerihelionStage* Stage = nullptr;

/**
 * The player who watches it.
 */
APlayerController* Player = nullptr;

/**
 * The camera the player watches through.
 */
UCineCameraComponent* Lens() const
{
	const ACineCameraActor* const Camera = Cast<ACineCameraActor>(Player->GetViewTarget());

	return Camera ? Camera->GetCineCameraComponent() : nullptr;
}

/**
 * The exposure value the engine's manual exposure takes from a camera's settings as it hands them to a frame, EV100: by
 * its own formula, of the aperture its depth of field has, the shutter and the sensitivity.
 */
static double MeteredEv100(UCineCameraComponent& Camera)
{
	FMinimalViewInfo Seen;
	Camera.GetCameraView(0.0f, Seen);
	const FPostProcessSettings& Settings = Seen.PostProcessSettings;
	const bool bIsPhysical = Settings.bOverride_AutoExposureApplyPhysicalCameraExposure && Settings.AutoExposureApplyPhysicalCameraExposure && Settings.bOverride_CameraISO && Settings.bOverride_CameraShutterSpeed;

	return bIsPhysical && Settings.bOverride_DepthOfFieldFstop ? FMath::Log2(FMath::Square(Settings.DepthOfFieldFstop) * Settings.CameraShutterSpeed * 100.0 / Settings.CameraISO) : 0.0;
}

/**
 * Whether the stage's next frame, watched from a View, reaches the renderer as a cut.
 */
bool IsCutTo(const EPerihelionView View) const
{
	Player->PlayerCameraManager->bGameCameraCutThisFrame = false;
	Stage->SetView({.View = View});
	Stage->Tick(1.0f / 60.0f);

	return Player->PlayerCameraManager->bGameCameraCutThisFrame;
}

END_DEFINE_SPEC(FStageCameraSpec)

void FStageCameraSpec::Define()
{
	using namespace Perihelion;

	Describe(TEXT("in a world that plays"), [this]() {
		BeforeEach([this]() {
			World = UWorld::CreateWorld(EWorldType::Game, false, TEXT("StageCameraSpec"));
			GEngine->CreateNewWorldContext(EWorldType::Game).SetCurrentWorld(World);
			World->InitializeActorsForPlay(FURL());
			Player = World->SpawnActor<APlayerController>();
			Stage = World->SpawnActor<APerihelionStage>();
			Stage->DispatchBeginPlay();

			FPerihelionTransport Transport;
			Transport.Seconds = 47.5;
			Transport.bIsPlaying = false;
			Stage->SetTransport(Transport);
			Stage->Tick(0.0f);
		});

		AfterEach([this]() {
			Stage->Destroy();
			GEngine->DestroyWorldContext(World);
			World->DestroyWorld(false);
			World = nullptr;
			Stage = nullptr;
			Player = nullptr;
		});

		It(TEXT("is exposed for the View it stands at from the frame it is put there on"), [this]() {
			for (const EPerihelionView View : {EPerihelionView::Crane, EPerihelionView::Hall, EPerihelionView::Stage, EPerihelionView::Floor})
			{
				Stage->SetView({.View = View});
				Stage->Tick(0.0f);

				if (TestNotNull(TEXT("The camera the player watches through"), Lens()))
				{
					TestEqual(FString::Printf(TEXT("View %d's EV100 as the engine meters it"), static_cast<int32>(View)), MeteredEv100(*Lens()), ViewExposure::LineUp(View).Ev100(), 0.01);
				}
			}
		});

		// Who follows the camera, as the crowd does to draw the people near it in full, is told of a move once.
		It(TEXT("tells of its move once it sees as wide as it will"), [this]() {
			Stage->SetView({.View = EPerihelionView::Floor});
			Stage->Tick(0.0f);

			if (!TestNotNull(TEXT("The camera the player watches through"), Lens()))
			{
				return;
			}

			double Told = 0.0;
			const FDelegateHandle Heard = Lens()->GetOwner()->GetRootComponent()->TransformUpdated.AddLambda([this, &Told](USceneComponent* /*Moved*/, EUpdateTransformFlags /*Flags*/, ETeleportType /*Teleport*/) {
				Told = Lens()->GetHorizontalFieldOfView();
			});
			Stage->SetView({.View = EPerihelionView::FrontRow});
			Stage->Tick(0.0f);
			Lens()->GetOwner()->GetRootComponent()->TransformUpdated.Remove(Heard);

			TestEqual(TEXT("The field of view as the move was told, degrees"), Told, static_cast<double>(Lens()->GetHorizontalFieldOfView()), 0.01);
			TestTrue(FString::Printf(TEXT("The Front row's %.0f degrees across, over 90"), Told), Told > 90.0);
		});

		It(TEXT("cuts to another View, and moves within one"), [this]() {
			if (!TestNotNull(TEXT("The player's camera"), Player->PlayerCameraManager.Get()))
			{
				return;
			}

			TestTrue(TEXT("From the Floor to In crowd"), IsCutTo(EPerihelionView::InCrowd));
			TestFalse(TEXT("In crowd held"), IsCutTo(EPerihelionView::InCrowd));
			TestTrue(TEXT("To the Crane"), IsCutTo(EPerihelionView::Crane));

			FPerihelionTransport Playing;
			Playing.Seconds = 47.5;
			Stage->SetTransport(Playing);
			TestFalse(TEXT("The Crane swaying"), IsCutTo(EPerihelionView::Crane));
		});
	});

	Describe(TEXT("a capture's close-up"), [this]() {
		It(TEXT("is stopped down for its depth of field and as bright as the View's camera"), [this]() {
			UCineCameraComponent* const Camera = NewObject<UCineCameraComponent>();
			Camera->FocusSettings.FocusMethod = ECameraFocusMethod::Manual;
			CameraLens::Expose(*Camera, ViewExposure::LineUp(EPerihelionView::Booth));
			CameraLens::StopDown(*Camera, FCaptureCamera::Aperture);

			TestEqual(TEXT("The aperture"), Camera->CurrentAperture, 16.0f);
			TestEqual(TEXT("EV100"), MeteredEv100(*Camera), ViewExposure::LineUp(EPerihelionView::Booth).Ev100(), 0.01);
		});
	});
}

#endif
