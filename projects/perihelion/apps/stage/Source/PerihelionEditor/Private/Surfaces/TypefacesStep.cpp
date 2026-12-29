#include "Engine/FontFace.h"
#include "Misc/FileHelper.h"
#include "Misc/Paths.h"

#include "Kernel/GeneratorContext.h"
#include "Kernel/GeneratorStep.h"
#include "StageAssets.h"
#include "Typefaces.h"

/**
 * The typefaces of the name on the LED wall, each with its whole
 * file inside, so the stage reads none from the engine's folder.
 */
PERIHELION_GENERATOR_STEP(Typefaces, Perihelion::StepOrder::Textures)
{
	using namespace Perihelion;

	for (const Typefaces::FTypeface& Typeface : Typefaces::All)
	{
		const FString File = FPaths::Combine(Typeface.bIsEngines ? FPaths::EngineContentDir() : FPaths::ProjectDir(), Typeface.File);
		TArray<uint8> Bytes;

		if (!FFileHelper::LoadFileToArray(Bytes, *File))
		{
			return MakeError(FString::Printf(TEXT("The typeface %s cannot be read."), *File));
		}

		UFontFace& Face = Context.NewAsset<UFontFace>(StageAssets::TypefacePath(Typeface.Name));
		// The asset names its file as the list does, so it is the same on every machine.
		Face.InitializeFromBulkData(Typeface.File, EFontHinting::Default, Bytes.GetData(), Bytes.Num());
		Face.LoadingPolicy = EFontLoadingPolicy::Inline;
	}

	return MakeValue();
}
