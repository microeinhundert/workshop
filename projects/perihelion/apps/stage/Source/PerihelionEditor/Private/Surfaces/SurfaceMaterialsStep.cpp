#include "Materials/Material.h"

#include "Kernel/GeneratorContext.h"
#include "Kernel/GeneratorStep.h"
#include "Kernel/MaterialAssetWriter.h"
#include "StageAssets.h"
#include "Surfaces/SurfaceGraph.h"
#include "Surfaces/SurfaceTextures.h"

namespace Perihelion::SurfaceMaterials
{
	namespace
	{
		/** The master every surface is an instance of. */
		constexpr const TCHAR* SurfaceMaster = TEXT("M_Surface");

		/** A surface of the stage and the hall: its instance's name and values. */
		struct FSurface
		{
			const TCHAR* Name;
			FMaterialInstanceSpec Spec;
		};

		/** The coordinates a surface's textures are laid out by, in metres: the plan's across and toward on a floor, else the mesh's first texture coordinate. */
		FMaterialValue SurfaceCoordinates(FMaterialGraph& Graph)
		{
			const FMaterialValue Floor = Graph.Mask(SurfaceGraph::PlanPoint(Graph), true, false, true);

			return Graph.Switch(TEXT("ProjectsOnFloor"), false, Floor, Graph.TextureCoordinate(0));
		}

		/** A relief's normal laid on the floor: the texture's across is the world's y, its down (toward the audience) the world's -x, its normal the world's z. */
		FMaterialValue FloorNormal(FMaterialGraph& Graph, const FMaterialValue Relief)
		{
			const FMaterialValue WorldX = Graph.Multiply(Graph.Mask(Relief, false, true), Graph.Constant(-1.0f));
			const FMaterialValue WorldY = Graph.Mask(Relief, true, false);
			const FMaterialValue WorldZ = Graph.Mask(Relief, false, false, true);

			return Graph.WorldToTangent(Graph.Append(Graph.Append(WorldX, WorldY), WorldZ));
		}

		/** `1 + Amount * (2 * Value - 1)`: a factor around 1 that a grain channel varies by `Amount` either way. */
		FMaterialValue Varied(FMaterialGraph& Graph, const FMaterialValue Value, const FMaterialValue Amount)
		{
			const FMaterialValue Centred = Graph.Subtract(Graph.Multiply(Value, Graph.Constant(2.0f)), Graph.Constant(1.0f));

			return Graph.Add(Graph.Constant(1.0f), Graph.Multiply(Amount, Centred));
		}

