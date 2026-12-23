#include "MaterialEditingLibrary.h"
#include "Materials/Material.h"
#include "Materials/MaterialExpressionIf.h"
#include "Materials/MaterialExpressionShadingModel.h"

#include "Kernel/GeneratorContext.h"
#include "Kernel/GeneratorStep.h"
#include "Kernel/MaterialAssetWriter.h"
#include "StageAssets.h"

namespace Perihelion::ConfettiMaterial
{
	namespace
	{
		/**
		 * How much of a mirror the film is: a coat of metal on a film a little wavy.
		 */
		constexpr double FilmRoughness = 0.16;

		/**
		 * Tissue's roughness: matt.
		 */
		constexpr double TissueRoughness = 0.85;

		/**
		 * The colour a piece throws back.
		 */
		const TCHAR* const Back = TEXT(R"hlsl(
			return StageConfettiStockOf(Kind).Back;
		)hlsl");

		/**
		 * Whether it is film.
		 */
		const TCHAR* const IsFilm = TEXT(R"hlsl(
			return StageConfettiStockOf(Kind).Film;
		)hlsl");

		/**
		 * The soft wave of a piece, as its normal in its own space: tissue is creased across, film is curled along.
		 */
		const TCHAR* const Waved = TEXT(R"hlsl(
			const float Turn = 6.2831853 * Kind.y;
			const float Along = sin(9.0 * Coordinates.x + Turn) + 0.5 * sin(21.0 * Coordinates.x + 3.0 * Turn);
			const float Across = sin(4.0 * Coordinates.y + 2.0 * Turn);
			const float Depth = lerp(0.13, 0.06, StageConfettiStockOf(Kind).Film);
			return normalize(float3(Depth * Along, Depth* Across, 1.0));
		)hlsl");

		/**
		 * How the engine lights a piece: as any surface, or not at all where the pass has lit it whole. A thin sheet
		 * that light comes through is a surface of its own to the engine, for which Lumen gathers the light behind
		 * every pixel of the picture, a millisecond and more for a few pieces near the lens; the pass has that light at
		 * hand.
		 */
		FGraphValue WhichModel(FMaterialGraph& Graph, const FGraphValue& IsSpeck)
		{
			/**
			 * Names one of the engine's ways to light a surface.
			 */
			const auto Named = [&Graph](const EMaterialShadingModel Model) {
				UMaterialExpressionShadingModel* const Name = CastChecked<UMaterialExpressionShadingModel>(UMaterialEditingLibrary::CreateMaterialExpression(&Graph.GetMaterial(), UMaterialExpressionShadingModel::StaticClass()));
				Name->ShadingModel = Model;
				return Name;
			};
			UMaterialExpressionIf& Which = *CastChecked<UMaterialExpressionIf>(UMaterialEditingLibrary::CreateMaterialExpression(&Graph.GetMaterial(), UMaterialExpressionIf::StaticClass()));
			UMaterialExpressionShadingModel* const Surface = Named(MSM_DefaultLit);
			Which.A.Connect(IsSpeck.Output, IsSpeck.Expression);
			Which.ConstB = 0.5f;
			Which.AGreaterThanB.Connect(0, Named(MSM_Unlit));
			Which.AEqualsB.Connect(0, Surface);
			Which.ALessThanB.Connect(0, Surface);

			return {.Graph = &Graph, .Expression = &Which};
		}

		/**
		 * The material: tissue or film that mirrors, each piece one or the other by the numbers the vertex factory
		 * hands on in the second coordinates. What the pass that picked a piece has it shine with comes in the third
		 * and fourth: the heads' beams' light and what comes through from behind, to which the engine adds what falls
		 * on it in front, or all of it where the last number says so.
		 */
		TValueOrError<void, FString> Build(FMaterialGraph& Graph)
		{
			const TPair<FName, FGraphValue> Inputs[] = {{TEXT("Coordinates"), Graph.TextureCoordinate(0)}, {TEXT("Kind"), Graph.TextureCoordinate(1)}};
			const FString Include[] = {TEXT("StageConfettiStock.ush")};
			const FGraphValue Film = Graph.Custom(TEXT("Film"), CMOT_Float1, IsFilm, Inputs, Include);
			Graph.Connect(MP_BaseColor, Graph.Custom(TEXT("Back"), CMOT_Float3, Back, Inputs, Include));
			Graph.Connect(MP_Metallic, Film);
			Graph.Connect(MP_Roughness, Graph.Lerp(Graph.Constant(TissueRoughness), Graph.Constant(FilmRoughness), Film));
			Graph.Connect(MP_Specular, Graph.Constant(0.35));
			Graph.Connect(MP_Normal, Graph.Custom(TEXT("Waved"), CMOT_Float3, Waved, Inputs, Include));
			Graph.Connect(MP_EmissiveColor, Graph.Append(Graph.TextureCoordinate(2), Graph.TextureCoordinate(3).X()));
			Graph.Connect(MP_ShadingModel, WhichModel(Graph, Graph.TextureCoordinate(3).Y()));

			return MakeValue();
		}
	}
}

/**
 * The confetti's material. Its usage with point clouds is what has it compiled for the confetti's own vertex factory
 * (`FPerihelionConfettiVertexFactory`).
 */
PERIHELION_GENERATOR_STEP(Confetti, Perihelion::StepOrder::Materials, ShowCollection)
{
	using namespace Perihelion;

	const FMaterialSettings Settings = {.ShadingModel = MSM_FromMaterialExpression, .bIsTwoSided = true, .Usages = {MATUSAGE_LidarPointCloud}};
	const TValueOrError<UMaterial*, FString> Material = MaterialAssetWriter::WriteGraphMaterial(Context, StageAssets::ConfettiMaterial, Settings, &ConfettiMaterial::Build);

	if (Material.HasError())
	{
		return MakeError(Material.GetError());
	}

	return MaterialAssetWriter::Compile(TArray<UMaterialInterface*>{Material.GetValue()});
}
