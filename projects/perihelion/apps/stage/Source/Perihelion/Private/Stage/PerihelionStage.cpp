#include "PerihelionStage.h"

#include "AudioDevice.h"
#include "Camera/PlayerCameraManager.h"
#include "CineCameraActor.h"
#include "CineCameraComponent.h"
#include "Components/SceneComponent.h"
#include "Engine/GameViewportClient.h"
#include "Engine/World.h"
#include "GameFramework/PlayerController.h"
#include "Logging/StructuredLog.h"
#include "Materials/MaterialParameterCollection.h"
#include "Materials/MaterialParameterCollectionInstance.h"
#include "Misc/AgentMode.h"
#include "Misc/App.h"
#include "Misc/CommandLine.h"
#include "Misc/PackageName.h"
#include "Misc/RunResult.h"
#include "SceneViewExtension.h"

#include "Capture/RenderedSize.h"
#include "Hall/WorkingLightPart.h"
#include "HallSound/AnnouncementFetch.h"
#include "HallSound/HallSoundComponent.h"
#include "HallSound/OpeningCues.h"
#include "HallSound/SoundConductor.h"
#include "Image/CameraLens.h"
#include "Image/SensorNoise.h"
#include "Light/RigLightsPart.h"
#include "LightReach.h"
#include "Screens/ScreenCanvas.h"
#include "Screens/ScreenPictures.h"
#include "ShowParameters.h"
#include "Stage/Desk.h"
#include "Stage/DrawingMessage.h"
#include "Stage/DrawingQueue.h"
#include "Stage/KeptSettings.h"
#include "Stage/LaunchSwitches.h"
#include "Stage/MaterialFallbacks.h"
#include "Stage/OpeningNames.h"
#include "Stage/RemoteControlGuard.h"
#include "Stage/StageLog.h"
#include "Stage/StagePartClasses.h"
#include "Stage/StateSubscriptions.h"
#include "Stage/StoredPresets.h"
#include "StageAssets.h"
#include "StagePart.h"
#include "StageSpace.h"
#include "ViewExposure.h"
#include "Warning/FlashWarningHost.h"

DEFINE_LOG_CATEGORY(LogPerihelionStage);

namespace
{
	using namespace Perihelion;

	/**
	 * The aspect the lens is chosen for where there is no screen, as in a test: 16:9.
	 */
	constexpr double DefaultAspect = 16.0 / 9.0;

	/**
	 * The aspect of the screen a world is shown on, width over height.
	 */
	double ScreenAspect(const UWorld& World)
	{
		FVector2D Size = FVector2D::ZeroVector;

		if (const UGameViewportClient* const Viewport = World.GetGameViewport())
		{
			Viewport->GetViewportSize(Size);
		}

		return Size.X > 0.0 && Size.Y > 0.0 ? Size.X / Size.Y : DefaultAspect;
	}

	/**
	 * Whether a person may be watching a world: the game's own, drawn in a window, and no unattended run's.
	 */
	bool IsWatched(const UWorld& World)
	{
		return World.WorldType == EWorldType::Game && World.GetGameViewport() != nullptr && FApp::CanEverRender() && !UE::AgentMode::IsEnabled();
	}

	/**
	 * A zoom lens wide and long enough for every view at every zoom, and open enough for a shallow focus.
	 */
	FCameraLensSettings ZoomLens()
	{
		FCameraLensSettings Lens;
		Lens.MinFocalLength = 4.0f;
		Lens.MaxFocalLength = 1000.0f;
		Lens.MinFStop = 1.2f;
		Lens.MaxFStop = 22.0f;
		Lens.DiaphragmBladeCount = FViewLens().DiaphragmBladeCount;

		return Lens;
	}

	/**
	 * A carrier's transform in Unreal's world, relative to the stage's root, for its state.
	 */
	FTransform CarrierPose(const ECarrier Carrier, const int32 Index, const FTrussState& State)
	{
		return StageSpace::Transform(RigLayout::CarrierTransform(Carrier, Index, State));
	}

