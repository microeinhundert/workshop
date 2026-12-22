#pragma once

#include "CoreMinimal.h"

#include "FixturePersonality.h"
#include "ShowFrame.h"

/**
 * A moving head's optical train, from its gate to its front lens, as one image: what the shutter, the colour wheel, the
 * gobo wheels, the animation wheel, the iris, the framing blades, the prism and the frosts make of the light, evaluated
 * once per frame and drawn in the three places a camera sees it, the pool on a surface, the shaft in the haze and the
 * lens seen from inside the beam.
 *
 * The design, decided against the 5.9 renderer's source (`LightFunctionAtlas.cpp`, `IESLightProfilesCommon.ush`,
 * `MegaLights.cpp`, `TextureRenderTarget2D.cpp`):
 * - One image, drawn once. A head whose train shows more than a disc draws its image into a tile of the images' atlas,
 *   a render target of `ImageCount` tiles (`ImageTileTexels` square, with mips) that the rig creates at play, by
 *   `ImageMaterial` (`Shaders/StageOptics.ush`). Heads whose images match share a tile, so a group programmed alike
 *   draws one image, and a tile is drawn only in a frame its image changed (`ImageVectors` is the image as the
 *   material's parameters, rounded, and two heads with the same vectors share).
 * - On surfaces: the head's spot light carries a light function (`LightFunctionMaterial`, one dynamic instance per
 *   tile) that reads its tile. The engine bakes each light function material into its light function atlas once a frame
 *   and MegaLights, Lumen and the deferred lights sample it (`r.MegaLights.LightFunctions`); its slots are per light
 *   function material, not per light, 16 by default and 256 at most, so an instance per head (498) cannot fit and one
 *   per tile (at most `ImageCount`) does, in an atlas of colour slots as fine as a tile with room for the wall's lights
 *   beside them (`LightFunctionSlots`, set in `Config/DefaultEngine.ini`). The engine drops a light's function unsaid
 *   where its slots run out, so the rig says it (`RigLightsPart`). An IES profile cannot carry a gobo: the engine reads
 *   it by the angle off the axis alone, over ±90° in a few hundred texels (`ComputeLightProfileMultiplier`), a handful
 *   across a narrow beam; a rect light's source texture shapes its emitter, not its projection.
 * - In the shaft: the beams' material (`Shaders/StageBeam.ush`) reads the same tile at each point it integrates, at the
 *   mip the lens's defocus at that point's throw asks for.
 * - On the lens: the same material draws the light leaving the front lens where a view ray meets it, each point of the
 *   lens showing the point of the image that the camera's direction, the point's offset on the lens and the focus pick,
 *   so a camera inside the beam at the focus sees the lens evenly lit by the image's point it stands in, and elsewhere
 *   a window onto the image.
 * - The disc needs no tile. A head whose train shows only a round gate (open, closed down by the iris, softened by the
 *   frosts or the focus) is drawn by its spot light's cones and the beams' profile, which carry the same disc, so tiles
 *   go only to images that need them.
 * - Blur where it is read. The frosts and the defocus spread the image as it is read, by reads over the lens's disc or
 *   the frost's Gaussian, each at the tile's mip as wide as its share: the light function takes them all once a frame,
 *   and the shaft one a sample, which its neighbours average. The tile stays sharp, so a frost or a focus fade redraws
 *   nothing. The rig builds the mips again in a frame after a draw (`CanvasMips`).
 * - No clock of its own. The wheels' and the prism's angles, the prism arm's swing and the strobe's clock are what the
 *   heads' mechanics report in the frame (`FFixtureState`), so a held moment draws one image however long it is held.
 * - Every element takes light and none adds it: a gobo passes its open share, the iris and the blades the share of the
 *   gate they leave open, a prism splits the image's flux across its facets and the frosts spread it. The image is a
 *   share of the open gate's light, 0 to 1 in each band, so the intensity on the axis is the head's
 *   (`RigLights::FullCandelas`) times the image's share there, in the pool, the shaft and the lens alike.
 *
 * Lengths in the image are gate radii: the gate's edge is 1, the beam's edge at the zoom (`FFixtureState::Zoom`); a
 * point of the image at radius r leaves the head at an angle whose tangent is r times the tangent of half the zoom. The
 * image's axes are the head's as it looks down its beam: up is the gate's top (`RigLights::FHeadPose::Top`), right is
 * to its right; angles turn counter-clockwise from right toward up.
 */
