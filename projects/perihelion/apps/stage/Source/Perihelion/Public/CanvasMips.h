#pragma once

#include "CoreMinimal.h"
#include "Templates/ValueOrError.h"

class UCanvas;
class UMaterialInterface;
class UObject;
class UTextureRenderTarget2D;

/**
 * A render target the canvas draws at play, with mips the materials read it blurred by: its mips built again in a frame
 * after the draw. Built in the frame of the draw (the engine's own `UpdateResourceImmediate` after
 * `EndDrawCanvasToRenderTarget`), they read black on Metal in 5.9 while mip 0 holds the drawing
 * (`projects/perihelion/docs/research/unreal-5.9-on-apple-silicon.md`); built a frame later, they hold it. The tick
 * builds them, since a frozen moment shows no further draw. Any texture drawn at play with mips takes its draw and its
 * mips from here.
 */
namespace Perihelion::CanvasMips
{
	/**
	 * When a target's mips are to be built: in the first frame after its last draw that the owner's tick sees, once.
	 */
	class FSchedule
	{
	public:
		/**
		 * Notes a draw in `Frame` (`GFrameCounter`), which puts its mips off to a later frame.
		 */
		void Drew(uint64 Frame);

		/**
		 * Whether the mips are due in `Frame`: drawn in an earlier frame and not built since.
		 */
		bool IsDue(uint64 Frame) const;

		/**
		 * Notes the mips built.
		 */
		void Built();

	private:
		/**
		 * The frame of the last draw whose mips are not built yet, else unset.
		 */
		TOptional<uint64> DrawnFrame;
	};

	/**
	 * Makes a material ready for a canvas that draws with it once: waits until its shaders and every texture its graph
	 * reads are compiled. The engine draws a material whose shaders still compile as its fallback, and hands the
	 * shaders a black stand-in for a texture that still compiles (`GetDefaultTexture2D`, `Texture2D.cpp`), without a
	 * word in the log: a canvas that draws again shows the texture once it is there, one that draws once keeps the
	 * black. A cooked game's textures are always ready. Fails naming the textures that still compile after the wait.
	 */
	PERIHELION_API TValueOrError<void, FString> MakeReady(UMaterialInterface& Material);

	/**
	 * Draws into `Target` through the canvas (`Paint`, with the canvas and the target's size), builds its mips at once,
	 * which keeps mip 0 current for what reads it this frame, and notes the draw in `Schedule`. Draws nothing where the
	 * world cannot render.
	 */
	PERIHELION_API void Draw(UObject& WorldContext, UTextureRenderTarget2D& Target, FSchedule& Schedule, const TFunctionRef<void(UCanvas& Canvas, const FVector2D& Size)>& Paint);

	/**
	 * Builds `Target`'s mips where `Schedule` says they are due in this frame: call it from the owner's tick every
	 * frame.
	 */
	PERIHELION_API void BuildDue(UTextureRenderTarget2D& Target, FSchedule& Schedule);
}