	/**
	 * Moves the carriers whose state differs from the one shown, every one where none was shown yet.
	 */
	template <uint32 Count> void MoveCarriers(const ECarrier Carrier, const TConstArrayView<TObjectPtr<USceneComponent>> Roots, const TStaticArray<FTrussState, Count>& Shown, const TStaticArray<FTrussState, Count>& Next, const bool bIsFirst)
	{
		for (int32 Index = 0; Index < static_cast<int32>(Count); ++Index)
		{
			if (bIsFirst || !(Shown[Index] == Next[Index]))
			{
				Roots[Index]->SetRelativeTransform(CarrierPose(Carrier, Index, Next[Index]));
			}
		}
	}
}

APerihelionStage::APerihelionStage() : Desk(MakeShared<FDesk>())
{
	Drawings = MakeShared<FDrawingQueue>([this](const TConstArrayView<FScreenDrawings::FBuilt> Built) -> FDrawingQueue::FOutcome {
		if (TOptional<RemoteControlGuard::FRefusal> Refusal = RemoteControlGuard::RefusalOf(Built, StoredPresets()))
		{
			return MakeError(MoveTemp(*Refusal));
		}

		return MakeValue(FPerihelionAnswer{Desk->StoreScreenDrawings(Built)});
	});

	PrimaryActorTick.bCanEverTick = true;
	PrimaryActorTick.bStartWithTickEnabled = true;

	USceneComponent* const Root = CreateDefaultSubobject<USceneComponent>(TEXT("Root"));
	SetRootComponent(Root);

	const auto NewCarrier = [this, Root](const ECarrier Carrier, const int32 Index, const TCHAR* const Kind) {
		USceneComponent* const Holder = CreateDefaultSubobject<USceneComponent>(FName(FString::Printf(TEXT("%s%d"), Kind, Index)));
		Holder->SetupAttachment(Root);
		Holder->SetRelativeTransform(CarrierPose(Carrier, Index, RigLayout::RestState(Carrier, Index)));

		return Holder;
	};

	for (int32 Rail = 0; Rail < RailCount; ++Rail)
	{
		Rails.Add(NewCarrier(ECarrier::Rail, Rail, TEXT("Rail")));
	}

	for (int32 Batten = 0; Batten < FlownBattenCount; ++Batten)
	{
		Flown.Add(NewCarrier(ECarrier::FlownBatten, Batten, TEXT("Flown")));
	}

	LightReach = CreateDefaultSubobject<UPerihelionLightReach>(TEXT("LightReach"));
	ScreenCanvas = CreateDefaultSubobject<UPerihelionScreenCanvas>(TEXT("ScreenCanvas"));

	for (UClass* const PartClass : StagePartClasses::Discover())
	{
		UPerihelionStagePart* const Part = CastChecked<UPerihelionStagePart>(CreateDefaultSubobject(PartClass->GetFName(), UPerihelionStagePart::StaticClass(), PartClass, true, false));
		Part->SetupAttachment(Root);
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

	const FLaunchSwitches Switches = FLaunchSwitches::Parse(FCommandLine::Get());

	for (const FString& Switch : Switches.Unreadable)
	{
		UE_LOGFMT(LogPerihelionStage, Warning, "The stage ignores {Switch}, whose value it cannot read.", Switch);
	}

	Desk->SetWorkingLight(UPerihelionWorkingLightPart::Share());

	Desk->SetTransport({.Seconds = Switches.Seconds, .bIsPlaying = !Switches.bIsPaused});

	Names = MakeShared<FOpeningNames>();
	OpenSound();

	if (Switches.OpeningSeconds)
	{
		StartOpening(*Switches.OpeningSeconds, Switches.Artist);
		// The map is loading still, and the moment may be one that shows the name.
		Names->Wait();
		LetNameLand();
	}

	// The command line's hold is a capture's: the moment frozen, every device with it,
	// however long the engine takes to load and compile before the frame is written.
	if (Switches.bIsPaused)
	{
		Freeze();
	}

	FPerihelionViewCommand ViewCommand;
	ViewCommand.View = Switches.View.Get(ViewCommand.View);
	Desk->SetView(ViewCommand);
	PrepareFlashes(Switches);

	Collection = ShowParameters::FindCollection();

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
	Lens->PostProcessSettings.bOverride_MotionBlurAmount = true;
	Lens->PostProcessSettings.MotionBlurAmount = FViewLens().ShutterAngle / 360.0;

	Subscriptions = MakeShared<FStateSubscriptions>();
	Subscriptions->Start([WeakStage = TWeakObjectPtr<APerihelionStage>(this)]() {
		return WeakStage.IsValid() ? WeakStage->GetState() : FPerihelionStageState();
	});

	DrawingMessage = MakeShared<FDrawingMessage>();
	DrawingMessage->Start();

	RenderedSizeLog = FRenderedSize::Start();

	ShowFrame();
	PlaceCamera();
}

void APerihelionStage::EndPlay(const EEndPlayReason::Type Reason)
{
	RenderedSizeLog.Reset();
	Warning.Reset();

	if (Subscriptions)
	{
		Subscriptions->Stop();
		Subscriptions.Reset();
	}

	if (DrawingMessage)
	{
		DrawingMessage->Stop();
		DrawingMessage.Reset();
	}

	// Answers whoever still waits, and ends once no drawing is being built.
	Drawings.Reset();
	Names.Reset();
	Conductor.Reset();

	if (Sound)
	{
		Sound->Close();
		Sound->DestroyComponent();
		Sound = nullptr;
	}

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

	LetDrawingsLand();
	Desk->SetWorkingLight(UPerihelionWorkingLightPart::Share());
	Desk->Advance(Conductor ? Conductor->Follow(*Desk, DeltaSeconds) : DeltaSeconds);
	LetNameLand();
	ShowFrame();
	PlaceCamera();
	ReportMaterialFallbacks();

	// A stage that only ticks, as in a spec, has no viewer to warn.
	if (Warning)
	{
		Warning->Follow(*GetWorld(), Desk->Flashes());
	}

	// Counted in real time: the world's stands still while a capture
	// holds its frame, and a command's change is still pushed then.
	if (Subscriptions && Subscriptions->HasSubscribers())
	{
		Subscriptions->Publish([this]() {
			return Reported(Desk->StateOf(Frame));
		}, FApp::GetDeltaTime());
	}
}

USceneComponent& APerihelionStage::Carrier(const ECarrier Carrier, const int32 Index) const
{
	switch (Carrier)
	{
		case ECarrier::Rail:
			return *Rails[Index];
		case ECarrier::FlownBatten:
			return *Flown[Index];
		case ECarrier::Fixed:
			break;
	}

	return *GetRootComponent();
}

FString APerihelionStage::ObjectPath()
{
	const FString Map = StageAssets::MapPath;

	return FString::Printf(TEXT("%s.%s:PersistentLevel.%s"), *Map, *FPackageName::GetShortName(Map), ActorName);
}

void APerihelionStage::Freeze()
{
	Desk->Freeze();
}

void APerihelionStage::ReportMaterialFallbacks()
{
	const double Now = FPlatformTime::Seconds();

	if (!FApp::CanEverRender() || Now < NextMaterialLookSeconds)
	{
		return;
	}

	NextMaterialLookSeconds = Now + 1.0;
	const TArray<FString> Failed = MaterialFallbacks::NewlyFailed(MaterialFallbacks::MaterialsOf(*GetWorld()), FallbackMaterials);

	for (const FString& Material : Failed)
	{
		UE_LOGFMT(LogPerihelionStage, Error, "{Material} failed to compile, so the renderer draws the engine's default material in its place: a capture shows it grey.", Material);
	}

	if (!Failed.IsEmpty())
	{
		UE::RunResult::NoteExitRequest(1, TEXT("PerihelionStage: a material failed to compile"));
	}
}

void APerihelionStage::SetTransport(const FPerihelionTransport& Command)
{
	Desk->SetTransport(Command);
}

void APerihelionStage::StartShow(const FPerihelionShowStart& Command)
{
	if (Command.bHasOpening)
	{
		StartOpening(0.0, Command.Artist.Get(FString()), Command.Announcement.Get(FString()));
	}
	else
	{
		Desk->StartShow({});

		if (Names)
		{
			Names->GiveUp();
		}
	}
}

void APerihelionStage::StartOpening(const double From, const FStringView Artist, const FString& Announcement)
{
	TSharedPtr<const FWallName> Name;

	if (Names && Artist.IsEmpty())
	{
		Names->GiveUp();
		Name = Names->Own();
	}
	else if (Names)
	{
		Names->Draw(FString(Artist));
	}

	Desk->StartShow(FShowMoment{.OpeningSeconds = 0.0}.At(From), MoveTemp(Name), Announcement);

	if (Conductor && !Announcement.IsEmpty())
	{
		Conductor->Announce(Announcement);
	}
}

void APerihelionStage::OpenSound()
{
	const FAudioDevice* const Device = GetWorld()->GetAudioDeviceRaw();

	if (!Device || (!IsWatched(*GetWorld()) && !Device->IsNonRealtime()))
	{
		return;
	}

	Sound = NewObject<UPerihelionHallSoundComponent>(this, TEXT("HallSound"), RF_Transient);
	Sound->SetupAttachment(GetRootComponent());
	Sound->RegisterComponent();
	Sound->Open();
	Conductor = MakeShared<FSoundConductor>(*Sound, OpeningCues::Load(), AnnouncementFetch::Port(), OpeningCues::Answer());
}

void APerihelionStage::LetNameLand()
{
	if (!Names || !Names->IsAwaited())
	{
		return;
	}

	if (TSharedPtr<const FWallName> Name = Names->Take())
	{
		Desk->NameOpening(MoveTemp(Name));
	}
	else if (Names->IsAwaited() && Desk->IsNameDue())
	{
		Names->GiveUp();
		Desk->NameOpening(Names->Own());
		UE_LOGFMT(LogPerihelionStage, Warning, "The artist's name was not drawn in time, so the opening shows the stage's own.");
	}
}

void APerihelionStage::SkipOpening(const FPerihelionSkipOpening& /*Command*/)
{
	Desk->SkipOpening();
}

void APerihelionStage::Release(const FPerihelionRelease& Command)
{
	Desk->Release(Command);
}

FPerihelionAnswer APerihelionStage::SetShow(const FPerihelionShowParameters& Command)
{
	return {Desk->SetShow(Command)};
}

FPerihelionAnswer APerihelionStage::SetFixtures(const FPerihelionFixtures& Command)
{
	return {Desk->SetFixtures(Command)};
}

void APerihelionStage::SetTrusses(const FPerihelionTrusses& Command)
{
	Desk->SetTrusses(Command);
}

void APerihelionStage::SetLasers(const FPerihelionLasers& Command)
{
	Desk->SetLasers(Command);
}

FPerihelionAnswer APerihelionStage::SetStrobes(const FPerihelionStrobes& Command)
{
	return {Desk->SetStrobes(Command)};
}

FPerihelionAnswer APerihelionStage::SetPixelLines(const FPerihelionPixelLines& Command)
{
	return {Desk->SetPixelLines(Command)};
}

FPerihelionAnswer APerihelionStage::SetColorPresets(const FPerihelionColorPresets& Command)
{
	return {Desk->SetColorPresets(Command)};
}

void APerihelionStage::RemoveColorPresets(const FPerihelionColorPresetRemoval& Command)
{
	Desk->RemoveColorPresets(Command);
}

FPerihelionAnswer APerihelionStage::SetScreens(const FPerihelionScreens& Command)
{
	return {Desk->SetScreens(Command)};
}

FPerihelionAnswer APerihelionStage::SetScreenPresets(const FPerihelionScreenPresets& Command)
{
	return {Desk->SetScreenPresets(Command)};
}

void APerihelionStage::RemoveScreenPresets(const FPerihelionScreenPresetRemoval& Command)
{
	Desk->RemoveScreenPresets(Command);
}

FPerihelionAnswer APerihelionStage::SetScreenDrawings(const FPerihelionScreenDrawings& Command)
{
	FPerihelionAnswer Answer{Desk->State().FlashForecast};

	/**
	 * Says why the drawings were not stored, which the answer has no field for.
	 */
	const auto Refuse = [](const RemoteControlGuard::FRefusal& Refusal) {
		UE_LOGFMT(LogPerihelionStage, Warning, "The stage stored no drawing: {Refusal}", Refusal.Message);
	};

	if (!Drawings)
	{
		return Answer;
	}

	// It waits its turn behind what Remote Control sent before.
	const TOptional<RemoteControlGuard::FRefusal> Refusal = Drawings->Take(Command, [&Answer, &Refuse](const FDrawingQueue::FOutcome& Outcome) {
		if (Outcome.HasError())
		{
			Refuse(Outcome.GetError());
		}
		else
		{
			Answer = Outcome.GetValue();
		}
	});

	if (Refusal)
	{
		Refuse(*Refusal);
	}
	else
	{
		Drawings->Wait();
		LetDrawingsLand();
	}

	return Answer;
}

void APerihelionStage::RemoveScreenDrawings(const FPerihelionScreenDrawingRemoval& Command)
{
	if (Drawings)
	{
		Drawings->Remove(Command.Names);
	}

	Desk->RemoveScreenDrawings(Command);
}

void APerihelionStage::LetDrawingsLand()
{
	if (Drawings)
	{
		Drawings->LetLand([this](const TConstArrayView<FString> Removed) {
			FPerihelionScreenDrawingRemoval Removal;
			Removal.Names = Removed;
			Desk->RemoveScreenDrawings(Removal);
		});
	}
}

void APerihelionStage::SetFlashes(const FPerihelionFlashes& Command)
{
	Desk->SetFlashes(Command);

	UPerihelionKeptSettings& Kept = *GetMutableDefault<UPerihelionKeptSettings>();

	if (bKeepsSettings && Command.bAreSoftened.Get(Kept.bAreFlashesSoftened) != Kept.bAreFlashesSoftened)
	{
		Kept.bAreFlashesSoftened = *Command.bAreSoftened;
		Kept.SaveConfig();
	}
}

void APerihelionStage::PrepareFlashes(const FLaunchSwitches& Switches)
{
	const bool bIsWatched = IsWatched(*GetWorld());
	bKeepsSettings = Switches.KeepsSettings(bIsWatched);

	FPerihelionFlashes Flashes;
	Flashes.bAreSoftened = Switches.bAreFlashesSoftened || (bKeepsSettings && GetDefault<UPerihelionKeptSettings>()->bAreFlashesSoftened);
	Flashes.bIsWarningGiven = !Switches.Warns(bIsWatched);
	Desk->SetFlashes(Flashes);

	Warning = MakeShared<FFlashWarningHost>(Switches.Warning, [this](const FPerihelionFlashes& Answer) {
		SetFlashes(Answer);
	});
}

void APerihelionStage::SetView(const FPerihelionViewCommand& Command)
{
	Desk->SetView(Command);
}

void APerihelionStage::NextAct(const FPerihelionNextAct& /*Command*/)
{
	Desk->NextAct();
}

FPerihelionStageState APerihelionStage::GetState() const
{
	return Reported(Desk->State());
}

FPerihelionStageState APerihelionStage::Reported(FPerihelionStageState State) const
{
	const UPerihelionRigLightsPart* const Rig = FindComponentByClass<UPerihelionRigLightsPart>();
	State.HeadsWithoutImage = Rig ? Rig->HeadsWithoutImage() : 0;

	return State;
}

// NOLINTNEXTLINE(readability-convert-member-functions-to-static): Remote Control calls the stage actor's functions on its object, as it calls the others; a static function is the class's, not the actor's.
FPerihelionApi APerihelionStage::GetApi() const
{
	return {ApiVersion, {FStateSubscriptions::SubscribeMessage, FStateSubscriptions::UnsubscribeMessage, FDrawingMessage::Name}};
}

FStageMoment APerihelionStage::Moment() const
{
	return {.ApiVersion = ApiVersion, .Act = Frame.Show.Clock.Act, .View = View, .Seconds = Seconds};
}

FStoredPresets APerihelionStage::StoredPresets() const
{
	return {.Colors = Desk->ColorPresets(), .Screens = Desk->ScreenPresets(), .ScreenUses = Desk->ScreenUses(), .Drawings = Desk->ScreenDrawings(), .DrawingsToCome = Drawings ? Drawings->NamesToCome() : TArray<FString>()};
}

FDrawingQueue* APerihelionStage::DrawingQueue() const
{
	return Drawings.Get();
}

FOpeningNames* APerihelionStage::OpeningNames() const
{
	return Names.Get();
}

void APerihelionStage::ShowAgain()
{
	FrameRevision.Reset();
}

void APerihelionStage::ShowFrame()
{
	const uint64 Revision = Desk->Revision();

	if (FrameRevision.IsSet() && *FrameRevision == Revision)
	{
		return;
	}

	const bool bIsFirst = !FrameRevision.IsSet();
	const TStaticArray<FTrussState, RailCount> RailsShown = Frame.Rails;
	const TStaticArray<FTrussState, FlownBattenCount> FlownShown = Frame.Flown;
	Frame = Desk->Frame();
	// By the transport, not the show's clock, which a console may program to another moment.
	Frame.Cameras = Views::Places(Frame.Show.Clock.Act, Desk->AmbientSeconds());
	FrameRevision = Revision;

	if (UMaterialParameterCollectionInstance* const Written = GetWorld()->GetParameterCollectionInstance(Collection))
	{
		ShowParameters::Push(*Written, Frame.Show);
		ShowParameters::SetWallLevel(*Written, static_cast<float>(Frame.Show.Screens.WallLevel));
	}

	MoveCarriers(ECarrier::Rail, Rails, RailsShown, Frame.Rails, bIsFirst);
	MoveCarriers(ECarrier::FlownBatten, Flown, FlownShown, Frame.Flown, bIsFirst);

	for (UPerihelionStagePart* const Part : Parts)
	{
		Part->ShowFrame(Frame);
	}

	LightReach->Forget();

	for (UPerihelionStagePart* const Part : Parts)
	{
		Part->ShowLight(Frame, *LightReach);
	}

	LightReach->Trace();
	ScreenCanvas->Show(ScreenPictures::DrawingOf(Frame));

	const FPerihelionStageState State = Desk->StateOf(Frame);
	Seconds = State.Seconds;
	View = State.View;
	ControlSource = State.ControlSource;
}

void APerihelionStage::PlaceCamera()
{
	// The camera stands in a world that plays; a stage that only ticks, as in a spec, shows its frame without one.
	if (!Camera)
	{
		return;
	}

	APlayerController* const Player = GetWorld()->GetFirstPlayerController();

	if (Player && Player->GetViewTarget() != Camera)
	{
		Player->bAutoManageActiveCameraTarget = false;
		Player->SetViewTarget(Camera);
	}

	const FPerihelionViewCommand& ViewCommand = Desk->View();
	FViewPose Pose = Views::At(ViewCommand.View, Frame.Show.Clock.Act, Desk->AmbientSeconds(), ViewCommand.Zoom, ViewCommand.Yaw, ViewCommand.Pitch);
	Pose.Position = Frame.Cameras[static_cast<int32>(ViewCommand.View)];
	const FCameraExposure Exposure = ViewExposure::Opened(ViewCommand.View, Frame.OpenStops[static_cast<int32>(ViewCommand.View)]);
	CameraLens::Expose(*Camera->GetCineCameraComponent(), Exposure);
	CameraLens::Grain(*Camera->GetCineCameraComponent(), ViewExposure::IsPerson(ViewCommand.View) ? SensorNoise::OfAnEye() : SensorNoise::At(Exposure.Iso));
	const double Aspect = ScreenAspect(*GetWorld());

	if (CameraPlacement.IsSet() && CameraPlacement->Key == Pose && CameraPlacement->Value == Aspect)
	{
		return;
	}

	// What the renderer kept of the frames before was seen from elsewhere: marked
	// as a cut, it starts over instead of smearing one View over the next.
	if (CameraPlacement.IsSet() && Views::IsCut(CameraPlacement->Key, Pose) && Player && Player->PlayerCameraManager)
	{
		Player->PlayerCameraManager->SetGameCameraCutThisFrame();
	}

	CameraPlacement = TPair<FViewPose, double>(Pose, Aspect);

	const FViewLens ViewLens = Views::Lens(Pose, Aspect);
	UCineCameraComponent* const Lens = Camera->GetCineCameraComponent();
	FCameraFilmbackSettings Filmback;
	Filmback.SensorWidth = ViewLens.SensorWidth;
	Filmback.SensorHeight = ViewLens.SensorHeight;
	Lens->SetFilmback(Filmback);
	Lens->SetCurrentFocalLength(ViewLens.FocalLength);

	FCameraFocusSettings Focus;
	Focus.FocusMethod = ECameraFocusMethod::Manual;
	Focus.ManualFocusDistance = ViewLens.FocusDistance;
	Lens->SetFocusSettings(Focus);
	// Last, since who follows the camera is told of the move and asks how wide it sees.
	Camera->SetActorTransform(Views::Placement(Pose));
}
