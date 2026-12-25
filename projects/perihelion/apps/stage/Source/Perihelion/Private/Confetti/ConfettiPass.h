#pragma once

#include <atomic>

#include "CoreMinimal.h"
#include "RHIGPUReadback.h"
#include "RenderGraphResources.h"
#include "SceneViewExtension.h"

#include "Confetti/ConfettiLight.h"
#include "ConfettiCatchUp.h"
#include "ShowParameters.h"

class FTextureRenderTargetResource;

namespace Perihelion
{
	/**
	 * The confetti as the game has it in a frame.
	 */
	struct FConfettiFrame
	{
		/**
		 * How many pieces the last shot threw; 0 for no shot.
		 */
		int32 Pieces = 0;

		/**
		 * How long ago that was, seconds.
		 */
		double Seconds = 0.0;

		/**
		 * How many the shot before it threw; 0 for none. Its pieces lie until those of the last come down.
		 */
		int32 EarlierPieces = 0;

		/**
		 * How long ago that one was.
		 */
		double EarlierSeconds = 0.0;

		/**
		 * Where the stage stands in the world.
		 */
		FTransform Stage;

		/**
		 * The lit heads' beams, as `UPerihelionRigLightsPart::LitBeams` has them.
		 */
		TArray<FVector4f> Beams;

		/**
		 * How fast they thin in the haze, a metre.
		 */
		float BeamExtinction = 0.0f;

		/**
		 * The atlas of the images they carry; null where none was drawn, and no beam lights the pieces then.
		 */
		FTextureRenderTargetResource* Images = nullptr;

		/**
		 * How far the lights' rays run (`UPerihelionLightReach`).
		 */
		FTextureRenderTargetResource* Reaches = nullptr;

		/**
		 * What the smoke machines' smoke lets through of them; null while there is none in the air.
		 */
		FTextureRenderTargetResource* SmokeOnLights = nullptr;

		/**
		 * The stretches of the lasers' figures (`ConfettiLight::LasersOf`).
		 */
		TArray<FVector4f> Lasers;

		/**
		 * Every screen region by region.
		 */
		TArray<ConfettiLight::FRegion> Regions;

		/**
		 * What burns, two rows to a light.
		 */
		TArray<FVector4f> Fires;

		/**
		 * What the hall throws back of the rig's light from every way, nits.
		 */
		FLinearColor HallNits = FLinearColor::Black;

		/**
		 * The screens' noise.
		 */
		FTextureReferenceRHIRef Turbulence;

		/**
		 * The show's scalars, in the order of `ShowParameters::Scalars`.
		 */
		TArray<float> ShowScalars;

		/**
		 * The show's colours, in the order of `ShowParameters::Vectors`.
		 */
		TStaticArray<FLinearColor, ShowParameters::VectorCount> ShowVectors{InPlace, FLinearColor::White};

		/**
		 * A full white of the screens at their master level, nits.
		 */
		float WhiteNits = 0.0f;

		/**
		 * Whether the engine lights every piece, however small it is seen: where a light shines that the pass knows
		 * nothing of.
		 */
		bool bIsLitWhole = false;

		/**
		 * Whether the pieces in the air and on the ground are counted and logged.
		 */
		bool bIsCounted = false;
	};

	/**
	 * What the confetti's pass leaves for the draw: the pieces in the picture and how many there are. Of the rendering
	 * thread alone, shared by the pass and the component's proxy.
	 */
	struct FConfettiDraw
	{
		/**
		 * The pieces; none where the picture has no confetti.
		 */
		TRefCountPtr<FRDGPooledBuffer> Shown;

		/**
		 * What the draw is told.
		 */
		TRefCountPtr<FRDGPooledBuffer> Arguments;

		/**
		 * The pieces near the lens, in the picture or beside it, whose shadows the engine traces.
		 */
		TRefCountPtr<FRDGPooledBuffer> Cast;

		/**
		 * Whether the last frame wrote them.
		 */
		bool bIsReady = false;
	};

	/**
	 * Lets the confetti fall and finds what of it the game's picture shows (`Shaders/ConfettiAir.usf`). A piece's place
	 * is worked out in steps of a tenth of a second from the shot on, so a shot's moment looks the same however the
	 * show came to it. A jump may spread the steps over several frames (`Perihelion.Confetti.CatchUp`), which show no
	 * confetti and let no capture be taken.
	 */
	class FConfettiPass final : public FWorldSceneViewExtension
	{
	public:
		/**
		 * A pass for a world.
		 */
		FConfettiPass(const FAutoRegister& AutoRegister, UWorld* World);

		/**
		 * What it leaves for the draw.
		 */
		TSharedRef<FConfettiDraw, ESPMode::ThreadSafe> Draw() const
		{
			return Drawn;
		}

		/**
		 * Takes a frame. On the game thread.
		 */
		void Take(FConfettiFrame&& NewFrame);

		/**
		 * Takes the people of the audience: where each stands, metres on the stage plan, and in the last component how
		 * tall they are. On the game thread, once.
		 */
		void Take(TArray<FVector4f>&& NewPeople);

		/**
		 * Asks to be called once the ray-traced scene stands, until the map of the ground is drawn.
		 */
		ESceneViewExtensionFlags GetFlags() const override;

		/**
		 * Holds a capture asked for back while the confetti catches up with its moment. On the game thread.
		 */
		void BeginRenderViewFamily(FSceneViewFamily& Family) override;

		/**
		 * Takes the pieces on to the frame's moment and picks those in the picture, before anything is drawn.
		 */
		void PreRenderView_RenderThread(FRDGBuilder& GraphBuilder, FSceneView& View) override;

