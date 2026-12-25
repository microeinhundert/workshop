#pragma once

#include "CoreMinimal.h"

/**
 * The smoke machines' smoke as the stage's materials read it (`Shaders/StageSmoke.ush`): the assets the Generator
 * writes for it. The three render targets hold nothing of their own: the smoke's pass writes them in every frame with
 * smoke in the air, and a material reads them only while the show says there is some (`ShowParameters::Smoke`).
 */
namespace Perihelion::StageSmoke
{
	/**
	 * The block of lobes the puffs of smoke are cut by, a volume texture that repeats: the height of a cloud's billows,
	 * round domes that meet in creases, in three sizes one on the other.
	 */
	inline constexpr const TCHAR* LobesTexture = TEXT("T_SmokeLobes");

	/**
	 * How many voxels the block has along each side (`StageSmokePuffAt`).
	 */
	inline constexpr int32 LobesVoxels = 64;

	/**
	 * What the smoke lets through of every light's rays (`StageSmokeOnLight`).
	 */
	inline constexpr const TCHAR* OnLightsTarget = TEXT("RT_SmokeOnLights");

	/**
	 * What it lets the camera see along each pixel's ray (`StageSmokeInView`), as large as the picture and twice as
	 * high.
	 */
	inline constexpr const TCHAR* InViewTarget = TEXT("RT_SmokeInView");

	/**
	 * What each pixel shows of the smoke: its light, and in alpha how much of what is behind it hides.
	 */
	inline constexpr const TCHAR* SeenTarget = TEXT("RT_SmokeSeen");

	/**
	 * The material that lays the picture's smoke over what is behind it, before anything that shines in the air is
	 * drawn.
	 */
	inline constexpr const TCHAR* Material = TEXT("M_StageSmoke");

	/**
	 * The box it is drawn on, a metre each way about its middle and faced inward, so a camera in the smoke sees it too.
	 */
	inline constexpr const TCHAR* Mesh = TEXT("SM_StageSmoke");
}