		/**
		 * The surface master: a colour, roughness and metal varied by a grain, and where an instance turns them on, a pattern of seams (red), metal inlays (green) and wear (blue) and a relief,
		 * laid out in metres on the mesh's coordinates or the floor's.
		 */
		TValueOrError<void, FString> BuildSurface(FGeneratorContext& Context, FMaterialGraph& Graph)
		{
			const TValueOrError<UTexture*, FString> Grain = SurfaceGraph::FindTexture(Context, SurfaceTextures::Grain);
			const TValueOrError<UTexture*, FString> Pattern = SurfaceGraph::FindTexture(Context, SurfaceTextures::DeckPanel);
			const TValueOrError<UTexture*, FString> Relief = SurfaceGraph::FindTexture(Context, SurfaceTextures::DeckPanelRelief);

			for (const TValueOrError<UTexture*, FString>* const Found : {&Grain, &Pattern, &Relief})
			{
				if (Found->HasError())
				{
					return MakeError(Found->GetError());
				}
			}

			const FMaterialValue Coordinates = SurfaceCoordinates(Graph);
			const FMaterialValue PatternSize = Graph.Append(Graph.Scalar(TEXT("PatternWidth"), 1.0f), Graph.Scalar(TEXT("PatternHeight"), 1.0f));
			const FMaterialValue PatternCoordinates = Graph.Divide(Coordinates, PatternSize);
			const FMaterialValue GrainCoordinates = Graph.Divide(Coordinates, Graph.Scalar(TEXT("GrainSize"), static_cast<float>(SurfaceTextures::GrainMetres)));

			const FMaterialValue GrainSample = Graph.Texture(TEXT("Grain"), *Grain.GetValue(), SAMPLERTYPE_Masks, GrainCoordinates);
			const FMaterialValue PatternSample = Graph.Texture(TEXT("Pattern"), *Pattern.GetValue(), SAMPLERTYPE_Masks, PatternCoordinates);
			const FMaterialValue ReliefSample = Graph.Texture(TEXT("Relief"), *Relief.GetValue(), SAMPLERTYPE_Normal, PatternCoordinates);

			// Each tile reads its wear from its own place in the pattern, which a hash of the tile picks, so no two tiles side by side wear alike.
			const FMaterialValue TileShift =
				Graph.Custom(TEXT("TileShift"), CMOT_Float2, TEXT("const float2 Tile = floor(Coordinates); return float2(StageCellHash(Tile), StageCellHash(Tile + 17.0));"), {{TEXT("Coordinates"), PatternCoordinates}}, {TEXT("StageLed.ush")});
			const FMaterialValue WearSample = Graph.Texture(TEXT("WearPattern"), *Pattern.GetValue(), SAMPLERTYPE_Masks, Graph.Add(PatternCoordinates, TileShift));

			const FMaterialValue None = Graph.Constant(0.0f);
			const FMaterialValue Seam = Graph.Switch(TEXT("UsesPattern"), false, FMaterialGraph::Channel(PatternSample, TextureChannel::Red), None);
			const FMaterialValue Inlay = Graph.Switch(TEXT("UsesPattern"), false, FMaterialGraph::Channel(PatternSample, TextureChannel::Green), None);
			const FMaterialValue Wear = Graph.Switch(TEXT("UsesPattern"), false, FMaterialGraph::Channel(WearSample, TextureChannel::Blue), None);

			const FMaterialValue Grained = Graph.Multiply(Graph.Colour(TEXT("BaseColor"), FLinearColor(0.02f, 0.02f, 0.02f)), Varied(Graph, FMaterialGraph::Channel(GrainSample, TextureChannel::Red), Graph.Scalar(TEXT("GrainAlbedo"), 0.15f)));
			const FMaterialValue Seamed = Graph.Multiply(Grained, Graph.Lerp(Graph.Constant(1.0f), Graph.Scalar(TEXT("SeamDarkness"), 0.4f), Seam));
			Graph.Connect(MP_BaseColor, Graph.Lerp(Seamed, Graph.Colour(TEXT("InlayColor"), FLinearColor(0.56f, 0.56f, 0.58f)), Inlay));

			const FMaterialValue GrainRoughness = Graph.Multiply(Graph.Scalar(TEXT("GrainRoughness"), 0.05f), Graph.Subtract(Graph.Multiply(FMaterialGraph::Channel(GrainSample, TextureChannel::Green), Graph.Constant(2.0f)), Graph.Constant(1.0f)));
			const FMaterialValue Grainy = Graph.Add(Graph.Scalar(TEXT("Roughness"), 0.5f), GrainRoughness);
			const FMaterialValue Worn = Graph.Lerp(Grainy, Graph.Scalar(TEXT("WearRoughness"), 0.35f), Graph.Multiply(Wear, Graph.Scalar(TEXT("WearAmount"), 0.0f)));
			const FMaterialValue SeamRough = Graph.Lerp(Worn, Graph.Scalar(TEXT("SeamRoughness"), 0.7f), Seam);
			Graph.Connect(MP_Roughness, Graph.Saturate(Graph.Lerp(SeamRough, Graph.Scalar(TEXT("InlayRoughness"), 0.32f), Inlay)));

			Graph.Connect(MP_Metallic, Graph.Lerp(Graph.Scalar(TEXT("Metallic"), 0.0f), Graph.Scalar(TEXT("InlayMetallic"), 1.0f), Inlay));
			Graph.Connect(MP_Specular, Graph.Scalar(TEXT("Specular"), 0.5f));

			const FMaterialValue LaidNormal = Graph.Switch(TEXT("ProjectsOnFloor"), false, FloorNormal(Graph, ReliefSample), ReliefSample);
			Graph.Connect(MP_Normal, Graph.Switch(TEXT("UsesRelief"), false, LaidNormal, Graph.Constant(FLinearColor(0.0f, 0.0f, 1.0f))));

			return MakeValue();
		}

