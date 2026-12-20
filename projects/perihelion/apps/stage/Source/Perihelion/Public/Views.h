#pragma once

#include "Camera/CameraTypes.h"
#include "CoreMinimal.h"

#include "Views.generated.h"

/** The places a person watches the stage from, in the order of the original's view buttons (keys 1 to 8). */
UENUM(BlueprintType)
enum class EPerihelionView : uint8
{
	Floor,
	InCrowd,
	Crane,
	Booth,
	Solo,
	Stage,
	Hall,
	FrontRow,
};

namespace Perihelion
{
	/** The views, `EPerihelionView`'s values. */
	inline constexpr int32 ViewCount = 8;

	/** A view's camera in the original's terms (lines 2351–2353): three.js's YXZ Euler angles, a vertical field of view and a zoom that divides its tangent. */
	struct FViewPose
	{
		/** The camera's position in the original's world, metres. */
		FVector Position = FVector::ZeroVector;

		/** The turn about the original's y axis, radians; 0 looks along -z, at the LED wall. */
		double Yaw = 0.0;

		/** The tilt about the camera's x axis, radians; positive looks up. */
		double Pitch = 0.0;

		/** The vertical field of view before zoom, degrees, as the view table gives it (the aspect's floor applies in `ToUnreal`). */
		double VerticalFieldOfView = 54.0;

		/** The zoom, 1 to 7: it divides the tangent of half the field of view. */
		double Zoom = 1.0;
	};

	/** The views' cameras. Implemented by package G (`Private/Stage/Views.cpp`). */
	namespace Views
	{
		/** A view's camera at a moment of the show, with the person's zoom and the yaw and pitch they added by dragging. */
		PERIHELION_API FViewPose At(EPerihelionView View, int32 Act, double Seconds, double Zoom, double Yaw, double Pitch);

		/** The camera Unreal renders for a pose at a screen aspect (width over height): its position, rotation and horizontal field of view in Unreal's space. */
		PERIHELION_API FMinimalViewInfo ToUnreal(const FViewPose& Pose, double Aspect);
	}
}
