#pragma once

#include "CoreMinimal.h"
#include "GameFramework/Actor.h"
#include "SceneViewExtension.h"

#include "PerihelionAnswer.h"
#include "PerihelionApi.h"
#include "PerihelionColorPresetRemoval.h"
#include "PerihelionColorPresets.h"
#include "PerihelionFixtures.h"
#include "PerihelionFlashes.h"
#include "PerihelionFlashesLeftOut.h"
#include "PerihelionLasers.h"
#include "PerihelionNextAct.h"
#include "PerihelionPixelLines.h"
#include "PerihelionRelease.h"
#include "PerihelionScreenDrawingRemoval.h"
#include "PerihelionScreenDrawings.h"
#include "PerihelionScreenPresetRemoval.h"
#include "PerihelionScreenPresets.h"
#include "PerihelionScreens.h"
#include "PerihelionShowLoad.h"
#include "PerihelionShowParameters.h"
#include "PerihelionShowStart.h"
#include "PerihelionSkipOpening.h"
#include "PerihelionStageState.h"
#include "PerihelionStrobes.h"
#include "PerihelionTrackLoad.h"
#include "PerihelionTrackUnload.h"
#include "PerihelionTransport.h"
#include "PerihelionTrusses.h"
#include "PerihelionViewCommand.h"
#include "RigLayout.h"
#include "ShowFrame.h"
#include "StageMoment.h"
#include "Views.h"

#include "PerihelionStage.generated.h"

class ACineCameraActor;
class UMaterialParameterCollection;
class UPerihelionFrameLight;
class UPerihelionHallSoundComponent;
class UPerihelionLightReach;
class UPerihelionScreenCanvas;
class UPerihelionStagePart;

namespace Perihelion
{
	class FDesk;
	class FDrawingMessage;
	class FDrawingQueue;
	class FFlashReviewer;
	class FFlashWarningHost;
	class FOpeningNames;
	class FPictureDelay;
	class FShowLoader;
	class FSoundConductor;
	class FStateSubscriptions;
	class FUnheardOutput;
	struct FLaunchSwitches;
	struct FNextTrack;
	struct FStoredPresets;
	struct FTrackLanding;
}

/**
 * The stage: the one actor of the map that owns every stage part, plays the show on them and is the Director's
 * way in over Remote Control (ADR 0037). The commands change the desk and nothing else; once a tick the desk
 * advances, and where its frame changed since the last tick the stage shows it: the frame's show state goes
 * into the show's parameter collection, the rails and flown battens move, and every part shows the frame. The
 * stage's cine camera stands at the View. Its root stands at the stage plan's origin, so each part places its
 * pieces through `Perihelion::StageSpace` alone. The command line's `-PerihelionTime=<seconds>` or
 * `-PerihelionOpening=<seconds>`, `-PerihelionView=<view>` and `-PerihelionPaused` fix the first frame, so a
 * capture shows the same moment every time, with the tick still running: `-PerihelionPaused` freezes the moment
 * (`FDesk::Freeze`), the rig's devices with it, where a desk's hold over Remote Control lets them run on.
 *
 * Remote Control calls its functions on the actor's object path with `PUT /remote/object/call`, each command as the
 * parameter `Command`; `projects/perihelion/docs/remote-control.md` says why they have their form.
 */
UCLASS()
class PERIHELION_API APerihelionStage : public AActor
{
	GENERATED_BODY()

public:
	/**
	 * The stage actor's name in the stage map.
	 */
	static constexpr const TCHAR* ActorName = TEXT("PerihelionStage");

	/**
	 * The version of the stage's Remote Control API, which `GetApi` answers:
	 * raised by every change a client would see (`FPerihelionApi::Version`).
	 */
	static constexpr int32 ApiVersion = 17;

	/**
	 * Creates the root, the rails' and flown battens' carriers at rest and one default
	 * subobject per concrete stage part class, in the order of the class names.
	 */
	APerihelionStage();

	/**
	 * Has the next tick show the desk's frame again though it has not
	 * changed, for a part that shows it another way from then on.
	 */
	void ShowAgain();

	/**
	 * What the stage showed last, in the few words a report of a fault needs.
	 */
	Perihelion::FStageMoment Moment() const;

	/**
	 * The frame the stage showed last.
	 */
	const Perihelion::FShowFrame& ShownFrame() const
	{
		return Frame;
	}

	/**
	 * The presets and the drawings the desk holds and the uses that show them, by which the guard knows the names a
	 * command may use and what one stored anew would have the LED panels draw. It holds until the desk's next command.
	 */
	Perihelion::FStoredPresets StoredPresets() const;

