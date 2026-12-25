#include "Misc/AutomationTest.h"

#include "AssetCompilingManager.h"
#include "Engine/Texture2D.h"
#include "IAssetCompilingManager.h"
#include "Materials/Material.h"
#include "Materials/MaterialExpressionTextureSample.h"
#include "UObject/Package.h"

#include "CanvasMips.h"

#if WITH_DEV_AUTOMATION_TESTS

namespace
{
	/**
	 * A compiler of assets that never comes to an end by itself: what is given to it stays in the works until the
	 * engine is asked to finish it. It stands in for the engine's compiler of textures, which compiles none where
	 * nothing can render, as in a test run (`UTexture::CachePlatformData`).
	 */
	class FEndlessCompiler final : public IAssetCompilingManager
	{
	public:
		/**
		 * Joins the engine's compilers, with nothing in the works.
		 */
		FEndlessCompiler()
		{
			FAssetCompilingManager::Get().RegisterManager(this);
		}

		/**
		 * The engine keeps a pointer to it: a copy would not be known to it.
		 */
		FEndlessCompiler(const FEndlessCompiler&) = delete;

		/**
		 * Not assigned, for the same reason.
		 */
		FEndlessCompiler& operator=(const FEndlessCompiler&) = delete;

		/**
		 * Leaves the engine's compilers.
		 */
		~FEndlessCompiler() override
		{
			FAssetCompilingManager::Get().UnregisterManager(this);
		}

		/**
		 * The assets still in the works.
		 */
		TSet<const UObject*> InTheWorks;

		/**
		 * The kind of asset it compiles, which the engine tells its compilers apart by.
		 */
		FName GetAssetTypeName() const override
		{
			return TEXT("Perihelion-Endless");
		}

		/**
		 * What the engine's messages call such an asset.
		 */
		FTextFormat GetAssetNameFormat() const override
		{
			return FTextFormat::FromString(TEXT("endless asset"));
		}

		/**
		 * The kinds of asset to be compiled before these: none.
		 */
		TArrayView<FName> GetDependentTypeNames() const override
		{
			return {};
		}

		/**
		 * How many assets are still in the works.
		 */
		int32 GetNumRemainingAssets() const override
		{
			return InTheWorks.Num();
		}

		/**
		 * Finishes the assets the engine asks for.
		 */
		void FinishCompilationForObjects(const TArrayView<UObject* const> InObjects) override
		{
			for (const UObject* const Object : InObjects)
			{
				InTheWorks.Remove(Object);
			}
		}

		/**
		 * Finishes every asset.
		 */
		void FinishAllCompilation() override
		{
			InTheWorks.Reset();
		}

		/**
		 * Lets go of every asset.
		 */
		void Shutdown() override
		{
			InTheWorks.Reset();
		}

	protected:
		/**
		 * Finishes nothing by itself, however many frames pass.
		 */
		void ProcessAsyncTasks(bool /*bLimitExecutionTime*/) override
		{
		}
	};
}

/**
 * Which textures still in the works a canvas draw with a material has to wait for.
 */
BEGIN_DEFINE_SPEC(FCanvasReadySpec, "Perihelion.CanvasReady", EAutomationTestFlags::ProductFilter | EAutomationTestFlags_ApplicationContextMask)

/**
 * A texture outside any package.
 */
static UTexture2D* NewTexture()
{
	return NewObject<UTexture2D>(GetTransientPackage(), NAME_None, RF_Transient);
}

/**
 * A material outside any package whose emission is a texture's.
 */
static UMaterial* MaterialOf(UTexture2D& Texture)
{
	UMaterial* const Material = NewObject<UMaterial>(GetTransientPackage(), NAME_None, RF_Transient);
	UMaterialExpressionTextureSample* const Sample = NewObject<UMaterialExpressionTextureSample>(Material);
	Sample->Texture = &Texture;
	Material->GetExpressionCollection().AddExpression(Sample);
	Material->GetEditorOnlyData()->EmissiveColor.Connect(0, Sample);
	Material->UpdateCachedExpressionData();

	return Material;
}

END_DEFINE_SPEC(FCanvasReadySpec)

void FCanvasReadySpec::Define()
{
	It(TEXT("waits for the textures a material reads, which the engine would draw black while they compile, and for no other"), [this]() {
		UTexture2D* const Read = NewTexture();
		const UTexture2D* const Other = NewTexture();
		UMaterial* const Material = MaterialOf(*Read);
		FEndlessCompiler Compiler;
		Compiler.InTheWorks = {Read, Other};

		TestFalse(TEXT("The material is refused"), Perihelion::CanvasMips::MakeReady(*Material).HasError());
		TestFalse(TEXT("The texture it reads still compiles"), Compiler.InTheWorks.Contains(Read));
		TestTrue(TEXT("Another texture still compiles"), Compiler.InTheWorks.Contains(Other));
	});
}

#endif