		/**
		 * Draws the map of the ground.
		 */
		void PostTLASBuild_RenderThread(FRDGBuilder& GraphBuilder, FSceneView& View) override;

		/**
		 * Keeps how far the solid things of the picture stand, for the next picture to leave out the pieces they hide.
		 */
		void PreRenderTranslucencyDeferred_RenderThread(FRDGBuilder& GraphBuilder, const FSceneView& View) override;

		/**
		 * Logs the count that has come back from the graphics card.
		 */
		void PostRenderViewFamily_RenderThread(FRDGBuilder& GraphBuilder, FSceneViewFamily& Family) override;

	private:
		/**
		 * One shot's pieces on the graphics card.
		 */
		struct FShot
		{
			/**
			 * The pieces.
			 */
			TRefCountPtr<FRDGPooledBuffer> Pieces;

			/**
			 * How many there are.
			 */
			int32 Count = 0;

			/**
			 * The step they are at.
			 */
			int32 Step = 0;

			/**
			 * The moment they were shown at, seconds after the shot.
			 */
			double Seconds = 0.0;
		};

		/**
		 * A capture that waits, as it was asked for.
		 */
		struct FHeldCapture
		{
			/**
			 * The file it goes to.
			 */
			FString File;

			/**
			 * Whether it shows the interface.
			 */
			bool bHasInterface = false;

			/**
			 * The part of the picture it takes; all of it where that is empty.
			 */
			FIntRect Part;

			/**
			 * Whether it leaves the editor about the game out.
			 */
			bool bIsGameOnly = false;
		};

		struct FPicture;

		/**
		 * Takes a shot's pieces toward a moment as far as the frame's work reaches, from the start where the moment
		 * lies before theirs or they are another count. Returns whether they are there.
		 */
		bool Advance(FRDGBuilder& GraphBuilder, const FSceneView& View, FShot& Shot, int32 Count, double Seconds, FRDGBufferSRV* Barrels, ConfettiCatchUp::FFrameWork& Work);

		/**
		 * Takes both shots toward the frame's moment, the last one first, and tells the game thread and the caller
		 * whether they are there.
		 */
		bool CatchUp(FRDGBuilder& GraphBuilder, const FSceneView& View, FRDGBufferSRV* Barrels);

		/**
		 * Makes room for what the draw reads of so many pieces, where there is too little.
		 */
		void MakeRoom(uint32 Pieces);

		/**
		 * The shots at the frame's moment as the picture sees them, which is then the moment they were shown at, and
		 * what their passes write into.
		 */
		FPicture PictureOf(FRDGBuilder& GraphBuilder, const FSceneView& View, FRDGBufferSRV* Barrels);

		/**
		 * Picks each shot's pieces in the picture, and those near enough to cast a shadow.
		 */
		void Pick(FRDGBuilder& GraphBuilder, const FPicture& Picture) const;

		/**
		 * Tells the draw and the pass that lights the picked pieces how many there are.
		 */
		static void Arrange(FRDGBuilder& GraphBuilder, const FPicture& Picture);

		/**
		 * Lights the picked pieces and hands them to the draw.
		 */
		void Shine(FRDGBuilder& GraphBuilder, const FPicture& Picture) const;

		/**
		 * Hands the pieces near the lens to the lights' shadows.
		 */
		void CastShadows(FRDGBuilder& GraphBuilder, const FPicture& Picture) const;

		/**
		 * Lets the pieces fall anew where a later map of the ground shows another one than they fell on.
		 */
		void FallAgainWhereGroundChanged();

		/**
		 * Whether the map of the ground is still to be drawn: the scene's triangles arrive over the first frames.
		 */
		bool IsGroundDue() const;

		/**
		 * What the draw reads.
		 */
		TSharedRef<FConfettiDraw, ESPMode::ThreadSafe> Drawn;

		/**
		 * The frame, on the rendering thread.
		 */
		FConfettiFrame Frame;

		/**
		 * The last shot.
		 */
		FShot Last;

		/**
		 * The shot before it.
		 */
		FShot Earlier;

		/**
		 * The farthest depth of each block of the last picture; none before the first.
		 */
		TRefCountPtr<IPooledRenderTarget> Covered;

		/**
		 * How many blocks that picture had across and up, the last ones in part.
		 */
		FVector2D CoveredBlocks = FVector2D::ZeroVector;

		/**
		 * What takes a point of the stage's own space into that picture.
		 */
		FMatrix StageToCovered = FMatrix::Identity;

		/**
		 * The map of the ground.
		 */
		TRefCountPtr<IPooledRenderTarget> Ground;

		/**
		 * How much of it is another than on the map before, on its way back from the graphics card.
		 */
		TUniquePtr<FRHIGPUBufferReadback> GroundChange;

		/**
		 * Whether the confetti is at its frame's moment, or there is none; the rendering thread tells the game thread.
		 */
		std::atomic<bool> bHasCaughtUp = true;

		/**
		 * How long a capture waits for that. On the game thread.
		 */
		ConfettiCatchUp::FCaptureWait Wait;

		/**
		 * The capture that waits. On the game thread.
		 */
		TOptional<FHeldCapture> Held;

		/**
		 * The map of who stands where.
		 */
		TRefCountPtr<FRDGPooledBuffer> Standing;

		/**
		 * The people on the graphics card.
		 */
		TRefCountPtr<FRDGPooledBuffer> Audience;

		/**
		 * The people as the game handed them over, until they are on the graphics card.
		 */
		TArray<FVector4f> People;

		/**
		 * How many frames the pass has seen.
		 */
		int32 Frames = 0;

		/**
		 * The counts on their way back from the graphics card.
		 */
		TUniquePtr<FRHIGPUBufferReadback> Counted;
	};
}