namespace Perihelion::FixtureOptics
{
	/**
	 * The gobos' texture: the two wheels' gobos, a tile each (`GoboTile`), as their transmission. The Generator bakes
	 * it from the gobos' designs.
	 */
	inline constexpr const TCHAR* GoboTexture = TEXT("T_Gobos");

	/**
	 * The animation wheel's texture: its pattern round the wheel (across, wrapping) and out from its hub to its rim
	 * (down), as its transmission. The Generator bakes it.
	 */
	inline constexpr const TCHAR* AnimationTexture = TEXT("T_AnimationWheel");

	/**
	 * A black texture that stands for the images' atlas in the materials until the rig sets the atlas it draws, linear
	 * like it. The Generator bakes it.
	 */
	inline constexpr const TCHAR* BlankImages = TEXT("T_FixtureImagesBlank");

	/**
	 * The material that draws one image into its tile (`Shaders/StageOptics.ush`), from a dynamic instance's parameters
	 * (`ImageVectorNames`).
	 */
	inline constexpr const TCHAR* ImageMaterial = TEXT("M_FixtureImage");

	/**
	 * The light function that projects a tile of the atlas from a head's spot light, one dynamic instance per tile.
	 */
	inline constexpr const TCHAR* LightFunctionMaterial = TEXT("M_FixtureLightFunction");

	/**
	 * The texture parameter of the beams' material and the light function that the rig sets to the images' atlas.
	 */
	inline constexpr const TCHAR* ImagesParameter = TEXT("Images");

	/**
	 * The light function's parameter for the tile of the atlas it projects.
	 */
	inline constexpr const TCHAR* TileParameter = TEXT("Tile");

	/**
	 * The light function's parameter for how the pool blurs its tile (`FPoolBlur`): the lens's defocus, the frosts'
	 * share and the frosts' spread.
	 */
	inline constexpr const TCHAR* PoolBlurParameter = TEXT("PoolBlur");

	/**
	 * A tile's texels on a side: a gobo's finest bars stay a few texels wide across the field.
	 */
	inline constexpr int32 ImageTileTexels = 256;

	/**
	 * The atlas's tiles on a side.
	 */
	inline constexpr int32 ImageAtlasTiles = 8;

	/**
	 * The images the atlas holds at once: the distinct images of the rig in one frame.
	 */
	inline constexpr int32 ImageCount = ImageAtlasTiles * ImageAtlasTiles;

	/**
	 * The slots of the engine's light function atlas the stage takes at most in one frame, which
	 * `Config/DefaultEngine.ini` gives it (`r.LightFunctionAtlas.Size` slots a side, colour slots of
	 * `ImageTileTexels`): the engine keys a slot by the light function material, and past the last slot it drops a
	 * light's function unsaid.
	 */
	namespace LightFunctionSlots
	{
		/**
		 * The heads' share: one slot for each tile a lit head projects, at most every tile.
		 */
		inline constexpr int32 Heads = ImageCount;

		/**
		 * The wall's share: the regions of the LED wall whose light falls on the haze, a rect light each whose colour
		 * its own light function reads off the wall.
		 */
		inline constexpr int32 WallRegions = 18;

		/**
		 * Every slot the stage may take at once.
		 */
		inline constexpr int32 Total = Heads + WallRegions;
	}

	/**
	 * The tiles on a side of the gobos' texture, which holds twelve gobos, the rotating wheel's first.
	 */
	inline constexpr int32 GoboAtlasTiles = 4;

