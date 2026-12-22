#include "Materials/Material.h"
#include "Materials/MaterialInstanceConstant.h"

#include "Kernel/GeneratorContext.h"
#include "Kernel/MaterialAssetWriter.h"
#include "StageAssets.h"
#include "Surfaces/MaterialSets.h"
#include "Surfaces/SurfaceGraph.h"
#include "Surfaces/SurfaceTextures.h"

namespace Perihelion::SurfaceMaterials
{
	namespace
	{
		/**
		 * The master every surface is an instance of.
		 */
		constexpr const TCHAR* SurfaceMaster = TEXT("M_Surface");

		/**
		 * The textures of the surface master, in the order `BuildSurface` reads them; an instance swaps the pattern,
		 * relief and detail for its own.
		 */
		constexpr const TCHAR* SurfaceTextureNames[] = {SurfaceTextures::Grain, SurfaceTextures::Smudge, SurfaceTextures::DeckPanel, SurfaceTextures::DeckPanelRelief, SurfaceTextures::DeckWear, SurfaceTextures::WeaveRelief};

		/**
		 * A surface of the stage or the hall.
		 */
		struct FSurface
		{
			/**
			 * Its material instance's name, one of `StageAssets`.
			 */
			const TCHAR* Name;

			/**
			 * The values its instance sets on the surface master.
			 */
			FMaterialInstanceSpec Spec;
		};

		/**
		 * The surface master, on the mesh's first texture coordinate in metres: a colour, roughness and metal weathered
		 * (`SurfaceGraph::Weathered`), and where an instance turns them on, a pattern of seams (red) and inlays (green)
		 * with its relief, a fine detail relief (a weave, a coat's orange peel), and a deck's life: the coating worn
		 * through, soles' scuffs and tape. Cloth draws its fuzz from `FuzzColor` where an instance draws with the cloth
		 * model.
		 */
		TValueOrError<void, FString> BuildSurface(FGeneratorContext& Context, FMaterialGraph& Graph)
		{
			TValueOrError<TArray<UTexture*>, FString> Found = SurfaceGraph::FindTextures(Context, SurfaceTextureNames);

			if (Found.HasError())
			{
				return MakeError(Found.StealError());
			}

			const TArray<UTexture*>& Textures = Found.GetValue();
			const FGraphValue Metres = Graph.TextureCoordinate(SurfaceGraph::MetresChannel);
			const FGraphValue PatternCoordinates = Metres / Graph.Append(Graph.Scalar(TEXT("PatternWidth"), 1.0f), Graph.Scalar(TEXT("PatternHeight"), 1.0f));

			const FGraphValue Pattern = Graph.Texture(TEXT("Pattern"), *Textures[2], SAMPLERTYPE_LinearColor, PatternCoordinates);
			const FGraphValue Relief = Graph.Texture(TEXT("Relief"), *Textures[3], SAMPLERTYPE_Normal, PatternCoordinates);
			const FGraphValue Wear = Graph.Texture(TEXT("Wear"), *Textures[4], SAMPLERTYPE_LinearColor, Metres / SurfaceTextures::DeckWearMetres);
			const FGraphValue Detail = Graph.Texture(TEXT("Detail"), *Textures[5], SAMPLERTYPE_Normal, Metres / Graph.Scalar(TEXT("DetailMetres"), static_cast<float>(SurfaceTextures::WeaveMetres)));

			const FGraphValue None = Graph.Constant(0.0);
			const FGraphValue Seam = Graph.Switch(TEXT("UsesPattern"), false, Pattern.Channel(TextureChannel::Red), None);
			const FGraphValue Inlay = Graph.Switch(TEXT("UsesPattern"), false, Pattern.Channel(TextureChannel::Green), None);
			const FGraphValue Worn = Graph.Switch(TEXT("UsesWear"), false, Wear.Channel(TextureChannel::Red), None);
			const FGraphValue Scuff = Graph.Switch(TEXT("UsesWear"), false, Wear.Channel(TextureChannel::Green), None) * 0.7;
			const FGraphValue Tape = Graph.Switch(TEXT("UsesWear"), false, Wear.Channel(TextureChannel::Blue), None);

			const SurfaceGraph::FSurfaceLook Weathered = SurfaceGraph::Weathered(Graph, *Textures[0], *Textures[1], Metres,
				{
					.BaseColor = Graph.Colour(TEXT("BaseColor"), FLinearColor(0.035f, 0.035f, 0.035f)),
					.Roughness = Graph.Scalar(TEXT("Roughness"), 0.5f),
					.Metallic = Graph.Scalar(TEXT("Metallic"), 0.0f),
				});

			const FGraphValue Lived = Graph.Lerp(Graph.Lerp(Graph.Lerp(Weathered.BaseColor, Graph.Colour(TEXT("WornColor"), FLinearColor(0.2f, 0.15f, 0.1f)), Worn), Graph.Constant(FLinearColor(0.02f, 0.02f, 0.02f)), Scuff),
				Graph.Colour(TEXT("TapeColor"), FLinearColor(0.03f, 0.03f, 0.03f)), Tape);
			const FGraphValue Seamed = Lived * Graph.Lerp(Graph.Constant(1.0), Graph.Scalar(TEXT("SeamDarkness"), 0.4f), Seam);
			Graph.Connect(MP_BaseColor, Graph.Lerp(Seamed, Graph.Colour(TEXT("InlayColor"), FLinearColor(0.04f, 0.04f, 0.044f)), Inlay));

			// Rubber soles polish the coat where they scuff it; tape is matte cloth.
			const FGraphValue LivedRough = Graph.Lerp(Graph.Lerp(Graph.Lerp(Weathered.Roughness, Graph.Scalar(TEXT("WornRoughness"), 0.55f), Worn), Graph.Constant(0.3), Scuff), Graph.Scalar(TEXT("TapeRoughness"), 0.8f), Tape);
			const FGraphValue SeamRough = Graph.Lerp(LivedRough, Graph.Scalar(TEXT("SeamRoughness"), 0.7f), Seam);
			Graph.Connect(MP_Roughness, Graph.Saturate(Graph.Lerp(SeamRough, Graph.Scalar(TEXT("InlayRoughness"), 0.35f), Inlay)));

			Graph.Connect(MP_Metallic, Graph.Lerp(Weathered.Metallic * (1.0 - Tape), Graph.Scalar(TEXT("InlayMetallic"), 0.0f), Inlay));
			Graph.Connect(MP_Specular, Graph.Scalar(TEXT("Specular"), 0.5f));
			Graph.Connect(MP_Anisotropy, Graph.Scalar(TEXT("Anisotropy"), 0.0f));

			const FGraphValue Base = Graph.Switch(TEXT("UsesRelief"), false, Relief, Graph.Constant(FLinearColor(0.0f, 0.0f, 1.0f)));
			Graph.Connect(MP_Normal, SurfaceGraph::DetailedNormal(Graph, Base, Detail, Graph.Scalar(TEXT("DetailStrength"), 0.0f) * (1.0 - Tape)));

			Graph.Connect(MP_SubsurfaceColor, Graph.Colour(TEXT("FuzzColor"), FLinearColor(0.08f, 0.08f, 0.08f)));
			Graph.Connect(MP_CustomData0, Graph.Scalar(TEXT("Cloth"), 1.0f));

			return MakeValue();
		}

