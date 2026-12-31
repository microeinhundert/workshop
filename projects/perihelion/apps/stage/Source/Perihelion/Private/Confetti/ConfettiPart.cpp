#include "Confetti/ConfettiPart.h"

#include "Engine/TextureRenderTarget2D.h"
#include "Engine/World.h"
#include "HAL/IConsoleManager.h"
#include "Materials/MaterialInterface.h"
#include "Misc/App.h"
#include "SceneViewExtension.h"

#include "Confetti/ConfettiComponent.h"
#include "Confetti/ConfettiPass.h"
#include "Confetti/ConfettiShadowComponent.h"
#include "ConfettiFall.h"
#include "Crowd/CrowdPart.h"
#include "Hall/WorkingLightPart.h"
#include "Light/FrameLight.h"
#include "LightReach.h"
#include "ScreenAtlas.h"
#include "ShowFrame.h"
#include "Stage/ShowAgain.h"
#include "StageAssets.h"
#include "StageSmoke.h"

namespace
{
	using namespace Perihelion;

	/**
	 * Whether the confetti is shown: a switch to see and to measure the stage without it.
	 */
	int32 bIsConfettiShown = 1;

	/**
	 * The switch of `bIsConfettiShown`.
	 */
	FAutoConsoleVariableRef ConfettiShownVariable(TEXT("Perihelion.Confetti.Show"), bIsConfettiShown, TEXT("1 shows the confetti in the air and on the ground, 0 leaves it out."), ShowsAgain());

	/**
	 * Overrides how many pieces a shot throws, to set one count beside another.
	 */
	int32 PiecesInstead = 0;

	/**
	 * The console's name for `PiecesInstead`.
	 */
	FAutoConsoleVariableRef PiecesInsteadVariable(TEXT("Perihelion.Confetti.Pieces"), PiecesInstead, TEXT("How many pieces a shot of confetti throws in place of what the show's cue says, 0 for the cue's."), ShowsAgain());

	/**
	 * Overrides how long ago the shot was, to see the ground as it lies a minute into the show's next run.
	 */
	float AgeInstead = 0.0f;

	/**
	 * The console's name for `AgeInstead`.
	 */
	FAutoConsoleVariableRef AgeInsteadVariable(TEXT("Perihelion.Confetti.Age"), AgeInstead, TEXT("How many seconds ago the last shot of confetti is shown to have been, once the show has fired it, 0 for as long as it was."), ShowsAgain());

	/**
	 * Whether the pieces are counted.
	 */
	int32 bArePiecesCounted = 0;

	/**
	 * The switch of `bArePiecesCounted`.
	 */
	FAutoConsoleVariableRef PiecesCountedVariable(TEXT("Perihelion.Confetti.Count"), bArePiecesCounted, TEXT("1 logs how many pieces of confetti are in the air and how many lie on the ground, as the graphics card counts them."), ShowsAgain());

	/**
	 * How many pieces a shot shows, none where it has not fired.
	 */
	int32 PiecesOf(const FDeviceShot& Shot, const int32 Cued)
	{
		const bool bIsShown = Shot.bHasFired && Shot.SinceFiredSeconds >= 0.0 && bIsConfettiShown != 0;
		return bIsShown ? FMath::Clamp(PiecesInstead > 0 ? PiecesInstead : Cued, 0, ConfettiLayout::ConfettiMost) : 0;
	}
}

void UPerihelionConfettiPart::Build()
{
	Confetti = &NewPiece<UPerihelionConfettiComponent>(TEXT("Confetti"), *this);
	Shadows = &NewPiece<UPerihelionConfettiShadowComponent>(TEXT("ConfettiShadows"), *this);
}

void UPerihelionConfettiPart::BeginPlay()
{
	Super::BeginPlay();
	UMaterialInterface* const Material = LoadObject<UMaterialInterface>(nullptr, *StageAssets::ObjectPath(StageAssets::MaterialPath(StageAssets::ConfettiMaterial)), nullptr, LOAD_NoWarn | LOAD_Quiet);

	if (!Material || !Confetti || !Shadows || !FApp::CanEverRender() || !GetWorld()->IsGameWorld())
	{
		return;
	}

	Material->EnsureIsComplete();
	Screens = LoadObject<UTextureRenderTarget2D>(nullptr, *StageAssets::ObjectPath(StageAssets::TexturePath(ScreenAtlas::Texture)), nullptr, LOAD_NoWarn | LOAD_Quiet);
	SmokeOnLights = LoadObject<UTextureRenderTarget2D>(nullptr, *StageAssets::ObjectPath(StageAssets::TexturePath(StageSmoke::OnLightsTarget)), nullptr, LOAD_NoWarn | LOAD_Quiet);
	const TSharedRef<FConfettiPass, ESPMode::ThreadSafe> Falling = FSceneViewExtensions::NewExtension<FConfettiPass>(GetWorld());
	Confetti->Show(Falling->Draw(), *Material);
	Shadows->Show(Falling->Draw(), *Material);
	Pass = Falling;
}

void UPerihelionConfettiPart::EndPlay(const EEndPlayReason::Type Reason)
{
	Pass.Reset();
	Super::EndPlay(Reason);
}

void UPerihelionConfettiPart::ShowLight(const FShowFrame& Frame, const UPerihelionFrameLight& Light, UPerihelionLightReach& Reach)
{
	if (!Pass)
	{
		return;
	}

	const TSharedPtr<FConfettiPass, ESPMode::ThreadSafe> Falling = StaticCastSharedPtr<FConfettiPass>(Pass);

	// The crowd is laid once every part has begun to play, so the first frame finds it.
	if (!bKnowsPeople)
	{
		const UPerihelionCrowdPart* const Crowd = GetOwner()->FindComponentByClass<UPerihelionCrowdPart>();
		TArray<FVector4f> People;

		for (const CrowdLayout::FPerson& Person : Crowd ? Crowd->Laid() : TConstArrayView<CrowdLayout::FPerson>())
		{
			People.Add(FVector4f(FVector3f(Person.Position), static_cast<float>(Person.Height)));
		}

		Falling->Take(MoveTemp(People));
		bKnowsPeople = true;
	}

	const FConfettiState& Cannons = Frame.Show.Effects.Devices.Confetti;
	FConfettiFrame Fallen = {.Pieces = PiecesOf(Cannons.Shot, Cannons.Pieces),
		.Seconds = AgeInstead > 0.0f ? AgeInstead : Cannons.Shot.SinceFiredSeconds,
		.EarlierPieces = PiecesOf(Cannons.Earlier, Cannons.Pieces),
		.EarlierSeconds = Cannons.Earlier.SinceFiredSeconds,
		.Stage = GetOwner()->GetActorTransform(),
		.bIsCounted = bArePiecesCounted != 0};

	if (Fallen.Pieces > 0 && Light.Images())
	{
		Fallen.Light = ConfettiLight::LightOf(Frame, Light);
		Fallen.Images = Light.Images()->GameThread_GetRenderTargetResource();
		Fallen.Reaches = Reach.Texture().GameThread_GetRenderTargetResource();
		Fallen.SmokeOnLights = SmokeOnLights && !Light.Smoke().IsEmpty() ? SmokeOnLights->GameThread_GetRenderTargetResource() : nullptr;
		Fallen.ScreenAtlas = Screens ? Screens->GameThread_GetRenderTargetResource() : nullptr;
		Fallen.bIsLitWhole = UPerihelionWorkingLightPart::Share() > 0.0;
	}

	Falling->Take(MoveTemp(Fallen));
}