		/** The textures and switches of a surface with a pattern and its relief, tiles of the given metres. */
		FMaterialInstanceSpec Patterned(FMaterialInstanceSpec Spec, const TCHAR* Pattern, const TCHAR* Relief, const FVector2D Metres)
		{
			Spec.Textures.Add(TEXT("Pattern"), Pattern);
			Spec.Textures.Add(TEXT("WearPattern"), Pattern);
			Spec.Textures.Add(TEXT("Relief"), Relief);
			Spec.Switches.Add(TEXT("UsesPattern"), true);
			Spec.Switches.Add(TEXT("UsesRelief"), true);
			Spec.Scalars.Add(TEXT("PatternWidth"), static_cast<float>(Metres.X));
			Spec.Scalars.Add(TEXT("PatternHeight"), static_cast<float>(Metres.Y));

			return Spec;
		}

		/** Every surface: what each is, and its values. */
		TArray<FSurface> Surfaces()
		{
			using namespace SurfaceTextures;

			return {
				// Black stage deck: a glossy, carbon-black floor of 2 by 1 m panels with dark joints, bolt heads and patches worn matte.
				{StageAssets::DeckMaterial, Patterned({.Scalars = {{TEXT("Roughness"), 0.14f}, {TEXT("GrainAlbedo"), 0.2f}, {TEXT("SeamDarkness"), 0.35f}, {TEXT("SeamRoughness"), 0.62f}, {TEXT("WearRoughness"), 0.35f}, {TEXT("WearAmount"), 1.0f}},
														  .Vectors = {{TEXT("BaseColor"), FLinearColor(0.022f, 0.022f, 0.024f)}},
														  .Switches = {{TEXT("ProjectsOnFloor"), true}}},
												DeckPanel, DeckPanelRelief, DeckPanelMetres)},
				// The hall's floor: dark polished concrete in 2 m tiles.
				{StageAssets::FloorMaterial, Patterned({.Scalars = {{TEXT("Roughness"), 0.36f}, {TEXT("GrainAlbedo"), 0.25f}, {TEXT("SeamDarkness"), 0.45f}, {TEXT("SeamRoughness"), 0.7f}, {TEXT("WearRoughness"), 0.5f}, {TEXT("WearAmount"), 1.0f}},
														   .Vectors = {{TEXT("BaseColor"), FLinearColor(0.03f, 0.03f, 0.031f)}},
														   .Switches = {{TEXT("ProjectsOnFloor"), true}}},
												 FloorTile, FloorTileRelief, FVector2D(FloorTileMetres))},
				// The hall's walls: dark acoustic fabric over ribs, in aluminium-framed panels of 2.35 m.
				{StageAssets::WallMaterial, Patterned({.Scalars = {{TEXT("Roughness"), 0.82f}, {TEXT("GrainAlbedo"), 0.3f}, {TEXT("SeamDarkness"), 0.1f}, {TEXT("SeamRoughness"), 0.9f}, {TEXT("InlayRoughness"), 0.4f}},
														  .Vectors = {{TEXT("BaseColor"), FLinearColor(0.045f, 0.045f, 0.048f)}, {TEXT("InlayColor"), FLinearColor(0.34f, 0.34f, 0.36f)}}},
												WallPanel, WallPanelRelief, FVector2D(WallPanelMetres))},
				// Rubber matting and cable jackets: pebbled, matte, with a mottled grain.
				{StageAssets::RubberMaterial, {.Scalars = {{TEXT("Roughness"), 0.78f}, {TEXT("GrainAlbedo"), 0.3f}, {TEXT("GrainRoughness"), 0.1f}, {TEXT("GrainSize"), static_cast<float>(RubberMetres)}, {TEXT("PatternWidth"), static_cast<float>(RubberMetres)},
												   {TEXT("PatternHeight"), static_cast<float>(RubberMetres)}, {TEXT("Specular"), 0.4f}},
												  .Vectors = {{TEXT("BaseColor"), FLinearColor(0.028f, 0.028f, 0.03f)}},
												  .Textures = {{TEXT("Grain"), Rubber}, {TEXT("Relief"), RubberRelief}},
												  .Switches = {{TEXT("UsesRelief"), true}}}},
				// The rig: powder-coated black steel.
				{StageAssets::RigMaterial, {.Scalars = {{TEXT("Roughness"), 0.38f}, {TEXT("GrainAlbedo"), 0.12f}}, .Vectors = {{TEXT("BaseColor"), FLinearColor(0.016f, 0.017f, 0.019f)}}}},
				// Bare steel: brushed, metallic.
				{StageAssets::MetalMaterial,
					{.Scalars = {{TEXT("Roughness"), 0.34f}, {TEXT("Metallic"), 1.0f}, {TEXT("GrainRoughness"), 0.08f}, {TEXT("PatternWidth"), static_cast<float>(BrushedMetres)}, {TEXT("PatternHeight"), static_cast<float>(BrushedMetres)}},
						.Vectors = {{TEXT("BaseColor"), FLinearColor(0.42f, 0.43f, 0.45f)}},
						.Textures = {{TEXT("Relief"), BrushedRelief}},
						.Switches = {{TEXT("UsesRelief"), true}}}},
				// Black: matte, near-black dressing.
				{StageAssets::BlackMaterial, {.Scalars = {{TEXT("Roughness"), 0.7f}}, .Vectors = {{TEXT("BaseColor"), FLinearColor(0.014f, 0.014f, 0.015f)}}}},
				// Dark: satin dark grey, a step above black.
				{StageAssets::DarkMaterial, {.Scalars = {{TEXT("Roughness"), 0.55f}}, .Vectors = {{TEXT("BaseColor"), FLinearColor(0.03f, 0.03f, 0.033f)}}}},
				// The ceiling: the roof's matte black structure, which the stage's light and the screens' spill reach through Lumen.
				{StageAssets::CeilingMaterial, {.Scalars = {{TEXT("Roughness"), 0.8f}, {TEXT("GrainAlbedo"), 0.25f}}, .Vectors = {{TEXT("BaseColor"), FLinearColor(0.025f, 0.025f, 0.027f)}}}},
				// The baffles: acoustic fabric, rough and dark.
				{StageAssets::BaffleMaterial, {.Scalars = {{TEXT("Roughness"), 0.9f}, {TEXT("GrainAlbedo"), 0.3f}, {TEXT("Specular"), 0.35f}}, .Vectors = {{TEXT("BaseColor"), FLinearColor(0.035f, 0.035f, 0.038f)}}}},
				// Cloth: the booth's gathered skirt, near-black and matte, its folds catching the light only at a grazing angle.
				{StageAssets::FabricMaterial, {.Scalars = {{TEXT("Roughness"), 0.92f}, {TEXT("GrainAlbedo"), 0.2f}, {TEXT("Specular"), 0.3f}}, .Vectors = {{TEXT("BaseColor"), FLinearColor(0.012f, 0.011f, 0.014f)}}}},
				// The worktop: black laminate with a soft sheen.
				{StageAssets::WorktopMaterial, {.Scalars = {{TEXT("Roughness"), 0.3f}, {TEXT("GrainAlbedo"), 0.1f}, {TEXT("GrainRoughness"), 0.08f}}, .Vectors = {{TEXT("BaseColor"), FLinearColor(0.02f, 0.02f, 0.022f)}}}},
			};
		}

		/** Writes the master and every surface's instance. */
		TValueOrError<void, FString> Write(FGeneratorContext& Context)
		{
			const FMaterialSettings Settings = {.Usages = {MATUSAGE_Nanite, MATUSAGE_InstancedStaticMeshes}};
			const TValueOrError<UMaterial*, FString> Master = MaterialAssetWriter::WriteGraphMaterial(Context, SurfaceMaster, Settings, [&Context](FMaterialGraph& Graph) {
				return BuildSurface(Context, Graph);
			});

			if (Master.HasError())
			{
				return MakeError(Master.GetError());
			}

			for (const FSurface& Surface : Surfaces())
			{
				const TValueOrError<UMaterialInstanceConstant*, FString> Instance = MaterialAssetWriter::WriteMaterialInstance(Context, Surface.Name, SurfaceMaster, Surface.Spec);

				if (Instance.HasError())
				{
					return MakeError(Instance.GetError());
				}
			}

			return MakeValue();
		}
	}
}

// The stage's and the hall's surfaces: one lit master and an instance per surface.
PERIHELION_GENERATOR_STEP(SurfaceMaterials, Perihelion::StepOrder::Materials)
{
	return Perihelion::SurfaceMaterials::Write(Context);
}