		/**
		 * The pattern, relief and switches of a surface built of tiles of the given metres.
		 */
		FMaterialInstanceSpec Patterned(FMaterialInstanceSpec Spec, const TCHAR* Pattern, const TCHAR* Relief, const FVector2D Metres)
		{
			Spec.Textures.Add(TEXT("Pattern"), Pattern);
			Spec.Textures.Add(TEXT("Relief"), Relief);
			Spec.Switches.Add(TEXT("UsesPattern"), true);
			Spec.Switches.Add(TEXT("UsesRelief"), true);
			Spec.Scalars.Add(TEXT("PatternWidth"), static_cast<float>(Metres.X));
			Spec.Scalars.Add(TEXT("PatternHeight"), static_cast<float>(Metres.Y));

			return Spec;
		}

		/**
		 * A surface with only a relief, tiles of the given metres.
		 */
		FMaterialInstanceSpec Relieved(FMaterialInstanceSpec Spec, const TCHAR* Relief, const double Metres)
		{
			Spec.Textures.Add(TEXT("Relief"), Relief);
			Spec.Switches.Add(TEXT("UsesRelief"), true);
			Spec.Scalars.Add(TEXT("PatternWidth"), static_cast<float>(Metres));
			Spec.Scalars.Add(TEXT("PatternHeight"), static_cast<float>(Metres));

			return Spec;
		}