	/**
	 * How many tracks the show is played to, for the guard to judge a jump to one of them.
	 */
	int32 TrackCount() const;

	/**
	 * The commands that store drawings while those are built beside
	 * the game, for the guard to put one in; null once play has ended.
	 */
	Perihelion::FDrawingQueue* DrawingQueue() const;

	/**
	 * The names of the openings while they are drawn beside the game; null but while the stage plays.
	 */
	Perihelion::FOpeningNames* OpeningNames() const;

	/**
	 * Lets every part build itself from the Generator's assets.
	 */
	void OnConstruction(const FTransform& Transform) override;

	/**
	 * Advances the desk, shows its frame where it changed, stands the camera at
	 * the View and pushes the state to its subscribers when they are due one.
	 */
	void Tick(float DeltaSeconds) override;

	/**
	 * The root of what a carrier holds: a rail's or flown batten's, which the stage
	 * moves as the show poses it, or the stage's own root for a fixed one.
	 */
	USceneComponent& CarrierRoot(const Perihelion::FCarrier& Carrier) const;

	/**
	 * Works out a frame's light and has every part show the frame: first how each stands, then its light.
	 */
	void ShowParts(const Perihelion::FShowFrame& Shown);

	/**
	 * How far the stage's lights reach before something solid stops them.
	 */
	UPerihelionLightReach& Reaches() const
	{
		return *LightReach;
	}

	/**
	 * The stage actor's object path, which every Remote Control call
	 * names: `/Game/Maps/Stage.Stage:PersistentLevel.PerihelionStage`.
	 */
	static FString ObjectPath();

	/**
	 * Holds the transport's moment frozen, as a capture holds it (`Perihelion::FDesk::Freeze`): the
	 * rig's devices stand with it, however long the world runs. The command line's `-PerihelionPaused`
	 * calls it at play; it is no function of Remote Control's, whose `SetTransport` ends it.
	 */
	void Freeze();

	/**
	 * Sets whether and how fast the show plays, and jumps to a moment where the command names one, which ends the
	 * opening. Without a moment the show, or the opening before it, holds where it is or plays on from there.
	 * A show that is over and is to play from there starts from its beginning, as it was started last.
	 */
	UFUNCTION(BlueprintCallable, Category = "Stage")
	void SetTransport(const FPerihelionTransport& Command);

	/**
	 * Starts the show from its beginning, with the opening before it or without.
	 */
	UFUNCTION(BlueprintCallable, Category = "Stage")
	void StartShow(const FPerihelionShowStart& Command);

	/**
	 * Ends the opening that plays, so the show's first beat comes within a second.
	 */
	UFUNCTION(BlueprintCallable, Category = "Stage")
	void SkipOpening(const FPerihelionSkipOpening& Command);

	/**
	 * Fetches a track by its ID, and the score over it where one is named, and plays
	 * the show to them once they are there, whatever the transport does then.
	 */
	UFUNCTION(BlueprintCallable, Category = "Stage")
	void LoadTrack(const FPerihelionTrackLoad& Command);

	/**
	 * Plays the show to several tracks, one after the other, once the stage has read how long each of them
	 * is. The whole list is given each time; where the track that plays is in it, that plays on.
	 */
	UFUNCTION(BlueprintCallable, Category = "Stage")
	void LoadShow(const FPerihelionShowLoad& Command);

	/**
	 * Goes back from the tracks that are loaded to the built-in show, and lets go of what is still fetched.
	 */
	UFUNCTION(BlueprintCallable, Category = "Stage")
	void UnloadTrack(const FPerihelionTrackUnload& Command);

	/**
	 * Clears what the programmer holds on channels, so playback takes them over again.
	 */
	UFUNCTION(BlueprintCallable, Category = "Stage")
	void Release(const FPerihelionRelease& Command);

	/**
	 * Programs the fields of the show's state the command sets: the clock,
	 * the palette, the cue, the screens, the effects and the baffles.
	 */
	UFUNCTION(BlueprintCallable, Category = "Stage")
	FPerihelionAnswer SetShow(const FPerihelionShowParameters& Command);

	/**
	 * Programs the channels the command sets on the heads it names.
	 */
	UFUNCTION(BlueprintCallable, Category = "Stage")
	FPerihelionAnswer SetFixtures(const FPerihelionFixtures& Command);

