#pragma once

#include "CoreMinimal.h"

#include "Backdrop.h"
#include "VenueLayout.h"

/**
 * The LED screens' light in the haze. Every face of the wall and its wings throws its picture's light into the air in
 * front of it, where the haze scatters it toward the eye with its forward peak: the glow that hangs in front of a lit
 * wall. The volumetric fog scatters a light's light with the haze's own phase function, so each region of the screens
 * is a rect light over its face, which lights the fog alone: the surfaces already take the screens' light from their
 * emissive faces through Lumen, which would otherwise count twice. Each frame a sampler material averages the canvas
 * over each region into one texel of a row, and each light's light function reads its region's texel on the GPU in the
 * same frame, so the haze follows the wall's picture with no delay and nothing is read back. Positions are metres in
 * the stage plan's frame.
 */
namespace Perihelion::ScreenLight
{
	/**
	 * The wall's regions across, each one light: 6.5 by 8.5 m. A point of the haze a camera looks through toward the
	 * wall sends it half its light from the wall within 28.5 degrees of the ray (the haze's forward lobe at its
	 * anisotropy of 0.7), a patch about as wide as the point is far from the wall (1.09 times): past 6 to 8 m from the
	 * wall the patch is wider than a region and averages over several, so finer regions would change only the first
	 * metres of haze in front of the wall.
	 */
	inline constexpr int32 WallRegionsAcross = 4;

	/**
	 * The wall's regions up.
	 */
	inline constexpr int32 WallRegionsUp = 2;

	/**
	 * Every region: the wall's, row by row from the bottom left as the audience sees it, then the ten wings, each one
	 * region.
	 */
	inline constexpr int32 RegionCount = WallRegionsAcross * WallRegionsUp + 2 * Backdrop::WingsPerSide;

	/**
	 * The faces of the regions, in the order of the row's texels.
	 */
	PERIHELION_API TConstArrayView<VenueLayout::FPanel> Regions();

	/**
	 * The sampler's points across a region, each of which stands for the picture as coarse as they lie apart
	 * (`StageLedContentWithin`).
	 */
	inline constexpr int32 SamplesAcross = 4;

	/**
	 * The sampler's points up a region.
	 */
	inline constexpr int32 SamplesUp = 4;

	/**
	 * The sampler: an unlit material that draws each region's mean light, as a share of the panels' full white, into
	 * one texel of the row. The Generator writes it.
	 */
	inline constexpr const TCHAR* SamplerMaterial = TEXT("M_ScreenLightSampler");

	/**
	 * The row the sampler draws into, `RegionCount` texels by one, half floats: a render target the Generator writes.
	 */
	inline constexpr const TCHAR* RowTexture = TEXT("RT_ScreenLightRow");

	/**
	 * The lights' light function: the colour of one texel of the row, the region its scalar parameter `RegionParameter`
	 * names. The Generator writes it.
	 */
	inline constexpr const TCHAR* LightFunctionMaterial = TEXT("M_ScreenLightFunction");

	/**
	 * The light function's parameter that names a light's region, its texel's index in the row.
	 */
	inline constexpr const TCHAR* RegionParameter = TEXT("Region");

	/**
	 * The name of a region's instance of the light function, `MI_ScreenLightFunction_<Region>`, which the Generator
	 * writes.
	 */
	PERIHELION_API FString LightFunctionInstance(int32 Region);

	/**
	 * The panels' full white with the master at 1, nits: the LED material's (`ScreenLuminance::LedWall`, which a spec
	 * holds equal). The lights shine at it times the wall's master level.
	 */
	inline constexpr double PanelWhite = 5000.0;

	/**
	 * The share of its on-axis light a region throws into the haze as a rect light, which is a Lambertian face: a
	 * lensed diode keeps its light off-axis as the square root of the cosine (the LED material's), so over the
	 * hemisphere, weighted by the cosine, it throws the integral of the cosine to the 1.5 over that of the cosine,
	 * 2/2.5 = 0.8 of a Lambertian face as bright on its axis.
	 */
	inline constexpr double OffAxisShare = 0.8;

	/**
	 * How far a region's light reaches, metres: past the back wall from the stage, so the fog in front of the wall is
	 * lit wherever a View sees it; the light falls with distance by itself.
	 */
	inline constexpr double Reach = 100.0;
}
