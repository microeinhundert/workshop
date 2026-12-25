#include "Capture/RenderedSize.h"

#include "Logging/StructuredLog.h"
#include "PostProcess/PostProcessMaterialInputs.h"
#include "SceneView.h"
#include "SceneViewExtension.h"
#include "ScreenPass.h"

#include "Stage/StageLog.h"

namespace
{
	using namespace Perihelion;

	/**
	 * Reads the rectangle the game's view renders to before depth of field and the upscaler, and logs it with the size
	 * the view is shown at whenever either changes.
	 */
	class FRenderedSizeLog final : public FSceneViewExtensionBase
	{
	public:
		/**
		 * Registers with the renderer, which only `FSceneViewExtensions::NewExtension` can ask for.
		 */
		explicit FRenderedSizeLog(const FAutoRegister& AutoRegister) : FSceneViewExtensionBase(AutoRegister)
		{
		}

		/**
		 * Reads the scene colour before depth of field, which still has the size the view renders at, of the game's own
		 * view: not of a scene capture or a reflection.
		 */
		void SubscribeToPostProcessingPass(const EPostProcessingPass Pass, const FSceneView& View, FPostProcessingPassDelegateArray& InOutPassCallbacks, const bool bIsPassEnabled) override
		{
			if (Pass == EPostProcessingPass::BeforeDOF && bIsPassEnabled && View.bIsGameView && !View.bIsSceneCapture)
			{
				InOutPassCallbacks.Add(FPostProcessingPassDelegate::CreateSP(this, &FRenderedSizeLog::Read));
			}
		}

	private:
		/**
		 * Logs the sizes where they changed and hands the scene colour on as it came: an invalid texture would end the
		 * chain with no scene colour, and `CopyFromSlice` copies nothing for the plain 2D texture the scene colour is
		 * here.
		 */
		FScreenPassTexture Read(FRDGBuilder& GraphBuilder, const FSceneView& View, const FPostProcessMaterialInputs& Inputs)
		{
			const FScreenPassTextureSlice SceneColor = Inputs.GetInput(EPostProcessMaterialInput::SceneColor);

			if (const TOptional<FString> Line = Sizes.Observe(SceneColor.ViewRect.Size(), View.UnscaledViewRect.Size()))
			{
				UE_LOGFMT(LogPerihelionStage, Display, "{Line}", *Line);
			}

			return FScreenPassTexture::CopyFromSlice(GraphBuilder, SceneColor);
		}

		/**
		 * The sizes last logged; read and written on the render thread alone.
		 */
		FRenderedSize Sizes;
	};
}

namespace Perihelion
{
	FString FRenderedSize::LineOf(const FIntPoint Rendered, const FIntPoint Output)
	{
		return FString::Printf(TEXT("The view renders at %dx%d and is upscaled to %dx%d."), Rendered.X, Rendered.Y, Output.X, Output.Y);
	}

	TSharedRef<ISceneViewExtension, ESPMode::ThreadSafe> FRenderedSize::Start()
	{
		return FSceneViewExtensions::NewExtension<FRenderedSizeLog>();
	}

	TOptional<FString> FRenderedSize::Observe(const FIntPoint Rendered, const FIntPoint Output)
	{
		const TPair<FIntPoint, FIntPoint> Sizes(Rendered, Output);

		if (Last == Sizes)
		{
			return {};
		}

		Last = Sizes;
		return LineOf(Rendered, Output);
	}
}
