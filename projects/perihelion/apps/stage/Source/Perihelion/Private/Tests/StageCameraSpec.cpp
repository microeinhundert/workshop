#include "Misc/AutomationTest.h"

#include "Camera/PlayerCameraManager.h"
#include "CineCameraActor.h"
#include "CineCameraComponent.h"
#include "Engine/Engine.h"
#include "Engine/World.h"
#include "GameFramework/PlayerController.h"
#include "HAL/IConsoleManager.h"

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

private:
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
 * The grain the engine lays over the picture watched from a View, its shares of the shadows, the middle tones and the
 * highlights, as the camera hands them to the stage's next frame; none where the camera leaves them to the volume.
 */
FVector GrainFrom(const EPerihelionView View) const
{
	Stage->SetView({.View = View});
	Stage->Tick(1.0f / 60.0f);
	FMinimalViewInfo Seen;
	Lens()->GetCameraView(0.0f, Seen);
	const FPostProcessSettings& Settings = Seen.PostProcessSettings;
	const bool bIsSet = Settings.bOverride_FilmGrainIntensity && Settings.bOverride_FilmGrainIntensityShadows && Settings.bOverride_FilmGrainIntensityMidtones && Settings.bOverride_FilmGrainIntensityHighlights;

	return bIsSet ? Settings.FilmGrainIntensity * FVector(Settings.FilmGrainIntensityShadows, Settings.FilmGrainIntensityMidtones, Settings.FilmGrainIntensityHighlights) : FVector::ZeroVector;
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

		It(TEXT("is noisier at more gain, in the shadows above all: the Hall at ISO 8,000 over the Stage at 6,400 over the Floor at 3,200"), [this]() {
			const FVector Floor = GrainFrom(EPerihelionView::Floor);
			const FVector Deck = GrainFrom(EPerihelionView::Stage);
			const FVector Hall = GrainFrom(EPerihelionView::Hall);

			for (const FVector& Grain : {Floor, Deck, Hall})
			{
				TestTrue(*FString::Printf(TEXT("Shadows, middle tones and highlights: %s"), *Grain.ToString()), Grain.X > Grain.Y && Grain.Y > Grain.Z && Grain.Z > 0.0);
			}

			TestTrue(TEXT("The Stage over the Floor"), Deck.X > Floor.X && Deck.Y > Floor.Y && Deck.Z > Floor.Z);
			TestTrue(TEXT("The Hall over the Stage"), Hall.X > Deck.X && Hall.Y > Deck.Y && Hall.Z > Deck.Z);
		});

		It(TEXT("is noisier where its ride takes gain, as in the hall's working light, and no noisier where the iris takes it, as in the breakdown"), [this]() {
			const FVector LinedUp = GrainFrom(EPerihelionView::Crane);

			FPerihelionTransport Breakdown;
			Breakdown.Seconds = 22.0;
			Breakdown.bIsPlaying = false;
			Stage->SetTransport(Breakdown);
			TestTrue(TEXT("There is noise at the line-up"), LinedUp.X > 0.0);
			TestTrue(TEXT("In the breakdown, a stop open on the iris"), GrainFrom(EPerihelionView::Crane).Equals(LinedUp, 1e-6));

			IConsoleVariable* const WorkingLight = IConsoleManager::Get().FindConsoleVariable(TEXT("Perihelion.WorkingLight"));

			if (TestNotNull(TEXT("The working light's variable"), WorkingLight))
			{
				// A jump lands on the ride's end; the stage reads the light as it ticks.
				WorkingLight->Set(TEXT("1"), ECVF_SetByConsole);
				Stage->Tick(0.0f);
				Breakdown.Seconds = 23.0;
				Stage->SetTransport(Breakdown);
				const FVector Opened = GrainFrom(EPerihelionView::Crane);
				WorkingLight->Set(TEXT("0"), ECVF_SetByConsole);
				TestTrue(*FString::Printf(TEXT("In the working light, a stop on the gain: %s over %s"), *Opened.ToString(), *LinedUp.ToString()), Opened.X > 1.3 * LinedUp.X && Opened.Z > 1.2 * LinedUp.Z);
			}
		});

		It(TEXT("shows an eye the same faint grain in every tone, however far it has adapted"), [this]() {
			const FVector Crowd = GrainFrom(EPerihelionView::InCrowd);
			const FVector Row = GrainFrom(EPerihelionView::FrontRow);

			TestTrue(TEXT("In crowd"), Crowd.Equals(FVector(0.04), 1e-6));
			TestTrue(TEXT("Front row, at twice the sensitivity"), Row.Equals(FVector(0.04), 1e-6));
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
			TestFalse(TEXT("The Crane on its way"), IsCutTo(EPerihelionView::Crane));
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
