#pragma once

#include "CoreMinimal.h"

#include "Views.generated.h"

/**
 * The places a person watches the stage from.
 */
UENUM(BlueprintType)
enum class EPerihelionView : uint8
{
	/**
	 * On the floor in the middle of the hall, 34 m from the stage; in acts 4 and 5 off to the right and wider.
	 */
	Floor UMETA(DisplayName = "Floor"),

	/**
	 * Among the crowd, 27 m from the stage, at eye height.
	 */
	InCrowd UMETA(DisplayName = "InCrowd"),

	/**
	 * A camera crane at the back of the hall, flown across and up and down from mark to mark.
	 */
	Crane UMETA(DisplayName = "Crane"),

	/**
	 * Behind the performer at the booth, looking out at the crowd.
	 */
	Booth UMETA(DisplayName = "Booth"),

	/**
	 * On the front of the deck to the audience's right, looking across the stage.
	 */
	Stage UMETA(DisplayName = "Stage"),

	/**
	 * High in the upstage corner to the audience's left, looking out over the hall.
	 */
	Hall UMETA(DisplayName = "Hall"),

	/**
	 * At the barricade, looking back over the front rows.
	 */
	FrontRow UMETA(DisplayName = "FrontRow"),
};

namespace Perihelion
{
	struct FCranePose;
	struct FShowState;

	/**
	 * The views, `EPerihelionView`'s values.
	 */
	inline constexpr int32 ViewCount = 7;

	/**
	 * A view's camera at one moment, in the stage plan's frame (metres; x across the stage, positive to the audience's
	 * right; y up from the hall's floor; z toward the audience from the stage's centre line).
	 */
	struct FViewPose
	{
		/**
		 * Where the camera stands, metres.
		 */
		FVector Position = FVector::ZeroVector;

		/**
		 * The turn about the vertical, degrees: 0 looks upstage at the LED wall, positive turns to the left.
		 */
		double Yaw = 0.0;

		/**
		 * The tilt, degrees: positive looks up.
		 */
		double Pitch = 0.0;

		/**
		 * The height of the view, degrees, at zoom 1 on a 16:9 screen; a narrower screen widens it.
		 */
		double VerticalFieldOfView = 54.0;

		/**
		 * The zoom, 1 to 7: it multiplies the lens's focal length.
		 */
		double Zoom = 1.0;

		/**
		 * The point the lens focuses on, metres.
		 */
		FVector FocusPoint = FVector::ZeroVector;

		/**
		 * Whether two poses place and point the camera the same, field for field.
		 */
		bool operator==(const FViewPose& Other) const = default;
	};

	/**
	 * What every View's camera has in common: a concert's 60p broadcast camera, its numbers in one
	 * place for everything that depends on them, the exposure (`FCameraExposure`), the motion blur
	 * (`ImagePart`, the stage's lens) and the effects' streaks (`EffectDevices::ShutterSeconds`).
	 */
	namespace ViewCamera
	{
		/**
		 * The frame rate, frames a second: the 60p a show's image magnification and stream run at.
		 */
		inline constexpr double FrameRate = 60.0;

		/**
		 * The shutter's angle, degrees: the share of each frame's time the shutter is open, times 360. Open for half of
		 * it, 180, is film's habit and the stage's choice: a broadcast camera can also run with its shutter off, open
		 * for the whole frame, which blurs twice as long and takes in a stop more light.
		 */
		inline constexpr double ShutterAngle = 180.0;

		/**
		 * How long the shutter is open, seconds: 1/120 s, the time the exposure
		 * meters and the motion blur and the effects' streaks smear over.
		 */
		inline constexpr double ShutterSeconds = ShutterAngle / 360.0 / FrameRate;
	}

	/**
	 * A cine camera's lens and sensor for a pose: what
	 * `UCineCameraComponent` takes beside its exposure (`FCameraExposure`).
	 */
	struct FViewLens
	{
		/**
		 * The focal length, millimetres.
		 */
		double FocalLength = 35.0;

		/**
		 * The sensor's width, millimetres.
		 */
		double SensorWidth = 23.76;

		/**
		 * The sensor's height, millimetres.
		 */
		double SensorHeight = 13.365;

		/**
		 * The distance the lens focuses at, centimetres, Unreal's unit.
		 */
		double FocusDistance = 1000.0;

		/**
		 * The shutter's angle, degrees, which sets the motion blur: the camera's.
		 */
		double ShutterAngle = ViewCamera::ShutterAngle;

		/**
		 * The aperture's blades, which shape the out-of-focus highlights: a cinema prime's 11.
		 */
		int32 DiaphragmBladeCount = 11;
	};

	/**
	 * Where the views' cameras stand at one moment, metres, in
	 * `EPerihelionView`'s order, and none where no stage has placed them.
	 */
	using FCameraPlaces = TArray<FVector, TFixedAllocator<ViewCount>>;

	/**
	 * The views' cameras: the design sheet of the seven positions and how each
	 * moves, zooms and focuses. Implemented in `Private/Stage/Views.cpp`.
	 */
	namespace Views
	{
		/**
		 * The act whose framing the views have in a show's state: its own in the built-in score, and that
		 * score's first in a loaded one, whose acts have no framing of theirs (`FShowState::bHasOwnActs`).
		 */
		PERIHELION_API int32 ActFraming(const FShowState& State);

		/**
		 * A view's camera in an act, with the crane's where its operators have it,
		 * the watcher's zoom and the turn and tilt they added, degrees.
		 */
		PERIHELION_API FViewPose At(EPerihelionView View, int32 Act, const FCranePose& Crane, double Zoom, double Yaw, double Pitch);

		/**
		 * The same at a moment of the built-in show, seconds.
		 */
		PERIHELION_API FViewPose At(EPerihelionView View, int32 Act, double Seconds, double Zoom, double Yaw, double Pitch);

		/**
		 * Whether the picture cuts from one pose to the next, to another view or to where
		 * an act takes a view, rather than the camera moving, turning or zooming there.
		 */
		PERIHELION_API bool IsCut(const FViewPose& Before, const FViewPose& After);

		/**
		 * Where every view's camera stands in an act, with the crane's where its operators
		 * have it: whichever is watched, the lasers keep out of them all.
		 */
		PERIHELION_API FCameraPlaces Places(int32 Act, const FCranePose& Crane);

		/**
		 * The same at a moment of the built-in show, seconds.
		 */
		PERIHELION_API FCameraPlaces Places(int32 Act, double Seconds);

		/**
		 * Where a pose places the camera in Unreal's world: its location in centimetres and its rotation, not rolled.
		 */
		PERIHELION_API FTransform Placement(const FViewPose& Pose);

		/**
		 * The lens that shows a pose on a screen of an aspect (width over height): a 16:9 sensor, the focal length for
		 * the pose's height and zoom, and the focus on its point.
		 */
		PERIHELION_API FViewLens Lens(const FViewPose& Pose, double Aspect);

		/**
		 * The view a name names, ignoring case and hyphens, so `in-crowd`
		 * and `InCrowd` are the same view; none for a name of no view.
		 */
		PERIHELION_API TOptional<EPerihelionView> FromName(FStringView Name);
	}
}
