#include "Engine/TextureRenderTarget2D.h"

#include "Kernel/GeneratorContext.h"
#include "Kernel/GeneratorStep.h"
#include "ScreenAtlas.h"
#include "StageAssets.h"

/**
 * The texture the screens' content is drawn into, which the materials that show it or are lit by it read: black until a
 * game draws it, and with mips, so whatever sees the screens small or from afar reads their mean.
 */
PERIHELION_GENERATOR_STEP(ScreenAtlas, Perihelion::StepOrder::Textures)
{
	using namespace Perihelion;

	UTextureRenderTarget2D& Atlas = Context.NewAsset<UTextureRenderTarget2D>(StageAssets::TexturePath(ScreenAtlas::Texture));
	Atlas.RenderTargetFormat = RTF_RGBA16f;
	Atlas.SRGB = false;
	Atlas.ClearColor = FLinearColor::Black;
	Atlas.bSupportsUAV = true;
	Atlas.bAutoGenerateMips = true;
	Atlas.MipsSamplerFilter = TF_Trilinear;
	Atlas.Filter = TF_Trilinear;
	Atlas.AddressX = TA_Clamp;
	Atlas.AddressY = TA_Clamp;
	Atlas.InitAutoFormat(ScreenAtlas::Size.X, ScreenAtlas::Size.Y);
	Atlas.UpdateResourceImmediate(true);

	return MakeValue();
}
