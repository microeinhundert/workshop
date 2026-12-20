#pragma once

#include "CoreMinimal.h"

#include "RigLayout.h"
#include "ShowFrame.h"

/**
 * The rig's light: how a moving head's channels become the spot light that leaves its lens and the glow of the lens itself, in physical units. A head sends a fixed luminous flux into its beam at
 * full, so a narrow zoom concentrates it into a bright shaft and a wide one spreads it into a soft wash: the light's intensity is that flux over the beam's solid angle, in candela, scaled by the
 * dimmer and the shutter. The beam a viewer sees in the air is the light's own scattering in the hall's haze; the pool on the deck is the light itself. Positions are metres in the stage plan's
 * frame, angles degrees.
 */
namespace Perihelion::RigLights
{
	/**
	 * The luminous flux a head sends into its beam at full, lumens: an arena beam fixture's, which puts about 260,000 cd on the axis of a 4 degree beam at half and 2,000,000 cd on a 2 degree one
	 * at full, what current beam fixtures' data sheets give, so its shaft reads in a show haze at a camera's exposure for an LED wall at real levels.
	 */
	inline constexpr double FullFlux = 2000.0;

	/** The luminance of a head's front lens at full, seen off its axis, nits: tens of times the image's white, so the lens burns to white with its colour in the bloom round it. */
	inline constexpr double FullLensLuminance = 4000.0;

	/**
	 * The lens glow as the heads' instances carry it, for the finish material: `LensDataFloats` custom data floats from `LensDataFirst`, the glow's linear colour (Rec. 709 primaries) times nits.
	 * A head that writes nothing reads as dark glass.
	 */
	inline constexpr int32 LensDataFirst = 0;
	inline constexpr int32 LensDataFloats = 3;

	/** How far in front of the head's pivot (where its pan and tilt axes meet) the light leaves the lens, metres: the head reaches .3 m forward of its tilt axis. */
	inline constexpr double LensDistance = 0.3;

	/** The front lens's radius, metres: the light's source radius, which softens its shadows and highlights as the real lens does. */
	inline constexpr double LensRadius = 0.133;

	/** The share of the beam's half angle that is its hot core, at full: beyond it the light falls off softly to the cone's edge, as a real lens's beam does. */
	inline constexpr double CoreShare = 0.5;

	/** The narrowest beam a head draws, degrees: the optics' limit, which also keeps the intensity finite. */
	inline constexpr double NarrowestZoom = 0.5;

	/** The output below which a head is dark: a 255th of full, the step a desk's 8-bit dimmer makes. */
	inline constexpr double DarkOutput = 1.0 / 255.0;

	/** How far the light reaches, metres: past the hall's far corner from any head, so no beam ends in mid-air. */
	inline constexpr double Reach = 120.0;

	/** What one head's light is for a state of its channels. */
	struct FHeadLight
	{
		/** Whether it shines: a dark head is hidden, so it costs nothing. */
		bool bIsLit = false;

		/** The beam's intensity on its axis, candela. */
		double Candelas = 0.0;

		/** The beam's colour, linear: the head's colour as it is. */
		FLinearColor Color = FLinearColor::Black;

		/** The beam's outer half angle, degrees: half the zoom. */
		double OuterConeDegrees = 0.0;

		/** The half angle inside which the beam is at full, degrees. */
		double InnerConeDegrees = 0.0;

		/** The light the lens gives off, linear colour times nits. */
		FLinearColor LensLight = FLinearColor::Black;
	};

	/** Where one head and its beam stand, in the stage plan. */
	struct FHeadPose
	{
		/** The pivot, metres: where the pan and tilt axes meet. */
		FVector Pivot = FVector::ZeroVector;

		/** The base's rotation. */
		FQuat Base = FQuat::Identity;

		/** The yoke's rotation, the base's turned by the pan. */
		FQuat Yoke = FQuat::Identity;

		/** The head's rotation, the yoke's turned by the tilt: it carries the base's axis (+y) onto the beam. */
		FQuat Head = FQuat::Identity;

		/** The beam's direction, of unit length. */
		FVector Beam = FVector::UpVector;

		/** Where the light leaves the lens, metres. */
		FVector Lens = FVector::ZeroVector;
	};

	/** A head's output, 0 to 1: its dimmer through its shutter. */
	PERIHELION_API double Output(const FFixtureState& State);

	/** A head's light for a state of its channels. */
	PERIHELION_API FHeadLight LightFor(const FFixtureState& State);

	/** The state of the rail or flown batten that carries a head in a frame, null for a fixed head. */
	PERIHELION_API const FTrussState* CarrierState(const FShowFrame& Frame, const FRigFixture& Fixture);

	/** Where a head and its beam stand for its channels, on its carrier as the carrier stands now (null for a fixed head). */
	PERIHELION_API FHeadPose PoseFor(const FRigFixture& Fixture, const FFixtureState& State, const FTrussState* Carrier);
}
