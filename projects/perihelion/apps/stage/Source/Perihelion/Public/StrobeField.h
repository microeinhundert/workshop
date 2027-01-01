#pragma once

#include "CoreMinimal.h"

#include "Flash.h"
#include "LightReach.h"
#include "ShowFrame.h"

/**
 * How a strobe throws its light: the shaders' own file, so C++ and HLSL read the same numbers.
 */
namespace Perihelion::StrobeLayout
{
#include "StageStrobeLayout.ush"
}

/**
 * The strobe field under the hall's roof (`projects/perihelion/docs/design-sheet/roof-lights.md#decision-24`):
 * 56 LED strobes on the rigging grid's even beams, a bar of white between two plates of colour each, and what
 * their light is. Positions are metres in the stage plan.
 */
namespace Perihelion::StrobeField
{
	/**
	 * How far apart the columns hang, metres: every second beam of the grid, the middle one on the centre line.
	 */
	inline constexpr double ColumnSpacing = 12.0;

	/**
	 * Where the first row hangs, metres toward the audience.
	 */
	inline constexpr double FirstRowZ = 4.0;

	/**
	 * How far apart the rows hang, metres: the pitch that keeps the most room to every truss, carrier beam and rod.
	 */
	inline constexpr double RowSpacing = 8.5;

	/**
	 * The height of the axis each head is tilted about, metres, in a bracket clamped under its beam.
	 */
	inline constexpr double AxisHeight = 23.6;

	/**
	 * How far each head is turned from straight down toward the back of the hall, degrees: the crowd takes the flash on
	 * its faces and not on its crowns alone, and nobody who faces the stage has it behind them.
	 */
	inline const double TiltDegrees = StrobeLayout::StrobeTilt;

	/**
	 * How far the face lies from the tilt's axis, metres.
	 */
	inline constexpr double FaceReach = 0.15;

	/**
	 * The size of the face across the hall, metres.
	 */
	inline constexpr double FaceWidth = 0.4;

	/**
	 * Its size along the hall with the head straight down, metres.
	 */
	inline constexpr double FaceDepth = 0.212;

	/**
	 * How wide the white bar in the face's middle is, metres.
	 */
	inline constexpr double BarWidth = 0.377;

	/**
	 * How deep it is, metres.
	 */
	inline constexpr double BarDepth = 0.05;

	/**
	 * How deep each of the two plates beside the bar is, metres. Both are as wide as the bar.
	 */
	inline constexpr double PlateDepth = 0.074;

	/**
	 * The bezel between a plate and the bar, metres.
	 */
	inline constexpr double BezelDepth = 0.003;

	/**
	 * The light of a bar at full, lumens.
	 */
	inline constexpr double BarLumens = 47000.0;

	/**
	 * The light of a strobe's two plates at full white, lumens.
	 */
	inline constexpr double PlatesLumens = 20000.0;

	/**
	 * The luminance of a bar at full, nits: its 49,000 candela on the axis out of its 189 square centimetres. A face is
	 * drawn at as much of it as the View's picture holds (`StageStrobeHeld`), and the lens's glare grows with it.
	 */
	inline constexpr double BarNits = 2600000.0;

	/**
	 * The luminance of a plate at full white, nits.
	 */
	inline constexpr double PlateNits = 78000.0;

	/**
	 * The colour temperature of the bar and of the plates' white, kelvin.
	 */
	inline constexpr double WhiteKelvin = 5600.0;

	/**
	 * Where a face's instance holds the level of its bar, 0 to 1 (`StageAssets::StrobeFaceMaterial`).
	 */
	inline constexpr int32 FaceBarData = 0;

	/**
	 * Where it holds its plates' linear colour times their level, three floats.
	 */
	inline constexpr int32 FacePlatesData = 1;

	/**
	 * Where it holds which of the bar's segments burn, a bit each.
	 */
	inline constexpr int32 FaceSegmentsData = 4;

	/**
	 * How many floats a face's instance holds.
	 */
	inline constexpr int32 FaceDataFloats = 5;

