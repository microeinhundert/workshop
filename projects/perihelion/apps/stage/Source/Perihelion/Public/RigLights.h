#pragma once

#include "CoreMinimal.h"

#include "FixtureOptics.h"
#include "LensLight.h"
#include "LightReach.h"
#include "RigLayout.h"
#include "ShowFrame.h"

/**
 * The rig's light: how a moving head's channels become the spot light that leaves its lens, the shaft its beam draws in
 * the haze and the glow of the lens itself, in physical units (the head's published photometrics,
 * `FFixturePersonality`'s intensities, zoom and lens, with their sources). A narrow zoom concentrates the head's flux
 * into a bright shaft and a wide one spreads it into a soft wash. The pool on the deck is the spot light; the shaft in
 * the air is the beam's in-scattering, integrated along each view ray by the beams' material from the same intensity,
 * so the two carry the same light. Positions are metres in the stage plan's frame, angles degrees.
 */
namespace Perihelion::RigLights
{
	/**
	 * The beams' mesh: a cone from its apex at the plan's origin along +z, a metre long and a metre round at its end,
	 * faced inward so a ray through it meets one face. The Generator writes it.
	 */
	inline constexpr const TCHAR* BeamMesh = TEXT("SM_FixtureBeam");

	/**
	 * The beams' material: the light the haze scatters out of a beam toward the camera
	 * (`Shaders/StageBeam.ush`), added over the scene. The Generator writes it.
	 */
	inline constexpr const TCHAR* BeamMaterial = TEXT("M_FixtureBeam");

	/**
	 * Where a beam's instance holds its apex, Unreal's world, centimetres, three floats. The confetti
	 * and the dust read the same numbers in rows of four (`Shaders/StageBeamData.ush`).
	 */
	inline constexpr int32 BeamApexData = 0;

	/**
	 * Where it holds its axis, a unit vector of that world, three floats.
	 */
	inline constexpr int32 BeamAxisData = 3;

	/**
	 * Where it holds the tangent of the half angle its field fills.
	 */
	inline constexpr int32 BeamTanHalfAngleData = 6;

	/**
	 * Where it holds how far along the axis from the apex the lens is, centimetres.
	 */
	inline constexpr int32 BeamStartData = 7;

	/**
	 * Where it holds how far along it the beam ends, centimetres.
	 */
	inline constexpr int32 BeamEndData = 8;

	/**
	 * Where it holds the intensity on the axis, linear colour times candela, three floats.
	 */
	inline constexpr int32 BeamIntensityData = 9;

	/**
	 * Where it holds the image's right, a unit vector of the world, three floats; its up is the axis crossed with it.
	 */
	inline constexpr int32 BeamImageRightData = 12;

	/**
	 * Where it holds the image's tile in the images' atlas, -1 for a disc (`FixtureOptics`).
	 */
	inline constexpr int32 BeamTileData = 15;

	/**
	 * Where it holds the share of the field a disc is flat over.
	 */
	inline constexpr int32 BeamFlatShareData = 16;

	/**
	 * Where it holds the distance the head is focused at, centimetres.
	 */
	inline constexpr int32 BeamFocusData = 17;

	/**
	 * Where it holds the share of the light that crosses a frost.
	 */
	inline constexpr int32 BeamFrostShareData = 18;

	/**
	 * Where it holds how far the frosts spread it, a Gaussian's deviation over the field's radius.
	 */
	inline constexpr int32 BeamFrostSpreadData = 19;

	/**
	 * Where it holds how far along the axis the jets' fog begins to cut the beam, centimetres (`BeamCut`).
	 */
	inline constexpr int32 BeamCutFromData = 20;

	/**
	 * Where it holds how far along it the fog has taken its share, centimetres.
	 */
	inline constexpr int32 BeamCutToData = 21;

	/**
	 * Where it holds the share of the light that passes the fog.
	 */
	inline constexpr int32 BeamCutPassesData = 22;

	/**
	 * Where it holds which head it is, whose tile of the reach texture says where its light ends (`RaysOf`).
	 */
	inline constexpr int32 BeamHeadData = 23;

	/**
	 * How many floats a beam's instance holds.
	 */
	inline constexpr int32 BeamDataFloats = 24;

	/**
	 * The texture parameter of the beams' material that the rig
	 * sets to the stage's reach texture (`UPerihelionLightReach`).
	 */
	inline constexpr const TCHAR* ReachesParameter = TEXT("Reaches");

	/**
	 * The heads' custom data the lens glass's finish reads (`LensLight`): the light each
	 * lens scatters, seen from outside the beam. What a viewer inside the beam sees
	 * through the lens, the head's image (`FixtureOptics`), the beams' material draws.
	 */
	inline constexpr int32 LensDataFloats = LensLight::CustomDataCount;

	/**
	 * How far in front of the head's pivot (where its pan and tilt axes meet) the light leaves the front lens, metres:
	 * just before its glass, which a profile holds back in its barrel, in the shade of a baffle, 3 cm behind the head's
	 * lip at .3 m. The spot light, the beam's shaft and the glass's glow all start here, so they read as one source.
	 */
	inline constexpr double LensDistance = 0.27;

