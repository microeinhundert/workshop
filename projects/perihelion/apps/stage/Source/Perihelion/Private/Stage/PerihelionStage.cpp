#include "PerihelionStage.h"

#include "CineCameraActor.h"
#include "CineCameraComponent.h"
#include "Components/SceneComponent.h"
#include "Engine/GameViewportClient.h"
#include "Engine/World.h"
#include "GameFramework/PlayerController.h"
#include "Logging/StructuredLog.h"
#include "Misc/App.h"
#include "Misc/CommandLine.h"
#include "Misc/PackageName.h"

#include "ShowParameters.h"
#include "Stage/Desk.h"
#include "Stage/LaunchSwitches.h"
#include "Stage/StageLog.h"
#include "Stage/StagePartClasses.h"
#include "Stage/StandInShow.h"
#include "Stage/StateSubscriptions.h"
#include "StageAssets.h"
#include "StagePart.h"

DEFINE_LOG_CATEGORY(LogPerihelionStage);

namespace
{
	/** The aspect the lens is chosen for where there is no screen, as in a test: 16:9. */
	constexpr double DefaultAspect = 16.0 / 9.0;

	/** The aspect of the screen a world is shown on, width over height. */
	double ScreenAspect(const UWorld& World)
	{
		FVector2D Size = FVector2D::ZeroVector;

		if (UGameViewportClient* const Viewport = World.GetGameViewport())
		{
			Viewport->GetViewportSize(Size);
		}

		return Size.X > 0.0 && Size.Y > 0.0 ? Size.X / Size.Y : DefaultAspect;
	}

	/** A zoom lens wide and long enough for every view at every zoom, and open enough for a shallow focus. */
	FCameraLensSettings ZoomLens()
	{
		FCameraLensSettings Lens;
		Lens.MinFocalLength = 4.0f;
		Lens.MaxFocalLength = 1000.0f;
		Lens.MinFStop = 1.2f;
		Lens.MaxFStop = 22.0f;

		return Lens;
	}
}

APerihelionStage::APerihelionStage() : Desk(MakeShared<Perihelion::FDesk>()), Subscriptions(MakeShared<Perihelion::FStateSubscriptions>())
{
	PrimaryActorTick.bCanEverTick = true;
	PrimaryActorTick.bStartWithTickEnabled = true;

	SetRootComponent(CreateDefaultSubobject<USceneComponent>(TEXT("Root")));

	for (UClass* const PartClass : Perihelion::StagePartClasses::Discover())
	{
		UPerihelionStagePart* const Part = CastChecked<UPerihelionStagePart>(CreateDefaultSubobject(PartClass->GetFName(), UPerihelionStagePart::StaticClass(), PartClass, true, false));
		Part->SetupAttachment(GetRootComponent());
		Parts.Add(Part);
	}
}

void APerihelionStage::OnConstruction(const FTransform& Transform)
{
	Super::OnConstruction(Transform);

	for (UPerihelionStagePart* const Part : Parts)
	{
		Part->Assemble();
	}
}

void APerihelionStage::BeginPlay()
{
	Super::BeginPlay();

	const Perihelion::FLaunchSwitches Switches = Perihelion::FLaunchSwitches::Parse(FCommandLine::Get());

	for (const FString& Switch : Switches.Unreadable)
	{
		UE_LOGFMT(LogPerihelionStage, Warning, "The stage ignores {Switch}: it names no moment or no view.", Switch);
	}

	FPerihelionTransport Transport;
	Transport.Seconds = Switches.Seconds.Get(Transport.Seconds);
	Transport.bIsPlaying = !Switches.bIsPaused;
	Desk->SetTransport(Transport);

	FPerihelionViewCommand ViewCommand;
	ViewCommand.View = Switches.View.Get(ViewCommand.View);
	Desk->SetView(ViewCommand);

	FActorSpawnParameters SpawnParameters;
	SpawnParameters.Name = TEXT("PerihelionCamera");
	SpawnParameters.Owner = this;
	SpawnParameters.ObjectFlags |= RF_Transient;
	Camera = GetWorld()->SpawnActor<ACineCameraActor>(SpawnParameters);

	UCineCameraComponent* const Lens = Camera->GetCineCameraComponent();
	Lens->SetLensSettings(ZoomLens());
	Lens->SetConstraintAspectRatio(false);
	Lens->bOverrideAspectRatioAxisConstraint = true;
	Lens->SetAspectRatioAxisConstraint(AspectRatio_MaintainYFOV);

	Subscriptions->Start();
	Show();
	PlaceCamera();
}

