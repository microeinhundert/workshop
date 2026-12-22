#pragma once

#include "CoreMinimal.h"
#include "Subsystems/WorldSubsystem.h"

#include "Capture/CaptureCamera.h"

#include "PerihelionCaptureCamera.generated.h"

class ACineCameraActor;

/**
 * Holds the stage's camera where a capture placed it by hand (`Perihelion::FCaptureCamera`), for a close-up no View
 * frames. It exists only in a game world whose command line places a camera, and after the stage has placed its camera
 * for the frame it stands it at the capture's place, points it at the target and sets its focal length and focus, so
 * the Views and the stage's tick stay as they are. It costs nothing in a run without the switches.
 */
UCLASS()
class UPerihelionCaptureCamera final : public UTickableWorldSubsystem
{
	GENERATED_BODY()

public:
	/**
	 * Exists only where the command line places a camera or names what it looks at.
	 */
	virtual bool ShouldCreateSubsystem(UObject* Outer) const override;

	/**
	 * Reads the camera off the command line, and logs an error where it cannot be placed.
	 */
	virtual void Initialize(FSubsystemCollectionBase& Collection) override;

	/**
	 * Holds the stage's camera at the capture's place, every frame, since the stage places it again whenever its View's
	 * pose changes; a camera already there is left untouched.
	 */
	virtual void Tick(float DeltaTime) override;

	/**
	 * The engine's own statistic of the tick.
	 */
	virtual TStatId GetStatId() const override;

	/**
	 * Ticks in a paused world too, so the camera stands in its place there as well.
	 */
	virtual bool IsTickableWhenPaused() const override;

protected:
	/**
	 * Exists in a game's world alone, the game's own or one played in the editor.
	 */
	virtual bool DoesSupportWorldType(EWorldType::Type WorldType) const override;

private:
	/**
	 * The camera the command line places; none where it could not be read.
	 */
	TOptional<Perihelion::FCaptureCamera> Placed;

	/**
	 * The stage's camera, once found.
	 */
	TWeakObjectPtr<ACineCameraActor> StageCamera;
};