	/**
	 * Programs the fields the command sets on the rails and flown battens it names.
	 */
	UFUNCTION(BlueprintCallable, Category = "Stage")
	void SetTrusses(const FPerihelionTrusses& Command);

	/**
	 * Programs the fields the command sets on the laser projectors it names.
	 */
	UFUNCTION(BlueprintCallable, Category = "Stage")
	void SetLasers(const FPerihelionLasers& Command);

	/**
	 * Programs the fields the command sets on the strobes of the field under the roof that it names.
	 */
	UFUNCTION(BlueprintCallable, Category = "Stage")
	FPerihelionAnswer SetStrobes(const FPerihelionStrobes& Command);

	/**
	 * Programs the fields the command sets on the stretches of the pixel lines under the roof that it names.
	 */
	UFUNCTION(BlueprintCallable, Category = "Stage")
	FPerihelionAnswer SetPixelLines(const FPerihelionPixelLines& Command);

	/**
	 * Stores colours under names, which every colour of a command may follow.
	 */
	UFUNCTION(BlueprintCallable, Category = "Stage")
	FPerihelionAnswer SetColorPresets(const FPerihelionColorPresets& Command);

	/**
	 * Removes stored colours by their names; what followed one keeps the colour it had.
	 */
	UFUNCTION(BlueprintCallable, Category = "Stage")
	void RemoveColorPresets(const FPerihelionColorPresetRemoval& Command);

	/**
	 * Programs what the LED panels show.
	 */
	UFUNCTION(BlueprintCallable, Category = "Stage")
	FPerihelionAnswer SetScreens(const FPerihelionScreens& Command);

	/**
	 * Stores stacks of layers under names, which every use of the screens may show.
	 */
	UFUNCTION(BlueprintCallable, Category = "Stage")
	FPerihelionAnswer SetScreenPresets(const FPerihelionScreenPresets& Command);

	/**
	 * Removes stored stacks by their names; what showed one keeps the layers it had.
	 */
	UFUNCTION(BlueprintCallable, Category = "Stage")
	void RemoveScreenPresets(const FPerihelionScreenPresetRemoval& Command);

	/**
	 * Stores drawings under names, which every layer of the screens' content may show. It answers once they are built,
	 * which holds the game for as long: Remote Control's calls never get here, since the guard takes them and has the
	 * drawings built beside the game (`Perihelion::FDrawingQueue`).
	 */
	UFUNCTION(BlueprintCallable, Category = "Stage")
	FPerihelionAnswer SetScreenDrawings(const FPerihelionScreenDrawings& Command);

	/**
	 * Removes stored drawings by their names, one that is still being built too; what shows one goes on showing it.
	 */
	UFUNCTION(BlueprintCallable, Category = "Stage")
	void RemoveScreenDrawings(const FPerihelionScreenDrawingRemoval& Command);

	/**
	 * Sets whether the stage softens its flashes, which it keeps for its
	 * viewer's next session, and whether that viewer has been warned of them.
	 */
	UFUNCTION(BlueprintCallable, Category = "Stage")
	void SetFlashes(const FPerihelionFlashes& Command);

	/**
	 * Changes the view.
	 */
	UFUNCTION(BlueprintCallable, Category = "Stage")
	void SetView(const FPerihelionViewCommand& Command);

	/**
	 * Jumps to 1.25 s into the next act.
	 */
	UFUNCTION(BlueprintCallable, Category = "Stage")
	void NextAct(const FPerihelionNextAct& Command);

	/**
	 * What the stage reports of itself.
	 */
	UFUNCTION(BlueprintCallable, Category = "Stage")
	FPerihelionStageState GetState() const;

	/**
	 * Which flashes of the score that plays the limit on flicker leaves out, by clip and beat. The
	 * stage looks a score over as it is loaded, and the state says when it has.
	 */
	UFUNCTION(BlueprintCallable, Category = "Stage")
	FPerihelionFlashesLeftOut GetFlashesLeftOut() const;

	/**
	 * What the stage's Remote Control API is: its version and the stage's own WebSocket messages.
	 */
	UFUNCTION(BlueprintCallable, Category = "Stage")
	FPerihelionApi GetApi() const;

protected:
	/**
	 * Applies the command line's switches, finds the show's parameter collection, spawns the cine camera, makes it the
	 * player's view and starts serving the stage's state to WebSocket subscribers and taking their drawings.
	 */
	void BeginPlay() override;