		/**
		 * Cloth drawn with the cloth model: a dark pile whose fuzz lights at a grazing angle, over its weave.
		 */
		FMaterialInstanceSpec Cloth(const FLinearColor& BaseColor, const FLinearColor& Fuzz, const float WeaveStrength)
		{
			return {
				.Scalars = {{TEXT("Roughness"), 0.85f}, {TEXT("Specular"), 0.35f}, {TEXT("DetailStrength"), WeaveStrength}, {TEXT("DustAmount"), 0.35f}, {TEXT("AlbedoVariation"), 0.1f}},
				.Vectors = {{TEXT("BaseColor"), BaseColor}, {TEXT("FuzzColor"), Fuzz}},
				.ShadingModel = MSM_Cloth,
			};
		}

		/**
		 * Every surface: the real material each is, and its values.
		 */
		TArray<FSurface> Surfaces()
		{
			using namespace SurfaceTextures;

			// The stage deck: birch-ply platforms of 2 by 1 m under a black textured non-slip coating, the coat worn
			// grey-brown along the walking lines, scuffed by soles, taped by the crew. The platforms' joints and bolts
			// are modelled in the platform's mesh, so the surface draws no pattern of its own: only the coating's grit,
			// a panel's tile at a time.
			FMaterialInstanceSpec Deck = {
				.Scalars = {{TEXT("Roughness"), 0.62f}, {TEXT("WornRoughness"), 0.5f}, {TEXT("DustAmount"), 0.25f}, {TEXT("ScratchAmount"), 0.3f}, {TEXT("AlbedoVariation"), 0.12f}, {TEXT("PatternWidth"), static_cast<float>(DeckPanelMetres.X)},
					{TEXT("PatternHeight"), static_cast<float>(DeckPanelMetres.Y)}},
				.Vectors = {{TEXT("BaseColor"), FLinearColor(0.035f, 0.035f, 0.036f)}, {TEXT("WornColor"), FLinearColor(0.16f, 0.12f, 0.085f)}, {TEXT("ScratchColor"), FLinearColor(0.09f, 0.085f, 0.08f)}},
			};
			Deck.Textures.Add(TEXT("Relief"), DeckPanelRelief);
			Deck.Switches.Add(TEXT("UsesRelief"), true);
			Deck.Switches.Add(TEXT("UsesWear"), true);

			// The hall's walls: black acoustic fabric over ribs, in 2.35 m panels framed in black anodised aluminium.
			FMaterialInstanceSpec Wall = Patterned(Cloth(FLinearColor(0.04f, 0.04f, 0.042f), FLinearColor(0.07f, 0.07f, 0.07f), 0.8f), WallPanel, WallPanelRelief, FVector2D(WallPanelMetres));
			Wall.Scalars.Add(TEXT("SeamDarkness"), 0.1f);
			Wall.Scalars.Add(TEXT("SeamRoughness"), 0.9f);

			return {
				{StageAssets::DeckMaterial, Deck},
				// The hall's floor: dark grey sealed concrete, saw-cut in 2 m bays.
				{StageAssets::FloorMaterial, Patterned({.Scalars = {{TEXT("Roughness"), 0.42f}, {TEXT("SeamDarkness"), 0.5f}, {TEXT("SeamRoughness"), 0.75f}, {TEXT("DustAmount"), 0.2f}, {TEXT("ScratchAmount"), 0.2f}, {TEXT("AlbedoVariation"), 0.18f}},
														   .Vectors = {{TEXT("BaseColor"), FLinearColor(0.08f, 0.078f, 0.075f)}, {TEXT("ScratchColor"), FLinearColor(0.14f, 0.14f, 0.135f)}}},
												 FloorTile, FloorTileRelief, FVector2D(FloorTileMetres))},
				{StageAssets::WallMaterial, Wall},
				// Rubber: cable jackets and the deck's edge trim, pebbled neoprene, dusty.
				{StageAssets::RubberMaterial,
					Relieved({.Scalars = {{TEXT("Roughness"), 0.7f}, {TEXT("Specular"), 0.4f}, {TEXT("DustAmount"), 0.4f}, {TEXT("ScratchAmount"), 0.1f}, {TEXT("SmudgeAmount"), 0.2f}}, .Vectors = {{TEXT("BaseColor"), FLinearColor(0.035f, 0.035f, 0.036f)}}},
						RubberRelief, RubberMetres)},
				// The rig: black powder-coated aluminium truss, its coat scratched to the metal's grey where clamps
				// bite, dusty on top.
				{StageAssets::RigMaterial, {.Scalars = {{TEXT("Roughness"), 0.45f}, {TEXT("DetailStrength"), 0.35f}, {TEXT("DetailMetres"), static_cast<float>(RubberMetres)}, {TEXT("DustAmount"), 0.6f}, {TEXT("ScratchAmount"), 0.45f}},
											   .Vectors = {{TEXT("BaseColor"), FLinearColor(0.035f, 0.035f, 0.036f)}, {TEXT("ScratchColor"), FLinearColor(0.25f, 0.25f, 0.26f)}},
											   .Textures = {{TEXT("Detail"), RubberRelief}}}},
				// Bare steel: brushed stainless (F0 0.56), its streaks running along the part.
				{StageAssets::MetalMaterial, Relieved({.Scalars = {{TEXT("Roughness"), 0.3f}, {TEXT("Metallic"), 1.0f}, {TEXT("Anisotropy"), 0.6f}, {TEXT("DustAmount"), 0.3f}, {TEXT("SmudgeAmount"), 0.3f}, {TEXT("ScratchAmount"), 0.2f}},
														  .Vectors = {{TEXT("BaseColor"), FLinearColor(0.56f, 0.57f, 0.58f)}, {TEXT("ScratchColor"), FLinearColor(0.5f, 0.5f, 0.5f)}}},
												 BrushedRelief, BrushedMetres)},
				// Black: matte black paint on the dressing.
				{StageAssets::BlackMaterial, {.Scalars = {{TEXT("Roughness"), 0.75f}, {TEXT("DustAmount"), 0.4f}, {TEXT("ScratchAmount"), 0.1f}}, .Vectors = {{TEXT("BaseColor"), FLinearColor(0.03f, 0.03f, 0.03f)}}}},
				// Dark: satin dark grey paint, a step above black.
				{StageAssets::DarkMaterial, {.Scalars = {{TEXT("Roughness"), 0.5f}, {TEXT("DustAmount"), 0.3f}, {TEXT("ScratchAmount"), 0.15f}}, .Vectors = {{TEXT("BaseColor"), FLinearColor(0.06f, 0.06f, 0.062f)}}}},
				// The ceiling: the roof's steel in matte black paint, thick with the dust of every show.
				{StageAssets::CeilingMaterial, {.Scalars = {{TEXT("Roughness"), 0.8f}, {TEXT("DustAmount"), 0.7f}}, .Vectors = {{TEXT("BaseColor"), FLinearColor(0.035f, 0.035f, 0.036f)}}}},
				// The baffles: black wool serge.
				{StageAssets::BaffleMaterial, Cloth(FLinearColor(0.03f, 0.03f, 0.031f), FLinearColor(0.06f, 0.06f, 0.06f), 0.8f)},
				// The booth's skirt: black cotton molton, its brushed pile catching the light only at a grazing angle.
				{StageAssets::FabricMaterial, Cloth(FLinearColor(0.02f, 0.02f, 0.021f), FLinearColor(0.09f, 0.09f, 0.09f), 0.5f)},
				// The worktop: black high-pressure laminate, fingerprinted and scratched.
				{StageAssets::WorktopMaterial, {.Scalars = {{TEXT("Roughness"), 0.3f}, {TEXT("SmudgeAmount"), 0.6f}, {TEXT("ScratchAmount"), 0.3f}, {TEXT("DustAmount"), 0.2f}}, .Vectors = {{TEXT("BaseColor"), FLinearColor(0.03f, 0.03f, 0.031f)}}}},
			};
		}
	}

	TValueOrError<void, FString> Write(FGeneratorContext& Context, FWrittenMaterials& Written)
	{
		const FMaterialSettings Settings = {.Usages = {MATUSAGE_Nanite, MATUSAGE_InstancedStaticMeshes}};
		TValueOrError<UMaterial*, FString> Master = MaterialAssetWriter::WriteGraphMaterial(Context, SurfaceMaster, Settings, [&Context](FMaterialGraph& Graph) {
			return BuildSurface(Context, Graph);
		});

		if (Master.HasError())
		{
			return MakeError(Master.StealError());
		}

		Written.Add(Master.GetValue());

		for (const FSurface& Surface : Surfaces())
		{
			TValueOrError<UMaterialInstanceConstant*, FString> Instance = MaterialAssetWriter::WriteMaterialInstance(Context, Surface.Name, SurfaceMaster, Surface.Spec);

			if (Instance.HasError())
			{
				return MakeError(Instance.StealError());
			}

			Written.Add(Instance.GetValue());
		}

		return MakeValue();
	}
}
