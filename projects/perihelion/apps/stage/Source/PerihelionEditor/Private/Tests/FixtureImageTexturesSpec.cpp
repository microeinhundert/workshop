#include "Misc/AutomationTest.h"

#include "Engine/Texture2D.h"
#include "Materials/MaterialInterface.h"

#include "FixtureOptics.h"
#include "StageAssets.h"

#if WITH_DEV_AUTOMATION_TESTS

/**
 * The textures a head's image is drawn from, read back from what `npm run unreal:generate` saved. The rig draws an
 * image once, through a canvas, in the frame it changes, and the engine's texture streamer knows only of what the
 * scene's meshes show: a streamed gobo stands there at the coarse mips it loaded with, and the image keeps their blur
 * for as long as the head holds its gobo.
 */
BEGIN_DEFINE_SPEC(FFixtureImageTexturesSpec, "Perihelion.FixtureImageTextures", EAutomationTestFlags::ProductFilter | EAutomationTestFlags_ApplicationContextMask)
END_DEFINE_SPEC(FFixtureImageTexturesSpec)

void FFixtureImageTexturesSpec::Define()
{
	using namespace Perihelion;

	It(TEXT("keeps the gobos and the animation wheel whole in memory, so the one draw of a head's image finds their finest mips"), [this]() {
		const UMaterialInterface* const Image = LoadObject<UMaterialInterface>(nullptr, *StageAssets::ObjectPath(StageAssets::MaterialPath(FixtureOptics::ImageMaterial)), nullptr, LOAD_NoWarn | LOAD_Quiet);

		if (!TestNotNull(TEXT("The image material the Generator wrote"), Image))
		{
			return;
		}

		const TConstArrayView<TObjectPtr<UObject>> Drawn = Image->GetReferencedTextures();
		TestEqual(TEXT("The gobos' texture and the animation wheel's"), Drawn.Num(), 2);

		for (const UObject* const Referenced : Drawn)
		{
			const UTexture* const Texture = Cast<UTexture>(Referenced);
			TestTrue(FString::Printf(TEXT("%s never streams"), *GetNameSafe(Referenced)), Texture && Texture->NeverStream);
		}
	});
}

#endif
