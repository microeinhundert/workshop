#pragma once

#include "CoreMinimal.h"

#include "Flash.h"
#include "PerihelionColorPreset.h"
#include "PerihelionControlSource.h"
#include "PerihelionFlashForecast.h"
#include "PerihelionPhase.h"
#include "PerihelionScreenDrawingState.h"
#include "PerihelionScreenPreset.h"
#include "PerihelionScreenUseState.h"
#include "PerihelionShowState.h"
#include "PerihelionTrackState.h"
#include "Views.h"

#include "PerihelionStageState.generated.h"

/**
 * What the stage reports of itself: what `APerihelionStage::GetState` returns, and what the stage pushes to the
 * WebSocket clients that subscribed to it, whole at first and then the fields that changed.
 */
USTRUCT(BlueprintType)
struct PERIHELION_API FPerihelionStageState
{
	GENERATED_BODY()

	/**
	 * What the stage plays: the show, the opening before it, nothing in a pause
	 * between two of its tracks, or nothing once it has ended with the last.
	 */
	UPROPERTY()
	EPerihelionPhase Phase = EPerihelionPhase::Show;

	/**
	 * How long the opening still plays, seconds of real time, until the show's first beat; 0 in the show.
	 */
	UPROPERTY()
	double OpeningSecondsLeft = 0.0;

	/**
	 * The transport's moment in the track that plays, seconds, from 0 up to its length, where it stands
	 * in the pause after it and once the show is over; 0 all through the opening.
	 */
	UPROPERTY()
	double Seconds = 0.0;

	/**
	 * How long that track lasts, seconds: as long as its score without one.
	 */
	UPROPERTY()
	double LengthSeconds = 0.0;

	/**
	 * The transport's moment in the whole show, seconds, with the tracks before this
	 * one and their pauses; the same as `Seconds` in a show to one track or none.
	 */
	UPROPERTY()
	double ShowSeconds = 0.0;

	/**
	 * How long the whole show lasts, seconds, with its pauses; the same as `LengthSeconds` in a show to one or none.
	 */
	UPROPERTY()
	double ShowLengthSeconds = 0.0;

	/**
	 * The tracks the show is played to, and which of them plays.
	 */
	UPROPERTY()
	FPerihelionShowState Show;

	/**
	 * The track that plays, the one on its way in its place and the one that could not be loaded.
	 */
	UPROPERTY()
	FPerihelionTrackState Track;

	/**
	 * Whether the transport plays.
	 */
	UPROPERTY()
	bool bIsPlaying = true;

	/**
	 * The transport's rate, a multiple of real time, 0 or more.
	 */
	UPROPERTY()
	double Rate = 1.0;

	/**
	 * The tempo the show plays at, beats per minute: the programmed clock's, or the score's times the rate.
	 */
	UPROPERTY()
	double Tempo = 0.0;

	/**
	 * The beat the looks stand on, from 0 up to the score's last: the programmed clock's, or the transport's.
	 */
	UPROPERTY()
	double Beat = 0.0;

	/**
	 * The act the stage plays, counted from 0: the programmed clock's, or the transport's.
	 */
	UPROPERTY()
	int32 Act = 0;

	/**
	 * The view shown.
	 */
	UPROPERTY()
	EPerihelionView View = EPerihelionView::Floor;

	/**
	 * The turn added to the view, degrees.
	 */
	UPROPERTY()
	double Yaw = 0.0;

	/**
	 * The tilt added to the view, degrees, -75 to 70.
	 */
	UPROPERTY()
	double Pitch = 0.0;

	/**
	 * The zoom, 1 to 7.
	 */
	UPROPERTY()
	double Zoom = 1.0;

	/**
	 * `Programmer` while the programmer holds any value on any channel,
	 * `Playback` while playback plays every channel untouched.
	 */
	UPROPERTY()
	EPerihelionControlSource ControlSource = EPerihelionControlSource::Playback;

	/**
	 * `Programmer` while the programmer holds any field of the show's state.
	 */
	UPROPERTY()
	EPerihelionControlSource ShowSource = EPerihelionControlSource::Playback;

	/**
	 * `Programmer` while the programmer holds any channel of any head.
	 */
	UPROPERTY()
	EPerihelionControlSource FixturesSource = EPerihelionControlSource::Playback;