	/**
	 * The texels on a side of one gobo's tile.
	 */
	inline constexpr int32 GoboTileTexels = 512;

	/**
	 * The texels of the animation wheel's texture round the wheel.
	 */
	inline constexpr int32 AnimationTexelsRound = 2048;

	/**
	 * The texels of the animation wheel's texture from its hub out to its rim.
	 */
	inline constexpr int32 AnimationTexelsOut = 1024;

	/**
	 * How far a gobo's tile reaches from its centre, gate radii: past the gobo's aperture (`GoboAperture`), so the
	 * holder round it shows dark.
	 */
	inline constexpr double GoboTileReach = 1.1;

	/**
	 * A gobo's aperture in its wheel, gate radii: the gobo shows a touch past the gate. An estimate.
	 */
	inline constexpr double GoboAperture = 1.06;

	/**
	 * The distance between two neighbouring gobos' centres on a wheel where they cross the gate, gate radii: a thin web
	 * of the wheel between their apertures. An estimate.
	 */
	inline constexpr double GoboPitch = 2.24;

	/**
	 * The animation wheel's radius, gate radii: the personality's wheel over its gobos' image.
	 */
	inline constexpr double AnimationWheelRadius = 112.0 / 25.0;

	/**
	 * Where the animation wheel's centre stands above the beam's axis when it is fully in, gate radii: its pattern's
	 * ring lies over the whole gate. An estimate.
	 */
	inline constexpr double AnimationCentreIn = 3.0;

	/**
	 * Where the animation wheel's centre stands above the beam's axis when it is out, gate radii: its rim is clear of
	 * the gate. An estimate.
	 */
	inline constexpr double AnimationCentreOut = AnimationWheelRadius + 1.05;

	/**
	 * The facets of the circular prism, each an image of the gate, set round the axis.
	 */
	inline constexpr int32 CircularPrismFacets = 3;

	/**
	 * The facets of the linear prism, each an image of the gate, set in a row. An estimate.
	 */
	inline constexpr int32 LinearPrismFacets = 4;

	/**
	 * How far each image of the circular prism stands off the axis, gate radii: the images overlap a little. An
	 * estimate.
	 */
	inline constexpr double CircularPrismSpread = 0.6;

	/**
	 * The distance between two neighbouring images of the linear prism, gate radii: the images overlap a little. An
	 * estimate.
	 */
	inline constexpr double LinearPrismPitch = 0.55;

	/**
	 * How long one strobe flash lasts, seconds, at most half the flashes' period: an LED engine's short, hard flash. An
	 * estimate.
	 */
	inline constexpr double FlashSeconds = 0.02;

	/**
	 * How long the camera's shutter stands open for a frame, seconds: the Views' 180° shutter at 60 frames a second. A
	 * strobe's level is its mean over it, as the sensor sees it.
	 */
	inline constexpr double ExposureSeconds = 1.0 / 120.0;

	/**
	 * One framing blade's edge in the gate: it covers the points whose distance along its normal exceeds its offset.
	 */
	struct FBladeEdge
	{
		/**
		 * The edge's normal, of unit length, from the gate's centre toward the blade.
		 */
		FVector2D Normal = FVector2D(0.0, 1.0);

		/**
		 * The edge's distance from the gate's centre along its normal, gate radii: 1 or more leaves the gate open, 0
		 * cuts it through its centre, -1 or less closes it.
		 */
		double Offset = 1.0;
	};

	/**
	 * One head's image, every element in gate radii and degrees, as the frame's channels set its train.
	 */
	struct FHeadImage
	{
		/**
		 * How far the image reaches from the axis, gate radii: the edge of the field its tile, its spot light's cone
		 * and its beam fill.
		 */
		double FieldRadius = 1.0;

		/**
		 * How far in the next colour slot has come, 0 to 1; the boundary between the two filters runs up the gate, the
		 * next slot's coming in from the right. 0 for one filter.
		 */
		double ColorShare = 0.0;