	/**
	 * The share of the beam's flux the optics scatter out of the beam: the coated lenses' own haze and dust, and the
	 * light their barrel reflects. It is why a lit head's lens shows from wherever it can be seen, not only from inside
	 * its beam (`Shaders/StageLens.ush` shares it among the parts it comes from). An estimate (no maker publishes it;
	 * coated optics in service scatter between a tenth of a percent and a few), set so that the lit face is about six
	 * times as bright as the shaft beside it, as a close photograph of a lit head shows it, in the stage's own air. A
	 * photograph from the side at a known exposure, in air of a known density, would replace it.
	 */
	inline constexpr double LensScatter = 0.009;

	/**
	 * The share of the beam's half angle over which its field is flat: beyond it the light falls off softly to the
	 * cone's edge, in the pool and in the shaft alike. A profile's gate is focused a touch soft on a show (a
	 * hard-focused edge rings on the deck), so the last fifth of the half angle is its penumbra.
	 */
	inline constexpr double FlatShare = 0.8;

	/**
	 * The output below which a head is dark: the light a hundredth of its dimmer passes, a ten-thousandth of full, so a
	 * fade leaves the dark and comes back to it without a step a camera sees.
	 */
	inline constexpr double DarkOutput = 1e-4;

	/**
	 * How far the light reaches, metres: past the hall's far corner from any head, so no beam ends in mid-air.
	 */
	inline constexpr double Reach = 120.0;

	/**
	 * What one head's light is for a state of its channels.
	 */
	struct FHeadLight
	{
		/**
		 * Whether it shines: a dark head is hidden, so it costs nothing.
		 */
		bool bIsLit = false;

		/**
		 * The beam's intensity on its axis, candela.
		 */
		double Candelas = 0.0;

		/**
		 * The beam's colour, linear: the head's colour as it is.
		 */
		FLinearColor Color = FLinearColor::Black;

		/**
		 * The beam's outer half angle, degrees: the edge of its field, half the zoom for an open gate.
		 */
		double OuterConeDegrees = 0.0;

		/**
		 * The half angle inside which the beam is at full, degrees: a disc's flat share;
		 * for a shaped image its outer half angle, the image itself giving its shape.
		 */
		double InnerConeDegrees = 0.0;

		/**
		 * The share of the field's radius the light is flat over: the inner cone's tangent over the outer's.
		 */
		double FlatShare = 0.0;

		/**
		 * Whether its image is shaped beyond a disc, so it needs a tile of the images' atlas
		 * (`FixtureOptics::FHeadImage::bIsShaped`).
		 */
		bool bIsShaped = false;
	};

	/**
	 * Where one head and its beam stand, in the stage plan.
	 */
	struct FHeadPose
	{
		/**
		 * The pivot, metres: where the pan and tilt axes meet.
		 */
		FVector Pivot = FVector::ZeroVector;

		/**
		 * The base's rotation.
		 */
		FQuat Base = FQuat::Identity;

		/**
		 * The yoke's rotation, the base's turned by the pan.
		 */
		FQuat Yoke = FQuat::Identity;

		/**
		 * The head's rotation, the yoke's turned by the tilt: it carries the base's axis (+y) onto the beam.
		 */
		FQuat Head = FQuat::Identity;

		/**
		 * The beam's direction, of unit length.
		 */
		FVector Beam = FVector::UpVector;

		/**
		 * The top of the head's gate as it looks down its beam, of unit length, square to the beam: the image's up
		 * (`FixtureOptics`). The head carries the base's back (-z) onto it.
		 */
		FVector Top = -FVector::ZAxisVector;

		/**
		 * Where the light leaves the lens, metres.
		 */
		FVector Lens = FVector::ZeroVector;
	};

	/**
	 * A head's beam in the air, in the stage plan: the cone its shaft
	 * fills, from the lens to the first surface of the hall its axis meets.
	 */
	struct FHeadBeam
	{
		/**
		 * Where the beam's edges meet behind the lens, metres: the cone's apex.
		 */
		FVector Apex = FVector::ZeroVector;

		/**
		 * The beam's direction, of unit length.
		 */
		FVector Axis = FVector::UpVector;

		/**
		 * The tangent of the beam's outer half angle.
		 */
		double TanHalfAngle = 0.0;

		/**
		 * How far along the axis from the apex the lens is, metres.
		 */
		double Start = 0.0;

		/**
		 * How far along the axis from the apex the beam ends, metres.
		 */
		double End = 0.0;
	};

	/**
	 * The image a head's beam carries, as what the beam lights reads it: a tile of the images' atlas, or an open disc.
	 */
	struct FShownImage
	{
		/**
		 * Its tile in the images' atlas (`FixtureOptics::ImagesParameter`), -1 for a disc.
		 */
		int32 Tile = -1;