void APerihelionStage::EndPlay(const EEndPlayReason::Type Reason)
{
	Subscriptions->Stop();

	if (Camera)
	{
		Camera->Destroy();
		Camera = nullptr;
	}

	Super::EndPlay(Reason);
}

void APerihelionStage::Tick(const float DeltaSeconds)
{
	Super::Tick(DeltaSeconds);

	Desk->Advance(DeltaSeconds);
	Show();
	PlaceCamera();
	// The world's time stands still while a capture holds its frame, and a command's change is still pushed then.
	Subscriptions->Publish(Desk->State(), FApp::GetDeltaTime());
}

TConstArrayView<TObjectPtr<UPerihelionStagePart>> APerihelionStage::GetParts() const
{
	return Parts;
}

FString APerihelionStage::ObjectPath()
{
	const FString Map = Perihelion::StageAssets::MapPath;

	return FString::Printf(TEXT("%s.%s:PersistentLevel.%s"), *Map, *FPackageName::GetShortName(Map), ActorName);
}

void APerihelionStage::SetTransport(const FPerihelionTransport& Command)
{
	Desk->SetTransport(Command);
	Show();
}

void APerihelionStage::Release(const FPerihelionRelease& Command)
{
	Desk->Release(Command);
	Show();
}

void APerihelionStage::SetShow(const FPerihelionShowParameters& Command)
{
	Desk->SetShow(Command);
	Show();
}

void APerihelionStage::SetFixtures(const FPerihelionFixtures& Command)
{
	Desk->SetFixtures(Command);
	Show();
}

void APerihelionStage::SetLasers(const FPerihelionLasers& Command)
{
	Desk->SetLasers(Command);
	Show();
}

void APerihelionStage::SetView(const FPerihelionViewCommand& Command)
{
	Desk->SetView(Command);
	Show();
	PlaceCamera();
}

void APerihelionStage::NextAct(const FPerihelionNextAct& Command)
{
	Desk->NextAct(Command);
	Show();
}

FPerihelionStageState APerihelionStage::GetState() const
{
	return Desk->State();
}

void APerihelionStage::Show()
{
	Frame = Perihelion::StandInShow::FrameAt(Desk->Seconds(), Desk->View().View == EPerihelionView::Solo, Desk->Programmer());

	if (UWorld* const World = GetWorld())
	{
		Perihelion::ShowParameters::PushToCollection(*World, Frame.Show);
	}

	for (UPerihelionStagePart* const Part : Parts)
	{
		Part->ApplyFrame(Frame);
	}

	const FPerihelionStageState State = Desk->State();
	Seconds = State.Seconds;
	View = State.View;
	ControlSource = State.ControlSource;
}

void APerihelionStage::PlaceCamera()
{
	UWorld* const World = GetWorld();

	if (!Camera || !World)
	{
		return;
	}

	const FPerihelionViewCommand& ViewCommand = Desk->View();
	const Perihelion::FViewPose Pose = Perihelion::Views::At(ViewCommand.View, Desk->Act(), Desk->Seconds(), ViewCommand.Zoom, ViewCommand.Yaw, ViewCommand.Pitch);
	const Perihelion::FViewLens ViewLens = Perihelion::Views::Lens(Pose, ScreenAspect(*World));
	UCineCameraComponent* const Lens = Camera->GetCineCameraComponent();

	Camera->SetActorTransform(Perihelion::Views::Placement(Pose));

	FCameraFilmbackSettings Filmback;
	Filmback.SensorWidth = ViewLens.SensorWidth;
	Filmback.SensorHeight = ViewLens.SensorHeight;
	Lens->SetFilmback(Filmback);
	Lens->SetCurrentFocalLength(ViewLens.FocalLength);
	Lens->SetCurrentAperture(ViewLens.Aperture);

	FCameraFocusSettings Focus;
	Focus.FocusMethod = ECameraFocusMethod::Manual;
	Focus.ManualFocusDistance = ViewLens.FocusDistance;
	Lens->SetFocusSettings(Focus);

	APlayerController* const Player = World->GetFirstPlayerController();

	if (Player && Player->GetViewTarget() != Camera)
	{
		Player->bAutoManageActiveCameraTarget = false;
		Player->SetViewTarget(Camera);
	}
}