		/**
		 * The colour of the light the image's transmission is relative to: the brighter of the two filters in the gate,
		 * band by band, so neither half passes more than all of a band.
		 */
		FLinearColor Envelope = FLinearColor::White;

		/**
		 * The filter on the gate's left as a share of `Envelope`: the leading slot's.
		 */
		FLinearColor NearColor = FLinearColor::White;

		/**
		 * The filter on the gate's right as a share of `Envelope`: the next slot's, which shows where `ColorShare` is
		 * above 0.
		 */
		FLinearColor FarColor = FLinearColor::White;

		/**
		 * The rotating wheel's gobo in the gate, 0 for the open slot.
		 */
		int32 RotatingGobo = 0;

		/**
		 * The angle the rotating gobo stands at, degrees.
		 */
		double RotatingGoboDegrees = 0.0;

		/**
		 * The static wheel's slot whose aperture leads in the gate, 0 for the open slot.
		 */
		int32 StaticGobo = 0;

		/**
		 * How far the static wheel's next slot has come in, 0 to 1: a half-and-half image at a half.
		 */
		double StaticGoboShare = 0.0;

		/**
		 * How far the animation wheel's centre stands above the axis, gate radii (`AnimationCentreOut` when out).
		 */
		double AnimationCentre = AnimationCentreOut;

		/**
		 * The angle the animation wheel stands at, degrees.
		 */
		double AnimationDegrees = 0.0;

		/**
		 * The prism on the arm.
		 */
		EPrism Prism = EPrism::None;

		/**
		 * The images the prism makes of the gate, 1 without a prism.
		 */
		int32 Facets = 1;

		/**
		 * The angle the prism stands at, degrees.
		 */
		double PrismDegrees = 0.0;

		/**
		 * The share of the beam that crosses the prism, 0 to 1: the arm reaches the beam's edge half way through its
		 * swing (`FFixtureState::PrismInsertion`) and covers it whole at the end, and the share it does not cover makes
		 * the plain image beside the facets'.
		 */
		double PrismShare = 0.0;

		/**
		 * The framing blades' edges, top, right, bottom and left before the module's rotation.
		 */
		TStaticArray<FBladeEdge, 4> Blades = TStaticArray<FBladeEdge, 4>(InPlace, FBladeEdge());

		/**
		 * The iris's radius, gate radii: 1 open, the personality's smallest when closed.
		 */
		double IrisRadius = 1.0;

		/**
		 * The share of the light that crosses a frost.
		 */
		double FrostShare = 0.0;

		/**
		 * How far the frosts spread that light, a Gaussian's deviation, gate radii.
		 */
		double FrostBlur = 0.0;

		/**
		 * Whether the image is more than a round disc, so it needs a tile of the atlas.
		 */
		bool bIsShaped = false;

		/**
		 * The radius inside which the disc of an image that is not shaped is at its peak, gate radii, as the spot
		 * light's cones and the beams' profile draw it: the iris closes it and the frosts spread it.
		 */
		double DiscInner = 0.8;

		/**
		 * The radius at which that disc has fallen off to nothing, gate radii.
		 */
		double DiscOuter = 1.0;

		/**
		 * The light on that disc's axis as a share of the open gate's: the frosts lower it as they spread the flux.
		 */
		double DiscPeak = 1.0;
	};

	/**
	 * How many vector parameters the image material takes an image in (`ImageVectorNames`).
	 */
	inline constexpr int32 ImageVectorCount = 11;

	/**
	 * The image as the image material's vector parameters take it (`ImageVectorNames`, red to blue, alpha unused), each
	 * value rounded below what a tile shows, so equal images compare equal.
	 */
	using FImageVectors = TStaticArray<FLinearColor, ImageVectorCount>;

	/**
	 * The image material's vector parameters: the field (field radius, iris radius, colour share), the two colours, the
	 * rotating gobo (its tile in `GoboTexture` or -1, its angle in radians), the static wheel (the leading and the next
	 * slot's tiles or -1, the share), the animation wheel (centre, radians), the prism (facets, radians, the share of
	 * the beam it covers, negative for the linear prism) and the four blades (normal, offset).
	 */
	PERIHELION_API TConstArrayView<const TCHAR*> ImageVectorNames();