		/**
		 * The share of its field's radius a disc is flat over.
		 */
		double FlatShare = 0.0;

		/**
		 * The distance the head is focused at, metres.
		 */
		double FocusMetres = 0.0;

		/**
		 * The share of the light that crosses a frost.
		 */
		double FrostShare = 0.0;

		/**
		 * How far the frosts spread that light, a Gaussian's deviation over the field's radius.
		 */
		double FrostSpread = 0.0;

		/**
		 * The image's right, of unit length and square to the beam, in the stage plan's frame.
		 */
		FVector Right = FVector::XAxisVector;
	};

	/**
	 * What a viewer outside a head's beam sees in its front lens, as
	 * the lens glass takes it (`LensLight`): dark where the head is.
	 */
	struct FLensGlow
	{
		/**
		 * The light the optics scatter out of the beam over the
		 * front lens's area, lumens a square metre, linear colour.
		 */
		FLinearColor Scattered = FLinearColor::Black;

		/**
		 * The sine of the beam's half angle.
		 */
		double FieldSine = 0.0;

		/**
		 * The share of the light that crosses a frost, which fills the front lens evenly.
		 */
		double Frost = 0.0;
	};

	/**
	 * A head's output, the share of its full light, 0 to 1: its dimmer by the curve it dims by
	 * (`FFixturePersonality::DimmerExponent`), through its shutter.
	 */
	PERIHELION_API double Output(const FFixtureState& State);

	/**
	 * The dimmer that gives a share of a head's full light, 0 to 1, with its shutter open.
	 */
	PERIHELION_API double DimmerFor(double Output);

	/**
	 * The intensity on a head's beam axis at full for a zoom, candela: the flux the zoom passes over the solid angle it
	 * spreads it into. Zooms beyond the optics' range draw its ends.
	 */
	PERIHELION_API double FullCandelas(double Zoom);

	/**
	 * A head's light for a state of its channels, its train's image and how far its beam throws,
	 * metres: the field its image fills, the disc's cones softened by the lens's defocus at the throw,
	 * the colour of its filters with the colour wheel's envelope, and the intensity on its axis.
	 */
	PERIHELION_API FHeadLight LightFor(const FFixtureState& State, const FixtureOptics::FHeadImage& Image, double ThrowMetres);

	/**
	 * About how much of the gate's light a train's image lets through, 0 to 1: what the iris leaves open, and half of
	 * it past each gobo. Near enough for what glows with a beam's light rather than shows its image.
	 */
	PERIHELION_API double PassedShare(const FixtureOptics::FHeadImage& Image);

	/**
	 * The glow of a head's front lens for its light and its train's image: `LensScatter`
	 * of the flux the image lets through, the two halves of a split colour wheel mixed.
	 */
	PERIHELION_API FLensGlow GlowFor(const FFixtureState& State, const FixtureOptics::FHeadImage& Image, const FHeadLight& Light);

	/**
	 * How far a head's beam throws from its lens to the first surface of the hall its axis meets, metres.
	 */
	PERIHELION_API double ThrowFor(const FHeadPose& Pose);

	/**
	 * The beam a head throws from where it stands with its light, the given distance.
	 */
	PERIHELION_API FHeadBeam BeamFor(const FHeadPose& Pose, const FHeadLight& Light, double ThrowMetres);

	/**
	 * The beam a head throws from where it stands with its light, to the hall's surface its axis meets.
	 */
	PERIHELION_API FHeadBeam BeamFor(const FHeadPose& Pose, const FHeadLight& Light);

	/**
	 * How far along its axis from the apex the last of a beam's light lands on the hall, metres: a beam that meets a
	 * surface at a slant runs on past where its middle lands.
	 */
	PERIHELION_API double LastLanding(const FHeadBeam& Beam);

	/**
	 * The rays that find where a head's beam ends (`UPerihelionLightReach`): a square of them
	 * over its field, from its image's lower left, in the head's tile of the reach texture
	 * (`LightReachLayout`). They start at the beam's apex and count from its lens on.
	 */
	PERIHELION_API FLightRays RaysOf(const FHeadBeam& Beam, const FVector& ImageRight, int32 Head);

	/**
	 * The intensity the head's spot light carries to where its beam lands, candela: the light's, less what the haze
	 * scattered out of the shaft on the way (`StageHaze::BeamExtinction`).
	 */
	PERIHELION_API double PoolCandelas(const FHeadLight& Light, const FHeadBeam& Beam);

	/**
	 * The state of the rail or flown batten that carries a head in a frame, null for a fixed head.
	 */
	PERIHELION_API const FTrussState* CarrierState(const FShowFrame& Frame, const FRigFixture& Fixture);

	/**
	 * Where a head and its beam stand for its channels, on its
	 * carrier as the carrier stands now (null for a fixed head).
	 */
	PERIHELION_API FHeadPose PoseFor(const FRigFixture& Fixture, const FFixtureState& State, const FTrussState* Carrier);
}
