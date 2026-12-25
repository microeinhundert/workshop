#include "Materials/Material.h"

#include "Kernel/GeneratorContext.h"
#include "Kernel/GeneratorStep.h"
#include "Kernel/MaterialAssetWriter.h"
#include "StageAssets.h"

namespace Perihelion::ConfettiMaterial
{
	namespace
	{
		/**
		 * How much of a mirror the film is: a coat of metal on a film a little wavy, which spreads a light as far as
		 * `StageConfettiShine` has a piece seen as a speck spread it.
		 */
		constexpr double FilmRoughness = 0.3;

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
			const float Depth = lerp(0.13, 0.09, StageConfettiStockOf(Kind).Film);
			return normalize(float3(Depth * Along, Depth* Across, 1.0));
		)hlsl");

		/**
		 * What the pass has it shine with, as the wave turns its face here toward the light and there off it. The pass
		 * knows the light round about as it is on the mean, and a mirror shows a screen or the dark beside it: so one
		 * slip of film is bright but for a streak, another dark but for one, and all of them as bright as the mean. A
		 * wave narrower than two pixels is left out.
		 */
		const TCHAR* const Creased = TEXT(R"hlsl(
			const float Turn = 6.2831853 * Kind.y;
			const float2 Pixel = fwidth(Coordinates);
			const float Close = 0.6 + 0.8 * frac(7.0 * Kind.y);
			const float Soft = sin(6.0 * Close * Coordinates.x + 2.0 * Coordinates.y + Turn) * saturate(1.5 - 4.0 * Pixel.x);
			const float Fine = sin(17.0 * Close * Coordinates.x - 3.0 * Coordinates.y + 3.0 * Turn) * saturate(1.5 - 10.0 * Pixel.x);
			const float Tissue = 1.0 + 0.16 * Soft + 0.07 * Fine;
			const float Lean = 1.6 * frac(13.0 * Kind.y) - 0.8;
			const float Film = lerp(0.15, 1.85, smoothstep(-0.9, 0.9, Lean + 0.6 * Soft + 0.1 * Fine));
			return Shining * lerp(Tissue, Film, StageConfettiStockOf(Kind).Film);
		)hlsl");

		/**
		 * The material: tissue or film that mirrors, each piece one or the other by the numbers the vertex factory
		 * hands on in the second coordinates. What the pass that picked a piece has it shine with comes in the third
		 * and fourth: the heads' beams' light and what comes through from behind, to which the engine adds what falls
		 * on it in front, or all of it where the last number says so. Such a speck is black to the engine rather than
		 * unlit, since a material that left that choice to the pixel took none of the heads' light on any piece. Nor is
		 * a piece a thin sheet that light comes through, a surface of its own to the engine, for which Lumen gathers
		 * the light behind every pixel of the picture, a millisecond and more for a few pieces near the lens; the pass
		 * has that light at hand.
		 */
		TValueOrError<void, FString> Build(FMaterialGraph& Graph)
		{
			const TPair<FName, FGraphValue> Inputs[] = {{TEXT("Coordinates"), Graph.TextureCoordinate(0)}, {TEXT("Kind"), Graph.TextureCoordinate(1)}};
			const FString Include[] = {TEXT("StageConfettiStock.ush")};
			const FGraphValue Black = Graph.Constant(0.0);
			const FGraphValue IsSpeck = Graph.TextureCoordinate(3).Y();
			const FGraphValue Film = Graph.Custom(TEXT("Film"), CMOT_Float1, IsFilm, Inputs, Include);
			Graph.Connect(MP_BaseColor, Graph.Lerp(Graph.Custom(TEXT("Back"), CMOT_Float3, Back, Inputs, Include), Black, IsSpeck));
			Graph.Connect(MP_Metallic, Film);
			Graph.Connect(MP_Roughness, Graph.Lerp(Graph.Constant(TissueRoughness), Graph.Constant(FilmRoughness), Film));
			Graph.Connect(MP_Specular, Graph.Lerp(Graph.Constant(0.35), Black, IsSpeck));
			Graph.Connect(MP_Normal, Graph.Custom(TEXT("Waved"), CMOT_Float3, Waved, Inputs, Include));
			const TPair<FName, FGraphValue> Lit[] = {Inputs[0], Inputs[1], {TEXT("Shining"), Graph.Append(Graph.TextureCoordinate(2), Graph.TextureCoordinate(3).X())}};
			Graph.Connect(MP_EmissiveColor, Graph.Custom(TEXT("Creased"), CMOT_Float3, Creased, Lit, Include));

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

	const FMaterialSettings Settings = {.bIsTwoSided = true, .Usages = {MATUSAGE_LidarPointCloud}};
	const TValueOrError<UMaterial*, FString> Material = MaterialAssetWriter::WriteGraphMaterial(Context, StageAssets::ConfettiMaterial, Settings, &ConfettiMaterial::Build);

	if (Material.HasError())
	{
		return MakeError(Material.GetError());
	}

	return MaterialAssetWriter::Compile(TArray<UMaterialInterface*>{Material.GetValue()});
}
