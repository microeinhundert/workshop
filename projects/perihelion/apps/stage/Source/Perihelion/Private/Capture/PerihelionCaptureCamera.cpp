#include "Capture/PerihelionCaptureCamera.h"

#include "CineCameraActor.h"
#include "CineCameraComponent.h"
#include "Engine/World.h"
#include "EngineUtils.h"
#include "Logging/StructuredLog.h"
#include "Misc/CommandLine.h"

#include "Image/CameraLens.h"
#include "Stage/StageLog.h"

namespace
{
	/**
	 * The name the stage spawns its camera under (`APerihelionStage::BeginPlay`).
	 */
	const FName StageCameraName(TEXT("PerihelionCamera"));
}

bool UPerihelionCaptureCamera::ShouldCreateSubsystem(UObject* const Outer) const
{
	const TCHAR* const CommandLine = FCommandLine::Get();

	return Super::ShouldCreateSubsystem(Outer) && (FCString::Strifind(CommandLine, TEXT("-PerihelionCamera=")) != nullptr || FCString::Strifind(CommandLine, TEXT("-PerihelionTarget=")) != nullptr);
}

bool UPerihelionCaptureCamera::DoesSupportWorldType(const EWorldType::Type WorldType) const
{
	return WorldType == EWorldType::Game || WorldType == EWorldType::PIE;
}

void UPerihelionCaptureCamera::Initialize(FSubsystemCollectionBase& Collection)
{
	Super::Initialize(Collection);

	TValueOrError<TOptional<Perihelion::FCaptureCamera>, FString> Parsed = Perihelion::FCaptureCamera::Parse(FCommandLine::Get());

	if (Parsed.HasError())
	{
		UE_LOGFMT(LogPerihelionStage, Error, "The capture's camera cannot be placed: {Reason}", Parsed.GetError());

		return;
	}

	Placed = Parsed.StealValue();
}

void UPerihelionCaptureCamera::Tick(const float /*DeltaTime*/)
{
	if (!Placed)
	{
		return;
	}

	if (!StageCamera.IsValid())
	{
		for (TActorIterator<ACineCameraActor> Camera(GetWorld()); Camera; ++Camera)
		{
			if (Camera->GetFName() == StageCameraName)
			{
				StageCamera = *Camera;
			}
		}
	}

	ACineCameraActor* const Camera = StageCamera.Get();

	if (!Camera)
	{
		return;
	}

	// The stage places its camera again whenever its View's pose changes, so the
	// capture's place is held every frame; a camera already there is left untouched.
	const FTransform Placement = Placed->Placement();

	if (!Camera->GetActorTransform().Equals(Placement))
	{
		Camera->SetActorTransform(Placement);
	}

	UCineCameraComponent* const Lens = Camera->GetCineCameraComponent();

	if (Lens->CurrentFocalLength != Placed->FocalLength)
	{
		Lens->SetCurrentFocalLength(Placed->FocalLength);
	}

	// The stage exposes its camera every tick, before this one.
	Perihelion::CameraLens::StopDown(*Lens, Perihelion::FCaptureCamera::Aperture);

	if (Lens->FocusSettings.ManualFocusDistance != Placed->FocusDistance())
	{
		FCameraFocusSettings Focus = Lens->FocusSettings;
		Focus.FocusMethod = ECameraFocusMethod::Manual;
		Focus.ManualFocusDistance = Placed->FocusDistance();
		Lens->SetFocusSettings(Focus);
	}
}

TStatId UPerihelionCaptureCamera::GetStatId() const
{
	RETURN_QUICK_DECLARE_CYCLE_STAT(UPerihelionCaptureCamera, STATGROUP_Tickables);
}

bool UPerihelionCaptureCamera::IsTickableWhenPaused() const
{
	return true;
}