	/**
	 * `Programmer` while the programmer holds any field of any rail or flown batten.
	 */
	UPROPERTY()
	EPerihelionControlSource TrussesSource = EPerihelionControlSource::Playback;

	/**
	 * `Programmer` while the programmer holds any field of any laser projector.
	 */
	UPROPERTY()
	EPerihelionControlSource LasersSource = EPerihelionControlSource::Playback;

	/**
	 * `Programmer` while the programmer holds any field of any strobe.
	 */
	UPROPERTY()
	EPerihelionControlSource StrobesSource = EPerihelionControlSource::Playback;

	/**
	 * `Programmer` while the programmer holds any field of any pixel line.
	 */
	UPROPERTY()
	EPerihelionControlSource PixelLinesSource = EPerihelionControlSource::Playback;

	/**
	 * `Programmer` while the programmer holds what any LED panel shows.
	 */
	UPROPERTY()
	EPerihelionControlSource ScreensSource = EPerihelionControlSource::Playback;

	/**
	 * The most flashes of the room the stage plays in any second, whatever it is asked for. No command changes it.
	 */
	UPROPERTY()
	int32 MostFlashesASecond = Perihelion::FlashLimits::MostASecond;

	/**
	 * The most it plays in any five seconds: one on every beat at 128 BPM. No command changes it.
	 */
	UPROPERTY()
	int32 MostFlashesInFiveSeconds = Perihelion::FlashLimits::MostInFiveSeconds;

	/**
	 * How many flashes that limit has left out since the stage started, those of one moment together as one.
	 */
	UPROPERTY()
	int32 FlashesHeldBack = 0;

	/**
	 * Whether that limit will leave out any of the flashes to come, looked ahead from
	 * the last command that can change the room's light: the show, a head, a strobe,
	 * a pixel line, the screens, a preset, a release, the transport or the softening.
	 */
	UPROPERTY()
	EPerihelionFlashForecast FlashForecast = EPerihelionFlashForecast::NoneHeldBack;

	/**
	 * Whether the stage still loads a score, or looks the one that plays over for flashes that limit leaves out.
	 */
	UPROPERTY()
	bool bIsLookingOverScore = false;

	/**
	 * How many it leaves out of that score, played through from its start, those of one moment together
	 * as one; 0 while the stage is looking. `GetFlashesLeftOut` names their clips and beats.
	 */
	UPROPERTY()
	int32 FlashesLeftOut = 0;

	/**
	 * Whether the viewer chose a show whose flashes are softened to
	 * glows, which the stage keeps from one session to the next.
	 */
	UPROPERTY()
	bool bAreFlashesSoftened = false;

	/**
	 * Whether the viewer has been warned of the show's flashes, which are softened until then whatever the viewer
	 * chose. A run with no viewer to warn, such as a capture, reports `true` from its start.
	 */
	UPROPERTY()
	bool bIsFlashWarningGiven = true;

	/**
	 * Every preset a colour may name: the palette's `Key` and `Accent` as they stand, then those the Director stored.
	 */
	UPROPERTY()
	TArray<FPerihelionColorPreset> ColorPresets;

	/**
	 * Every screen preset the Director stored, in the order they were first stored.
	 */
	UPROPERTY()
	TArray<FPerihelionScreenPreset> ScreenPresets;

	/**
	 * Every drawing the Director stored, in the order they were first stored.
	 */
	UPROPERTY()
	TArray<FPerihelionScreenDrawingState> ScreenDrawings;

	/**
	 * What the programmer holds on the LED panels, a later use over an earlier where they cover the same panel.
	 */
	UPROPERTY()
	TArray<FPerihelionScreenUseState> Screens;

	/**
	 * Whether the stage holds back the light of the LED panels: a picture
	 * brighter than they are rated for, or a flash that would be one too many.
	 */
	UPROPERTY()
	bool bAreScreensHeldBack = false;

	/**
	 * How many lit heads drew a plain disc in the last frame for want of an image: the rig was asked for more different
	 * images at once than it can show (`FixtureOptics::ImageCount`). A command shows in it a frame later.
	 */
	UPROPERTY()
	int32 HeadsWithoutImage = 0;

	/**
	 * Whether two states report the same, field for field.
	 */
	bool operator==(const FPerihelionStageState& Other) const = default;
};