	/**
	 * Stops serving the stage's state, gives up the drawings that are being built and lets the camera go.
	 */
	void EndPlay(EEndPlayReason::Type Reason) override;

private:
	/**
	 * Starts the show from a moment of its opening, seconds from the opening's start, with an artist's name on the
	 * wall, or the stage's own where that is empty, and the announcement of an ID, or none where that is. It waits for
	 * no name: the opening shows none until the artist's is drawn (`LetNameLand`).
	 */
	void StartOpening(double From, FStringView Artist, const FString& Announcement = FString());

	/**
	 * Hands the desk the name of the last opening once it is drawn. One that is not drawn when the
	 * opening has played up to where its pictures follow from the name (`Perihelion::FDesk::IsNameDue`)
	 * is given up for the stage's own; after a skip it comes in when it is drawn.
	 */
	void LetNameLand();

	/**
	 * Takes up whether the viewer kept softened flashes, and has
	 * the show wait for the flash warning in a run that gives it.
	 */
	void PrepareFlashes(const Perihelion::FLaunchSwitches& Switches);

	/**
	 * Opens the PA where someone may hear it: in a run that is watched, and where the world's sound is rendered into a
	 * file or a check instead of an output. A capture and a bench stay silent, and their light keeps the world's time.
	 */
	void OpenSound();

	/**
	 * Stores the drawings on the desk that were built since the last tick, and answers whoever sent them.
	 */
	void LetDrawingsLand();

	/**
	 * Begins the show with the track that plays, with its opening or without.
	 */
	void BeginShow(const FPerihelionShowStart& Command);

	/**
	 * Has the show play to the track that has become ready since the last tick, if one has, and says what follows it.
	 */
	void LetTracksLand();

	/**
	 * Has the flashes of the score that plays looked over, or waits with that while another is on its way.
	 */
	void FollowScore();

	/**
	 * Has the desk play the score of a track, for as long as that lasts, and the hall sound with it.
	 */
	void Land(const Perihelion::FTrackLanding& Landing);

	/**
	 * Tells the desk and the hall sound what comes after the track that plays, where
	 * that is not what they know; nothing comes after a show that is over.
	 */
	void TellNext(bool bIsOver);

	/**
	 * Has the tracks and the hall sound go over into the next
	 * track where the desk has, since it had made so many turns.
	 */
	void FollowTurn(uint32 TurnsBefore);

	/**
	 * The desk's state with what it does not know: the tracks, and what the parts say of the frame they last showed.
	 */
	FPerihelionStageState Reported(FPerihelionStageState State) const;

	/**
	 * Shows the desk's frame where it changed: the collection, the carriers, every part and the read-only properties.
	 */
	void ShowFrame();

	/**
	 * Stands the camera at the View, with the lens for the screen's aspect, where the pose or the aspect changed.
	 */
	void PlaceCamera();

	/**
	 * The rails' carriers, in `RigLayout::Rails()` order, which the constructor creates.
	 */
	UPROPERTY(VisibleAnywhere, Category = "Stage")
	TArray<TObjectPtr<USceneComponent>> Rails;

	/**
	 * The flown battens' carriers, in `RigLayout::FlownBattens()` order, which the constructor creates.
	 */
	UPROPERTY(VisibleAnywhere, Category = "Stage")
	TArray<TObjectPtr<USceneComponent>> Flown;

	/**
	 * The parts, which the constructor creates.
	 */
	UPROPERTY(VisibleAnywhere, Category = "Stage")
	TArray<TObjectPtr<UPerihelionStagePart>> Parts;

	/**
	 * The heads' and the lasers' light of the frame, worked out before the parts show it.
	 */
	UPROPERTY()
	TObjectPtr<UPerihelionFrameLight> FrameLight;

	/**
	 * How far the lights reach, which the parts ask for after they have shown a frame.
	 */
	UPROPERTY()
	TObjectPtr<UPerihelionLightReach> LightReach;

	/**
	 * What draws the screens' content, which every part that shows it or is lit by it reads.
	 */
	UPROPERTY()
	TObjectPtr<UPerihelionScreenCanvas> ScreenCanvas;

	/**
	 * The cine camera the player watches through, which the stage spawns at play and owns.
	 */
	UPROPERTY(Transient)
	TObjectPtr<ACineCameraActor> Camera;

	/**
	 * The hall's sound, while the stage plays where it is heard; null elsewhere.
	 */
	UPROPERTY(Transient)
	TObjectPtr<UPerihelionHallSoundComponent> Sound;

	/**
	 * The show's parameter collection, found at play; null where the Generator has not written it.
	 */
	UPROPERTY(Transient)
	TObjectPtr<UMaterialParameterCollection> Collection;

