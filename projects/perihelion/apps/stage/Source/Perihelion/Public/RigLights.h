#pragma once

#include "CoreMinimal.h"

#include "LensLight.h"
#include "RigLayout.h"
#include "ShowFrame.h"

/**
 * ============================================================================================================================================================================================
 * THE HEADS' PHOTOMETRICS, from the manufacturer's published data: the one place the rig's output is written down. The moving heads' personality header (`FFixturePersonality`, on the stage
 * actor's branch) takes these numbers over at the merge, and `RigLights` then reads them there.
 *
 * Reference: Robe FORTE (HP engine), a flagship LED profile: a 1,000 W white LED engine of 82,000 lm at 6,700 K, CRI 70; 50,000 lm out of the fixture in an integrating sphere, 40,000 lm by
 * goniophotometer; zoom 5 to 55 degrees through a 180 mm front lens; a flat field. Robe's photometric report (2022-04-13), printed in the FORTE leaflet of July 2025
 * (https://www.robe.cz/res/downloads/catalogues/ROBE_FORTE_FS_leaflet_online_version.pdf): 115,000 lx at 5 m on the axis at 5 degrees (2,875,000 cd, 16,869 lm in the beam) and 2,520 lx at 5 m
 * at 55 degrees (63,000 cd, 40,607 lm). The zoom's efficiency between the ends follows Ayrton's photometry of the Domino Profile S, the same class
 * (https://www.ayrton.eu/wp-content/uploads/2021/10/Domino-Profile-S_photometry.pdf): at a third of its zoom range it already sends four fifths of its widest beam's flux.
 * ============================================================================================================================================================================================
 */
namespace Perihelion::RigLights::Photometrics
{
	/** The narrowest and the widest beam the zoom draws, full angle, degrees. */
	inline constexpr double NarrowestZoom = 5.0;
	inline constexpr double WidestZoom = 55.0;

	/** The intensity on the beam's axis at full, candela: at the narrowest zoom and at the widest. */
	inline constexpr double NarrowestCandelas = 2875000.0;
	inline constexpr double WidestCandelas = 63000.0;

	/** How the flux in the beam climbs from the narrowest zoom to the widest: it falls short of the widest beam's by the cube of the zoom's remaining share of its range. */
	inline constexpr double ZoomEfficiencyExponent = 3.0;

	/** The front lens's radius, metres: 180 mm across. */
	inline constexpr double LensRadius = 0.09;
}

/**
 * The rig's light: how a moving head's channels become the spot light that leaves its lens, the shaft its beam draws in the haze and the glow of the lens itself, in physical units
 * (`Photometrics` above). A narrow zoom concentrates the head's flux into a bright shaft and a wide one spreads it into a soft wash. The pool on the deck is the spot light; the shaft in the air is
 * the beam's in-scattering, integrated along each view ray by the beams' material from the same intensity, so the two carry the same light. Positions are metres in the stage plan's frame, angles
 * degrees.
 */
namespace Perihelion::RigLights
{
	/** The beams' mesh: a cone from its apex at the plan's origin along +z, a metre long and a metre round at its end, faced inward so a ray through it meets one face. The Generator writes it. */
	inline constexpr const TCHAR* BeamMesh = TEXT("SM_FixtureBeam");

	/** The beams' material: the light the haze scatters out of a beam toward the camera (`Shaders/StageBeam.ush`), added over the scene. The Generator writes it. */
	inline constexpr const TCHAR* BeamMaterial = TEXT("M_FixtureBeam");

	/**
	 * The beam as the beams' instances carry it, for their material, in Unreal's world (centimetres): `BeamDataFloats` custom data floats, the apex (3), the axis (3), the tangent of the half
	 * angle, the lens's and the end's distances from the apex along the axis, and the intensity as linear colour times candela (3).
	 */
	inline constexpr int32 BeamDataFloats = 12;

	/**
	 * The lens glow as the heads' instances carry it, for the lens glass's finish: `LensLight`'s custom data, the lens's luminance along its beam (its intensity over its area, linear Rec. 709
	 * nits) and the cosine of the beam's half angle. A head that writes nothing reads as dark glass.
	 */
	inline constexpr int32 LensDataFloats = LensLight::CustomDataCount;

	/** How far in front of the head's pivot (where its pan and tilt axes meet) the light leaves the lens, metres: the head reaches .3 m forward of its tilt axis. */
	inline constexpr double LensDistance = 0.3;

	/**
	 * The share of the beam's half angle over which its field is flat: beyond it the light falls off softly to the cone's edge, in the pool and in the shaft alike. A profile's gate is focused a
	 * touch soft on a show (a hard-focused edge rings on the deck), so the last fifth of the half angle is its penumbra.
	 */
	inline constexpr double FlatShare = 0.8;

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

		/** The cosine of the beam's half angle, at which the lens falls to half its luminance as the viewer leaves the beam (`LensLight::BeamCosineIndex`). */
		double LensBeamCosine = 0.0;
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

	/** A head's beam in the air, in the stage plan: the cone its shaft fills, from the lens to the first surface of the hall its axis meets. */
	struct FHeadBeam
	{
		/** Where the beam's edges meet behind the lens, metres: the cone's apex. */
		FVector Apex = FVector::ZeroVector;

		/** The beam's direction, of unit length. */
		FVector Axis = FVector::UpVector;

		/** The tangent of the beam's outer half angle. */
		double TanHalfAngle = 0.0;

		/** How far along the axis from the apex the lens is and the beam ends, metres. */
		double Start = 0.0;
		double End = 0.0;
	};

	/** A head's output, 0 to 1: its dimmer through its shutter. */
	PERIHELION_API double Output(const FFixtureState& State);

	/** The intensity on a head's beam axis at full for a zoom, candela: the flux the zoom passes over the solid angle it spreads it into. Zooms beyond the optics' range draw its ends. */
	PERIHELION_API double FullCandelas(double Zoom);

	/** A head's light for a state of its channels. */
	PERIHELION_API FHeadLight LightFor(const FFixtureState& State);

	/** The beam a head throws from where it stands with its light. */
	PERIHELION_API FHeadBeam BeamFor(const FHeadPose& Pose, const FHeadLight& Light);

	/** The intensity the head's spot light carries to where its beam lands, candela: the light's, less what the haze scattered out of the shaft on the way (`StageHaze::BeamExtinction`). */
	PERIHELION_API double PoolCandelas(const FHeadLight& Light, const FHeadBeam& Beam);

	/** The state of the rail or flown batten that carries a head in a frame, null for a fixed head. */
	PERIHELION_API const FTrussState* CarrierState(const FShowFrame& Frame, const FRigFixture& Fixture);

	/** Where a head and its beam stand for its channels, on its carrier as the carrier stands now (null for a fixed head). */
	PERIHELION_API FHeadPose PoseFor(const FRigFixture& Fixture, const FFixtureState& State, const FTrussState* Carrier);
}