	/**
	 * The mesh the glow of the haze before a face is drawn with: a box about the origin that holds it, its faces turned
	 * inward so each ray through it draws one. The Generator writes it with its material.
	 */
	inline constexpr const TCHAR* GlowMesh = TEXT("SM_StrobeGlow");

	/**
	 * The material: light added over the scene, integrated along each view ray past
	 * the face (`Shaders/StageStrobeGlow.ush`). It is the light the volumetric fog,
	 * whose cells are metres long, leaves out of the haze round a lamp.
	 */
	inline constexpr const TCHAR* GlowMaterial = TEXT("M_StrobeGlow");

	/**
	 * Where a glow's instance holds the middle of its face, Unreal's world, centimetres, three floats.
	 */
	inline constexpr int32 GlowFaceData = 0;

	/**
	 * Where it holds its bar's intensity on the axis, linear colour times candela, three floats.
	 */
	inline constexpr int32 GlowBarData = 3;

	/**
	 * Where it holds its plates', three floats.
	 */
	inline constexpr int32 GlowPlatesData = 6;

	/**
	 * How many floats a glow's instance holds.
	 */
	inline constexpr int32 GlowDataFloats = 9;

	/**
	 * That white, of a luminance of 1.
	 */
	PERIHELION_API FLinearColor White();

	/**
	 * How a source spreads its light: how far off its axis half of it
	 * and a tenth of it are left, degrees, across the hall and along it.
	 */
	struct FFan
	{
		/**
		 * Where half of it is left across the hall, degrees.
		 */
		double HalfAcross = 0.0;

		/**
		 * Where a tenth is left across the hall, degrees.
		 */
		double TenthAcross = 0.0;

		/**
		 * Where half of it is left along the hall, degrees.
		 */
		double HalfAlong = 0.0;

		/**
		 * Where a tenth is left along the hall, degrees.
		 */
		double TenthAlong = 0.0;
	};

	/**
	 * The bar's: a reflector on either side of it closes its light to a fan across the hall.
	 */
	inline const FFan BarFan = {.HalfAcross = StrobeLayout::StrobeBarHalf[0], .TenthAcross = StrobeLayout::StrobeBarTenth[0], .HalfAlong = StrobeLayout::StrobeBarHalf[1], .TenthAlong = StrobeLayout::StrobeBarTenth[1]};

	/**
	 * The plates': bare diodes, wide in every direction.
	 */
	inline const FFan PlateFan = {.HalfAcross = StrobeLayout::StrobePlateHalf[0], .TenthAcross = StrobeLayout::StrobePlateTenth[0], .HalfAlong = StrobeLayout::StrobePlateHalf[1], .TenthAlong = StrobeLayout::StrobePlateTenth[1]};

	/**
	 * The share of its axis' intensity a fan has left along a direction: `Off`
	 * degrees off its axis, `Round` degrees round it from across the hall.
	 */
	PERIHELION_API double FanAt(const FFan& Fan, double Off, double Round);

	/**
	 * The share of its axis' intensity a fan has left toward a direction
	 * of the stage plan, from a strobe that looks where they all look.
	 */
	PERIHELION_API double FanToward(const FFan& Fan, const FVector& Way);

	/**
	 * A fan as the engine reads one from a light's profile (`IESLightProfilesCommon.ush`), at a point
	 * of that texture from (0, 0) to (1, 1): along u from straight ahead of the light to straight
	 * behind it, along v once round it from its own y through its z, which lies across the hall.
	 */
	PERIHELION_API double FanInProfile(const FFan& Fan, const FVector2D& Point);

	/**
	 * The intensity a lumen of a fan has on its axis, candela.
	 */
	PERIHELION_API double CandelasPerLumen(const FFan& Fan);

	/**
	 * The row a strobe hangs in, 0 at the stage.
	 */
	constexpr int32 RowOf(const int32 Strobe)
	{
		return Strobe / StrobeColumnCount;
	}

