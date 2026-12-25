#pragma once

#include "CoreMinimal.h"
#include "SceneViewExtension.h"

#include "ShowParameters.h"
#include "Smoke/SmokeFrame.h"

class FTextureRenderTargetResource;
class UTexture;

namespace Perihelion::SmokeAir
{
	/**
	 * A frame of the smoke as the pass takes it from the game thread.
	 */
	struct FSmokeFrame
	{
		/**
		 * The puffs in the air. The pass has nothing to do where there are none.
		 */
		FSmokeLists Lists;

		/**
		 * The rays of every light, in the stage plan.
		 */
		TArray<FSmokeRays> Rays;

		/**
		 * What each group of the pass follows: which light, and from which of its rays on.
		 */
		TArray<FUintVector2> Groups;

		/**
		 * The lights that shine on the smoke.
		 */
		TArray<FSmokeLight> Lights;

		/**
		 * The show's scalars, in `ShowParameters::Scalars`' order.
		 */
		TArray<float> ShowScalars;

		/**
		 * The show's colours, in the order of `ShowParameters::Vectors`.
		 */
		TStaticArray<FLinearColor, ShowParameters::VectorCount> ShowVectors{InPlace, FLinearColor::Black};

		/**
		 * A full white of the screens at their master level, nits.
		 */
		float WhiteNits = 0.0f;

		/**
		 * The light the hall scatters round the smoke, nits.
		 */
		FLinearColor HallNits = FLinearColor::Black;

		/**
		 * The haze's densities in the air (`StageHaze::Densities`, times its share).
		 */
		FLinearColor HazeDensities = FLinearColor::Black;

		/**
		 * What a beam loses to the haze, per metre.
		 */
		float BeamExtinction = 0.0f;

		/**
		 * The show's time, seconds.
		 */
		float Seconds = 0.0f;

		/**
		 * Where the stage stands in the world.
		 */
		FTransform Stage = FTransform::Identity;
	};

	/**
	 * The textures the pass reads and those it writes, which the stage's materials read in the same frame.
	 */
	struct FSmokeTextures
	{
		/**
		 * The block of lobes the puffs are cut by.
		 */
		const UTexture* Lobes = nullptr;

		/**
		 * The block of folded fog in the hall's air.
		 */
		const UTexture* Air = nullptr;

		/**
		 * The screens' noise.
		 */
		const UTexture* Turbulence = nullptr;

		/**
		 * How far the lights' rays run (`UPerihelionLightReach`).
		 */
		FTextureRenderTargetResource* Reaches = nullptr;

		/**
		 * What the smoke lets through of every light's ray (`StageSmokeOnLight`).
		 */
		FTextureRenderTargetResource* OnLights = nullptr;

		/**
		 * What it lets a camera see along each pixel's ray (`StageSmokeInView`).
		 */
		FTextureRenderTargetResource* InView = nullptr;

		/**
		 * What each pixel shows of it.
		 */
		FTextureRenderTargetResource* Seen = nullptr;
	};

	/**
	 * Hangs the smoke machines' smoke in the air of every frame of a world's game view, once everything solid is drawn
	 * and before anything that shines through the air is (`Shaders/SmokeAir.usf`). The renderer's own fog cannot hold
	 * it: its cells are metres long where the smoke's edge is a hand wide, and the heads' light is drawn by their beams
	 * and not by the fog, so smoke in the fog would hang unlit beside shafts that pass it whole.
	 */
	class FSmokePass final : public FWorldSceneViewExtension
	{
	public:
		/**
		 * A pass for a world.
		 */
		FSmokePass(const FAutoRegister& AutoRegister, UWorld* World);

		/**
		 * Takes a new frame's smoke. On the game thread.
		 */
		void Take(FSmokeFrame&& Frame);

		/**
		 * Takes the textures, again whenever one of them was made anew. On the game thread.
		 */
		void Take(const FSmokeTextures& Textures);

		/**
		 * Draws the smoke.
		 */
		void PreRenderTranslucencyDeferred_RenderThread(FRDGBuilder& GraphBuilder, const FSceneView& View) override;

	private:
		/**
		 * The frame's smoke. This and all below belong to the render thread.
		 */
		FSmokeFrame Frame;

		/**
		 * The lobes, as the shaders read them.
		 */
		FTextureRHIRef Lobes;

		/**
		 * The hall's folds.
		 */
		FTextureRHIRef Air;

		/**
		 * The screens' noise.
		 */
		FTextureRHIRef Turbulence;

		/**
		 * The lights' reaches.
		 */
		FTextureRHIRef Reaches;

		/**
		 * The lights' runs.
		 */
		FTextureRHIRef OnLights;

		/**
		 * The picture's runs.
		 */
		FTextureRHIRef InView;

		/**
		 * The picture of the smoke.
		 */
		FTextureRHIRef Seen;
	};
}