	/**
	 * The transport's moment, seconds, from 0 up to the show's length: read-only over Remote Control.
	 */
	UPROPERTY(VisibleInstanceOnly, BlueprintReadOnly, Category = "Stage", meta = (AllowPrivateAccess = "true"))
	double Seconds = FPerihelionTransport::LaunchSeconds;

	/**
	 * The view shown: read-only over Remote Control.
	 */
	UPROPERTY(VisibleInstanceOnly, BlueprintReadOnly, Category = "Stage", meta = (AllowPrivateAccess = "true"))
	EPerihelionView View = EPerihelionView::Floor;

	/**
	 * `Programmer` while the programmer holds any value, `Playback` otherwise: read-only over Remote Control.
	 */
	UPROPERTY(VisibleInstanceOnly, BlueprintReadOnly, Category = "Stage", meta = (AllowPrivateAccess = "true"))
	EPerihelionControlSource ControlSource = EPerihelionControlSource::Playback;

	/**
	 * The frame the stage shows.
	 */
	Perihelion::FShowFrame Frame;

	/**
	 * The desk's revision the frame shows; none before the first frame.
	 */
	TOptional<uint64> FrameRevision;

	/**
	 * The materials found drawn as the engine's default because their shaders failed
	 * to compile, each reported once, and when the stage looks again, in real seconds.
	 */
	TSet<FString> FallbackMaterials;
	double NextMaterialLookSeconds = 0.0;

	/**
	 * Once a second where the world renders, names every material newly found drawn as the engine's
	 * default (`Perihelion::MaterialFallbacks`) in an error and asks the run to end with 1.
	 */
	void ReportMaterialFallbacks();

	/**
	 * The pose and the screen's aspect the camera stands at; none before it first stands.
	 */
	TOptional<TPair<Perihelion::FViewPose, double>> CameraPlacement;

	/**
	 * How the show was started last, which one that is over is
	 * started by again: from its first beat until somebody has.
	 */
	FPerihelionShowStart Started{.bHasOpening = false};

	/**
	 * The transport, the programmer and the view; every stage has its own
	 * from its construction, so a command never meets a stage without one.
	 */
	TSharedPtr<Perihelion::FDesk> Desk;

	/**
	 * The commands that store drawings while those are being built, from the stage's construction to the end of play.
	 */
	TSharedPtr<Perihelion::FDrawingQueue> Drawings;

	/**
	 * The names of the openings, while the stage plays.
	 */
	TSharedPtr<Perihelion::FOpeningNames> Names;

	/**
	 * What keeps the sound and the desk together, for as long as there is one.
	 */
	TSharedPtr<Perihelion::FSoundConductor> Conductor;

	/**
	 * What keeps the sound of a run that nobody hears in the machine's time; none in any other.
	 */
	TSharedPtr<Perihelion::FUnheardOutput> Unheard;

	/**
	 * How long a picture takes until it is seen, by which the light goes ahead of the sound;
	 * none where there is no sound, or one that does not run in the machine's time.
	 */
	TSharedPtr<Perihelion::FPictureDelay> PictureDelay;

	/**
	 * The tracks the show is played to; every stage has its own list from its construction.
	 */
	TSharedPtr<Perihelion::FShowLoader> Tracks;

	/**
	 * What looks over the score that plays for flashes the limit on flicker leaves out.
	 */
	TSharedPtr<Perihelion::FFlashReviewer> Reviewer;

	/**
	 * What the desk and the sound were last told comes after the track that plays; null where nothing does.
	 */
	TSharedPtr<const Perihelion::FNextTrack> Told;

	/**
	 * What takes such a command from a WebSocket client, while the stage plays.
	 */
	TSharedPtr<Perihelion::FDrawingMessage> DrawingMessage;

	/**
	 * The WebSocket clients the stage pushes its state to.
	 */
	TSharedPtr<Perihelion::FStateSubscriptions> Subscriptions;

	/**
	 * What shows the viewer the flash warning, from play on.
	 */
	TSharedPtr<Perihelion::FFlashWarningHost> Warning;

	/**
	 * Whether the run keeps what its viewer chooses for the next session.
	 */
	bool bKeepsSettings = false;

	/**
	 * What logs the size the view renders at while the stage
	 * plays, for a capture's record (`Perihelion::FRenderedSize`).
	 */
	TSharedPtr<ISceneViewExtension, ESPMode::ThreadSafe> RenderedSizeLog;
};