	/**
	 * The column it hangs in, 0 at house left.
	 */
	constexpr int32 ColumnOf(const int32 Strobe)
	{
		return Strobe % StrobeColumnCount;
	}

	/**
	 * The middle of a strobe's tilt axis.
	 */
	PERIHELION_API FVector PlaceOf(int32 Strobe);

	/**
	 * The middle of its face.
	 */
	PERIHELION_API FVector FaceOf(int32 Strobe);

	/**
	 * The way every strobe looks.
	 */
	PERIHELION_API FVector Beam();

	/**
	 * How much later than the first of the field a strobe flashes by the two spreads of its state, beats.
	 */
	PERIHELION_API double DelayBeatsOf(const FStrobeState& State, int32 Strobe);

	/**
	 * What a strobe's flash shows over a span up to now, by how long its flashes have run: the light its bar and its
	 * plates give in it, and since when it runs on the same clock. A strobe that burns shows all of its light.
	 */
	PERIHELION_API FFlash FlashIn(const FStrobeState& State, int32 Strobe, double Span);

	/**
	 * The light of a strobe, lumens.
	 */
	struct FFlux
	{
		/**
		 * Its bar's, white.
		 */
		double Bar = 0.0;

		/**
		 * Its plates', by colour.
		 */
		FLinearColor Plates = FLinearColor::Black;
	};

	/**
	 * The light a strobe is asked for, with its flash at full.
	 */
	PERIHELION_API FFlux AskedOf(const FStrobeState& State);

	/**
	 * The light it shows in the frame.
	 */
	PERIHELION_API FFlux ShownOf(const FStrobeState& State);

	/**
	 * The share of the whole field's light that light is.
	 */
	PERIHELION_API double ShareOf(const FFlux& Flux);

	/**
	 * The light the whole field shows in a frame, lumens by colour.
	 */
	PERIHELION_API FLinearColor FluxOf(TConstArrayView<FStrobeState> States);

	/**
	 * How strong a strobe shines along its axis, linear colour times candela.
	 */
	struct FIntensity
	{
		/**
		 * Its bar, over `BarFan`.
		 */
		FLinearColor Bar = FLinearColor(0.0f, 0.0f, 0.0f, 0.0f);

		/**
		 * Its plates, over `PlateFan`.
		 */
		FLinearColor Plates = FLinearColor(0.0f, 0.0f, 0.0f, 0.0f);
	};

	/**
	 * The intensity a strobe shows in the frame.
	 */
	PERIHELION_API FIntensity IntensityOf(const FStrobeState& State);

	/**
	 * The strobes that one light of the engine stands for.
	 */
	struct FZone
	{
		/**
		 * The strobes, of one row, next to each other.
		 */
		TArray<int32, TInlineAllocator<StrobeColumnCount>> Strobes;

		/**
		 * The middle of their faces.
		 */
		FVector Middle = FVector::ZeroVector;

		/**
		 * How far the outer ones hang apart, metres.
		 */
		double Length = 0.0;
	};

	/**
	 * The field parted into zones, row by row from the stage and each row from house left: a light for each strobe, or
	 * three to a row (the middle three strobes' and each side's two), or one to a row.
	 */
	PERIHELION_API TArray<FZone> ZonesOf(int32 LightsPerRow);

	/**
	 * The light of a zone as one light throws it.
	 */
	struct FZoneLight
	{
		/**
		 * Its intensity on the axis, linear colour times candela: what its bars and plates have together.
		 */
		FLinearColor Candelas = FLinearColor::Black;

		/**
		 * Whether it spreads as a bar does (`BarFan`), which most of its light
		 * on the axis then comes from, or as the plates do (`PlateFan`).
		 */
		bool bIsBars = true;
	};

	/**
	 * The light a zone shows in a frame.
	 */
	PERIHELION_API FZoneLight LightOf(const FZone& Zone, TConstArrayView<FStrobeState> States);

	/**
	 * The rays that say where a strobe's light ends: a fan over its bar's, from its face on.
	 */
	PERIHELION_API FLightRays RaysOf(int32 Strobe);
}
