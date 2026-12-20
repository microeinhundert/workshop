#pragma once

#include "CoreMinimal.h"
#include "GameFramework/Actor.h"

#include "PerihelionFixtures.h"
#include "PerihelionLasers.h"
#include "PerihelionNextAct.h"
#include "PerihelionRelease.h"
#include "PerihelionShowParameters.h"
#include "PerihelionStageState.h"
#include "PerihelionTransport.h"
#include "PerihelionTrusses.h"
#include "PerihelionViewCommand.h"
#include "ShowFrame.h"
#include "Views.h"

#include "PerihelionStage.generated.h"

class ACineCameraActor;
class UPerihelionStagePart;

namespace Perihelion
{
	class FDesk;
	class FStateSubscriptions;
}

/**
 * The stage: the one actor of the map that owns every stage part, plays the show on them and is the Director's way in over Remote Control (ADR 0037). Each tick the desk advances and gives the
 * score's frame at its moment with what its programmer holds over it, the frame's show state goes into the show's parameter collection and every part shows the frame; the stage's cine camera
 * stands at the View. Its root stands at the stage plan's origin, so each part places its pieces through `Perihelion::StageSpace` alone. The command line's `-PerihelionTime=<seconds>`,
 * `-PerihelionView=<view>` and `-PerihelionPaused` fix the first frame, so a capture shows the same moment every time.
 *
 * Remote Control calls its functions on `ObjectPath()` with `PUT /remote/object/call`, each command as the parameter `Command`; `docs/remote-control.md` is the reference.
 */
UCLASS()
class PERIHELION_API APerihelionStage : public AActor
{
	GENERATED_BODY()

public:
	/** The stage actor's name in the stage map. */
	static constexpr const TCHAR* ActorName = TEXT("PerihelionStage");

	/** Creates the root, one default subobject per concrete stage part class, in the order of the class names, and the desk. */
	APerihelionStage();

	/** Lets every part build itself from the Generator's assets. */
	virtual void OnConstruction(const FTransform& Transform) override;

	/** Applies the command line's switches, spawns the cine camera, makes it the player's view and starts serving the stage's state to WebSocket subscribers. */
	virtual void BeginPlay() override;

	/** Stops serving the stage's state and lets the camera go. */
	virtual void EndPlay(EEndPlayReason::Type Reason) override;

	/** Advances the desk, shows the frame at its moment, stands the camera at the view and pushes the state to its subscribers. */
	virtual void Tick(float DeltaSeconds) override;

	/** The stage's parts, in the order of their class names. */
	TConstArrayView<TObjectPtr<UPerihelionStagePart>> GetParts() const;

	/** The stage actor's object path, which every Remote Control call names: `/Game/Maps/Stage.Stage:PersistentLevel.PerihelionStage`. */
	static FString ObjectPath();

	/** Moves the transport to a moment and sets whether and how fast it plays. */
	UFUNCTION(BlueprintCallable, Category = "Stage")
	void SetTransport(const FPerihelionTransport& Command);

	/** Clears what the programmer holds on channels, so playback takes them over again. */
	UFUNCTION(BlueprintCallable, Category = "Stage")
	void Release(const FPerihelionRelease& Command);

	/** Programs the fields of the show's state the command sets: the clock, the palette, the cue, the screens, the effects and the baffles. */
	UFUNCTION(BlueprintCallable, Category = "Stage")
	void SetShow(const FPerihelionShowParameters& Command);

	/** Programs the channels the command sets on the heads it names. */
	UFUNCTION(BlueprintCallable, Category = "Stage")
	void SetFixtures(const FPerihelionFixtures& Command);

	/** Programs the fields the command sets on the rails and flown battens it names. */
	UFUNCTION(BlueprintCallable, Category = "Stage")
	void SetTrusses(const FPerihelionTrusses& Command);

	/** Programs the fields the command sets on the laser projectors it names. */
	UFUNCTION(BlueprintCallable, Category = "Stage")
	void SetLasers(const FPerihelionLasers& Command);

	/** Changes the view. */
	UFUNCTION(BlueprintCallable, Category = "Stage")
	void SetView(const FPerihelionViewCommand& Command);

	/** Jumps to 1.25 s into the next act. */
	UFUNCTION(BlueprintCallable, Category = "Stage")
	void NextAct(const FPerihelionNextAct& Command);

	/** What the stage reports of itself. */
	UFUNCTION(BlueprintCallable, Category = "Stage")
	FPerihelionStageState GetState() const;

protected:
	/** The frame the parts show; the tick sets it before the hand-off. */
	Perihelion::FShowFrame Frame;

private:
	/** Shows the frame at the desk's moment and mirrors the desk's state into the read-only properties. */
	void Show();

	/** Stands the camera at the view, with the lens for the screen's aspect. */
	void PlaceCamera();

	/** The parts, which the constructor creates. */
	UPROPERTY(VisibleAnywhere, Category = "Stage")
	TArray<TObjectPtr<UPerihelionStagePart>> Parts;

	/** The cine camera the player watches through, which the stage spawns at play and owns. */
	UPROPERTY(Transient)
	TObjectPtr<ACineCameraActor> Camera;

	/** The transport's moment, seconds, from 0 up to 90: read-only over Remote Control. */
	UPROPERTY(VisibleInstanceOnly, BlueprintReadOnly, Category = "Stage", meta = (AllowPrivateAccess = "true"))
	double Seconds = 2.8;

	/** The view shown: read-only over Remote Control. */
	UPROPERTY(VisibleInstanceOnly, BlueprintReadOnly, Category = "Stage", meta = (AllowPrivateAccess = "true"))
	EPerihelionView View = EPerihelionView::Floor;

	/** `Programmer` while the programmer holds any value, `Playback` otherwise: read-only over Remote Control. */
	UPROPERTY(VisibleInstanceOnly, BlueprintReadOnly, Category = "Stage", meta = (AllowPrivateAccess = "true"))
	EPerihelionControlSource ControlSource = EPerihelionControlSource::Playback;

	/** The transport, the programmer and the view. */
	TSharedPtr<Perihelion::FDesk> Desk;

	/** The WebSocket clients the stage pushes its state to. */
	TSharedPtr<Perihelion::FStateSubscriptions> Subscriptions;
};
