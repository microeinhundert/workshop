#include "Confetti/ConfettiPart.h"

#include "Engine/Texture2D.h"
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
#include "JetLights.h"
#include "Light/LasersPart.h"
#include "Light/RigLightsPart.h"
#include "LightReach.h"
#include "ScreenLuminance.h"
#include "ShowFrame.h"
#include "ShowParameters.h"
#include "Smoke/SmokePart.h"
#include "Stage/ShowAgain.h"
#include "StageAssets.h"
#include "StageHaze.h"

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
	Turbulence = LoadObject<UTexture2D>(nullptr, *StageAssets::ObjectPath(StageAssets::TexturePath(StageAssets::TurbulenceTexture)), nullptr, LOAD_NoWarn | LOAD_Quiet);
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

void UPerihelionConfettiPart::ShowLight(const FShowFrame& Frame, UPerihelionLightReach& Reach)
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
	const UPerihelionRigLightsPart* const Rig = GetOwner()->FindComponentByClass<UPerihelionRigLightsPart>();

	if (Fallen.Pieces > 0 && Rig && Rig->ShownImages())
	{
		UPerihelionSmokePart* const Smoke = GetOwner()->FindComponentByClass<UPerihelionSmokePart>();
		UTextureRenderTarget2D* const LetThrough = Smoke ? Smoke->LetThrough(Frame) : nullptr;
		Fallen.Beams = Rig->LitBeams();
		const UPerihelionLasersPart* const Lasers = GetOwner()->FindComponentByClass<UPerihelionLasersPart>();
		Fallen.Lasers = ConfettiLight::LasersOf(Lasers ? Lasers->LitLines() : TConstArrayView<LaserBeams::FBeamLine>());
		Fallen.BeamExtinction = static_cast<float>(StageHaze::BeamExtinction * StageHaze::Share());
		Fallen.Images = Rig->ShownImages()->GameThread_GetRenderTargetResource();
		Fallen.Reaches = Reach.Texture().GameThread_GetRenderTargetResource();
		Fallen.SmokeOnLights = LetThrough ? LetThrough->GameThread_GetRenderTargetResource() : nullptr;
		Fallen.Regions = ConfettiLight::RegionsOf(Frame);
		Fallen.Fires = ConfettiLight::FiresOf(Frame);
		Fallen.HallNits = JetLights::HallLight(JetLights::LitHeads(Frame)) + JetLights::RoofLight(Frame);
		Fallen.Turbulence = Turbulence ? Turbulence->TextureReference.TextureReferenceRHI : nullptr;
		Fallen.ShowScalars = ShowParameters::ScalarsOf(Frame.Show);
		Fallen.Primary = Frame.Show.Palette.Primary;
		Fallen.Secondary = Frame.Show.Palette.Secondary;
		Fallen.WhiteNits = ScreenLuminance::LedWall * static_cast<float>(Frame.Show.Screens.WallLevel);
		Fallen.bIsLitWhole = UPerihelionWorkingLightPart::Share() > 0.0;
	}

	Falling->Take(MoveTemp(Fallen));
}