	/**
	 * The tile of `GoboTexture` a gobo of the rotating wheel or the static wheel (1 to 6) draws from; -1 for the open
	 * slot 0.
	 */
	PERIHELION_API int32 GoboTile(bool bIsRotating, int32 Gobo);

	/**
	 * The flash-and-pulse part of a shutter's level at a moment of the head's strobe clock
	 * (`FFixtureState::StrobeSeconds`), 0 to 1, averaged over the camera's exposure up to it: 1 for a steady shutter.
	 * `Head` seeds a random strobe, so heads flash apart.
	 */
	PERIHELION_API double StrobeLevel(EShutterMode Mode, double Rate, int32 Head, double StrobeSeconds);

	/**
	 * The image a head's train makes of its gate, from its channels and the positions its mechanics report (the wheels'
	 * and the prism's angles, the prism arm's swing).
	 */
	PERIHELION_API FHeadImage ImageFor(const FFixtureState& State, const FFixturePersonality& Personality);

	/**
	 * The image's vector parameters (`ImageVectorNames`).
	 */
	PERIHELION_API FImageVectors ImageVectors(const FHeadImage& Image);

	/**
	 * The centres of a prism's images in the gate, gate radii: the axis alone without a prism.
	 */
	PERIHELION_API TArray<FVector2D, TInlineAllocator<LinearPrismFacets>> FacetCentres(const FHeadImage& Image);

	/**
	 * The share of the open gate's light at a point of the image, red, green and blue as shares of `Envelope`, gate
	 * radii, with every gobo and the animation wheel open, unblurred: the colour split, the gate's soft edge closed
	 * down by the iris, the blades and the prism. The image material's HLSL (`StageOpticsImage`) draws the same train
	 * with the gobos.
	 */
	PERIHELION_API FLinearColor TransmissionAt(const FHeadImage& Image, const FVector2D& Point);

	/**
	 * The share of the open gate's flux the image passes (`TransmissionAt` over the field, weighed by luminance): 1 for
	 * an open gate.
	 */
	PERIHELION_API double FluxShare(const FHeadImage& Image);

	/**
	 * The angle the lens's defocus spreads a point of the image over at a throw, degrees: the front lens's radius times
	 * how far the throw is from the focus, in reciprocal metres.
	 */
	PERIHELION_API double DefocusDegrees(double ThrowMetres, double FocusMetres, const FFixturePersonality& Personality);

	/**
	 * How a head's image is blurred where it lands: by the lens's defocus at the throw and by the frosts, each spread
	 * as its deviation over the field's radius. The image itself is as before, so a focus pull or a frost draws no tile
	 * again.
	 */
	struct FPoolBlur
	{
		/**
		 * The defocus's spread: 0 where it falls within a texel of the tile, so the image lands as sharp as it is
		 * drawn.
		 */
		float Defocus = 0.0f;

		/**
		 * The share of the light that crosses a frost.
		 */
		float FrostShare = 0.0f;

		/**
		 * The frosts' spread.
		 */
		float FrostSpread = 0.0f;

		/**
		 * Whether two pools blurred so look the same side by side: each spread within a quarter of the other's, and as
		 * much of the light frosted within a sixteenth; a sharp pool is like no soft one.
		 */
		PERIHELION_API bool IsLike(const FPoolBlur& Other) const;

		/**
		 * Whether two blurs are the same, value for value, so the light function's parameter need not be set again.
		 */
		bool operator==(const FPoolBlur& Other) const = default;
	};

	/**
	 * The blur of a head's image, from its zoom, its focus distance and how far its beam throws, metres.
	 */
	PERIHELION_API FPoolBlur PoolBlurFor(const FHeadImage& Image, const FFixtureState& State, double ThrowMetres, const FFixturePersonality& Personality);
}
