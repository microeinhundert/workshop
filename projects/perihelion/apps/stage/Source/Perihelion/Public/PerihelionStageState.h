#pragma once

#include "CoreMinimal.h"

#include "PerihelionRelease.h"
#include "Views.h"

#include "PerihelionStageState.generated.h"

/** What the stage reports of itself: what `APerihelionStage::GetState` returns, and what the stage pushes to the WebSocket clients that subscribed to it while it changes. */
USTRUCT(BlueprintType)
struct PERIHELION_API FPerihelionStageState
{
	GENERATED_BODY()

	/** The transport's moment, seconds, from 0 up to 90. */
	UPROPERTY()
	double Seconds = 0.0;

	/** Whether the transport plays. */
	UPROPERTY()
	bool bIsPlaying = true;

	/** The transport's rate, a multiple of real time, 0 or more. */
	UPROPERTY()
	double Rate = 1.0;

	/** The tempo the show plays at, beats per minute: the score's 128 times the rate. */
	UPROPERTY()
	double Tempo = 128.0;

	/** The beat the transport stands on, from 0 up to 192. */
	UPROPERTY()
	double Beat = 0.0;

	/** The act the stage plays, 0 to 5: playback's, or the programmer's where it holds one. */
	UPROPERTY()
	int32 Act = 0;

	/** The view shown. */
	UPROPERTY()
	EPerihelionView View = EPerihelionView::Floor;

	/** The turn added to the view, degrees. */
	UPROPERTY()
	double Yaw = 0.0;

	/** The tilt added to the view, degrees, -75 to 70. */
	UPROPERTY()
	double Pitch = 0.0;

	/** The zoom, 1 to 7. */
	UPROPERTY()
	double Zoom = 1.0;

	/** `Programmer` while the programmer holds any value on any channel, `Playback` while playback plays every channel untouched. */
	UPROPERTY()
	EPerihelionControlSource ControlSource = EPerihelionControlSource::Playback;

	/** `Programmer` while the programmer holds any of the show's global parameters. */
	UPROPERTY()
	EPerihelionControlSource ShowSource = EPerihelionControlSource::Playback;

	/** `Programmer` while the programmer holds any parameter of any fixture. */
	UPROPERTY()
	EPerihelionControlSource FixturesSource = EPerihelionControlSource::Playback;

	/** `Programmer` while the programmer holds any parameter of any laser bank. */
	UPROPERTY()
	EPerihelionControlSource LasersSource = EPerihelionControlSource::Playback;
};
