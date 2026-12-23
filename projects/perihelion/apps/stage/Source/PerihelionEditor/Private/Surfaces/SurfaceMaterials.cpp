#include "Materials/Material.h"
#include "Materials/MaterialInstanceConstant.h"

#include "Kernel/GeneratorContext.h"
#include "Kernel/MaterialAssetWriter.h"
#include "StageAssets.h"
#include "Surfaces/MaterialSets.h"
#include "Surfaces/ScreenLuminance.h"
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
		 * The surface master, on the mesh's first texture coordinate in metres: a colour and a roughness weathered
		 * (`SurfaceGraph::Weathered`), and where an instance turns them on, a pattern of seams (red) and inlays (green)
		 * with its relief and its patches (blue), a fine detail relief (a weave, a coat's orange peel), a deck's life:
		 * the coating worn through, soles' scuffs and tape, the marks shoes and cases leave on a wall over the floor,
		 * and a slow change from place to place in the hall, so what repeats down a whole building never looks it. An
		 * instance of bare metal says so in `Metallic`. Cloth draws its fuzz from `FuzzColor` where an instance draws
		 * with the cloth model.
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

			// What an instance sets itself apart by: its stains lie elsewhere, while the joints it was cast with stay.
			const FGraphValue Variety = Graph.PerInstanceCustomData(0, 0.5f) - 0.5;
			const FGraphValue OwnMetres = Metres + Graph.Append(Variety * 37.3, Variety * 17.9);
			const FGraphValue PatternCoordinates = Metres / Graph.Append(Graph.Scalar(TEXT("PatternWidth"), 1.0f), Graph.Scalar(TEXT("PatternHeight"), 1.0f));

			const FGraphValue Pattern = Graph.Texture(TEXT("Pattern"), *Textures[2], SAMPLERTYPE_LinearColor, PatternCoordinates);
			const FGraphValue Relief = Graph.Texture(TEXT("Relief"), *Textures[3], SAMPLERTYPE_Normal, PatternCoordinates);

			// Laid by the plan's own axes, askew to all of them, so a floor, a wall and a slope each cut a slice of it.
			constexpr double BroadMetres = 11.0;
			const FGraphValue Place = SurfaceGraph::PlanPoint(Graph);
			const FGraphValue Slice = Graph.Append(Place.X() + 0.37 * Place.Y(), Place.Z() + 0.73 * Place.Y()) / BroadMetres;
			const FGraphValue BroadGrain = Graph.Texture(TEXT("Grain"), *Textures[0], SAMPLERTYPE_LinearColor, Slice).Channel(TextureChannel::Green);

			// The wear is read twice, the second time turned a quarter and larger by no whole share, and one read gives
			// way to the other over metres: a floor many tiles long then shows no tile.
			constexpr double WearRatio = 1.618;
			const FGraphValue WearHere = Graph.Texture(TEXT("Wear"), *Textures[4], SAMPLERTYPE_LinearColor, OwnMetres / SurfaceTextures::DeckWearMetres);
			const FGraphValue WearThere = Graph.Texture(TEXT("Wear"), *Textures[4], SAMPLERTYPE_LinearColor, Graph.Append(OwnMetres.Y(), OwnMetres.X()) / (SurfaceTextures::DeckWearMetres * WearRatio));
			const FGraphValue GivesWay = Graph.SmoothStep(0.42, 0.58, BroadGrain);

			/**
			 * One channel of the wear: the coating worn through, or soles' scuffs.
			 */
			const auto Wear = [&](const auto Channel) {
				return Graph.Switch(TEXT("UsesWear"), false, Graph.Lerp(WearHere.Channel(Channel), WearThere.Channel(Channel), GivesWay), Graph.Constant(0.0));
			};
			const FGraphValue Detail = Graph.Texture(TEXT("Detail"), *Textures[5], SAMPLERTYPE_Normal, Metres / Graph.Scalar(TEXT("DetailMetres"), static_cast<float>(SurfaceTextures::WeaveMetres)));

			const FGraphValue None = Graph.Constant(0.0);
			const FGraphValue Seam = Graph.Switch(TEXT("UsesPattern"), false, Pattern.Channel(TextureChannel::Red), None);
			const FGraphValue Inlay = Graph.Switch(TEXT("UsesPattern"), false, Pattern.Channel(TextureChannel::Green), None);
			const FGraphValue Worn = Wear(TextureChannel::Red);
			const FGraphValue Scuff = Wear(TextureChannel::Green) * 0.7;

			// Tape comes off a roll of one width, so it is read at its own size alone, and is not laid everywhere.
			const FGraphValue Tape = Graph.Switch(TEXT("UsesWear"), false, WearHere.Channel(TextureChannel::Blue) * (1.0 - GivesWay), None);

			const SurfaceGraph::FSurfaceLook Weathered = SurfaceGraph::Weathered(Graph, *Textures[0], *Textures[1], OwnMetres,
				{
					.BaseColor = Graph.Colour(TEXT("BaseColor"), FLinearColor(0.035f, 0.035f, 0.035f)),
					.Roughness = Graph.Scalar(TEXT("Roughness"), 0.5f),
					.Metallic = Graph.Scalar(TEXT("Metallic"), 0.0f),
				});

			const FGraphValue Broad = Graph.Switch(TEXT("UsesBroad"), false, BroadGrain * 2.0 - 1.0, None);
			const FGraphValue Changed = Weathered.BaseColor * (1.0 + Broad * Graph.Scalar(TEXT("BroadVariation"), 0.3f));

			const FGraphValue Patch = Graph.Switch(TEXT("UsesPattern"), false, Pattern.Channel(TextureChannel::Blue), None) * Graph.Scalar(TEXT("PatchAmount"), 0.0f);
			const FGraphValue Patched = Graph.Lerp(Changed, Graph.Colour(TEXT("PatchColor"), FLinearColor(0.1f, 0.1f, 0.1f)), Patch);

			// Shoes, cases and brooms darken and polish a wall up to about the knee, less in some places than in
			// others.
			const FGraphValue Kicked = Graph.Switch(TEXT("UsesFootScuffs"), false, (1.0 - Graph.SmoothStep(0.1, 0.75, Place.Y())) * Graph.Saturate(0.6 + Broad), None) * 0.55;

			// Dust that condensation and leaks have carried down an upright face, in narrow runs many metres long.
			const FGraphValue RunAcross = (Place.X() + Place.Z()) / 1.9 + Variety * 13.0;
			const FGraphValue Upright = Graph.Saturate(1.0 - Graph.VertexNormal().Z() * Graph.VertexNormal().Z());
			const FGraphValue Run = Graph.SmoothStep(0.5, 0.8, Graph.Texture(TEXT("Grain"), *Textures[0], SAMPLERTYPE_LinearColor, Graph.Append(RunAcross, Place.Y() / 23.0)).Channel(TextureChannel::Green)) * Upright;
			const FGraphValue Shade = (1.0 + Variety * 2.0 * Graph.Scalar(TEXT("ToneVariety"), 0.0f)) * (1.0 - Run * Graph.Scalar(TEXT("RunAmount"), 0.0f));
			const FGraphValue Marked = Patched * Shade * (1.0 - Kicked * 0.6);

			const FGraphValue Lived = Graph.Lerp(
				Graph.Lerp(Graph.Lerp(Marked, Graph.Colour(TEXT("WornColor"), FLinearColor(0.2f, 0.15f, 0.1f)), Worn), Graph.Constant(FLinearColor(0.02f, 0.02f, 0.02f)), Scuff), Graph.Colour(TEXT("TapeColor"), FLinearColor(0.03f, 0.03f, 0.03f)), Tape);
			const FGraphValue Seamed = Lived * Graph.Lerp(Graph.Constant(1.0), Graph.Scalar(TEXT("SeamDarkness"), 0.4f), Seam);
			Graph.Connect(MP_BaseColor, Graph.Lerp(Seamed, Graph.Colour(TEXT("InlayColor"), FLinearColor(0.04f, 0.04f, 0.044f)), Inlay));

			// Rubber soles polish the coat where they scuff it; tape is matte cloth.
			const FGraphValue LivedRough =
				Graph.Lerp(Graph.Lerp(Graph.Lerp(Graph.Lerp(Weathered.Roughness + Broad * Graph.Scalar(TEXT("BroadRoughness"), 0.05f), Graph.Constant(0.45), Kicked), Graph.Scalar(TEXT("WornRoughness"), 0.55f), Worn), Graph.Constant(0.3), Scuff),
					Graph.Scalar(TEXT("TapeRoughness"), 0.8f), Tape);
			const FGraphValue SeamRough = Graph.Lerp(LivedRough, Graph.Scalar(TEXT("SeamRoughness"), 0.7f), Seam);
			Graph.Connect(MP_Roughness, Graph.Saturate(Graph.Lerp(SeamRough, Graph.Scalar(TEXT("InlayRoughness"), 0.35f), Inlay)));

			Graph.Connect(MP_Metallic, *Weathered.Metallic);
			Graph.Connect(MP_Specular, Graph.Scalar(TEXT("Specular"), 0.5f));

			const FGraphValue Base = Graph.Switch(TEXT("UsesRelief"), false, Relief, Graph.Constant(FLinearColor(0.0f, 0.0f, 1.0f)));
			Graph.Connect(MP_Normal, SurfaceGraph::DetailedNormal(Graph, Base, Detail, Graph.Scalar(TEXT("DetailStrength"), 0.0f) * (1.0 - Tape)));

			// A lens lit from inside glows in its own colour; every other surface gives no light.
			Graph.Connect(MP_EmissiveColor, Graph.Colour(TEXT("LitColor"), FLinearColor::White) * Graph.Scalar(TEXT("Nits"), 0.0f));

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
				.Scalars = {{TEXT("Roughness"), 0.55f}, {TEXT("WornRoughness"), 0.42f}, {TEXT("DustAmount"), 0.08f}, {TEXT("BroadVariation"), 0.4f}, {TEXT("BroadRoughness"), 0.14f}, {TEXT("ScratchAmount"), 0.3f}, {TEXT("AlbedoVariation"), 0.12f},
					{TEXT("PatternWidth"), static_cast<float>(DeckPanelMetres.X)}, {TEXT("PatternHeight"), static_cast<float>(DeckPanelMetres.Y)}},
				.Vectors = {{TEXT("BaseColor"), FLinearColor(0.035f, 0.035f, 0.036f)}, {TEXT("WornColor"), FLinearColor(0.16f, 0.12f, 0.085f)}, {TEXT("ScratchColor"), FLinearColor(0.09f, 0.085f, 0.08f)}},
			};
			Deck.Textures.Add(TEXT("Relief"), DeckPanelRelief);
			Deck.Switches.Add(TEXT("UsesRelief"), true);
			Deck.Switches.Add(TEXT("UsesWear"), true);
			Deck.Switches.Add(TEXT("UsesBroad"), true);

			// The hall's walls: black acoustic fabric over ribs, in 2.35 m panels framed in black anodised aluminium.
			FMaterialInstanceSpec Wall = Patterned(Cloth(FLinearColor(0.04f, 0.04f, 0.042f), FLinearColor(0.07f, 0.07f, 0.07f), 0.8f), WallPanel, WallPanelRelief, FVector2D(WallPanelMetres));
			Wall.Scalars.Add(TEXT("SeamDarkness"), 0.1f);
			Wall.Scalars.Add(TEXT("SeamRoughness"), 0.9f);

			// The hall's sealed floor: grey concrete saw-cut in 2 m bays, polished where people walk and dull where
			// the sealer has gone, so a lamp's reflection breaks up on it.
			FMaterialInstanceSpec Floor = Patterned({.Scalars = {{TEXT("Roughness"), 0.4f}, {TEXT("SeamDarkness"), 0.6f}, {TEXT("SeamRoughness"), 0.8f}, {TEXT("DustAmount"), 0.08f}, {TEXT("ScratchAmount"), 0.2f}, {TEXT("AlbedoVariation"), 0.2f},
														 {TEXT("BroadVariation"), 0.45f}, {TEXT("BroadRoughness"), 0.16f}},
														.Vectors = {{TEXT("BaseColor"), FLinearColor(0.15f, 0.147f, 0.141f)}, {TEXT("ScratchColor"), FLinearColor(0.22f, 0.22f, 0.21f)}}},
				FloorTile, FloorTileRelief, FVector2D(FloorTileMetres));
			Floor.Switches.Add(TEXT("UsesBroad"), true);

			// Fair-faced concrete, cast against framed shuttering: light grey, clouded and run, its joints and tie
			// holes showing.
			FMaterialInstanceSpec Concrete = Patterned({.Scalars = {{TEXT("Roughness"), 0.72f}, {TEXT("Specular"), 0.35f}, {TEXT("SeamDarkness"), 0.55f}, {TEXT("SeamRoughness"), 0.85f}, {TEXT("InlayRoughness"), 0.85f}, {TEXT("PatchAmount"), 0.6f},
															{TEXT("AlbedoVariation"), 0.14f}, {TEXT("DustAmount"), 0.3f}, {TEXT("BroadVariation"), 0.35f}, {TEXT("ToneVariety"), 0.08f}, {TEXT("RunAmount"), 0.4f}},
														   .Vectors = {{TEXT("BaseColor"), FLinearColor(0.225f, 0.22f, 0.21f)}, {TEXT("InlayColor"), FLinearColor(0.11f, 0.108f, 0.104f)}, {TEXT("PatchColor"), FLinearColor(0.125f, 0.12f, 0.112f)}}},
				Formwork, FormworkRelief, FormworkMetres);
			Concrete.Switches.Add(TEXT("UsesBroad"), true);
			Concrete.Switches.Add(TEXT("UsesFootScuffs"), true);

			// Hot-dipped steel after some winters: dull, its crystals still telling, dusty on top.
			FMaterialInstanceSpec Zinc = {
				.Scalars = {{TEXT("Metallic"), 1.0f}, {TEXT("Roughness"), 0.48f}, {TEXT("PatchAmount"), 0.5f}, {TEXT("PatternWidth"), static_cast<float>(SpangleMetres)}, {TEXT("PatternHeight"), static_cast<float>(SpangleMetres)},
					{TEXT("RoughnessVariation"), 0.12f}, {TEXT("DustAmount"), 0.5f}, {TEXT("SeamDarkness"), 1.0f}, {TEXT("BroadVariation"), 0.2f}},
				.Vectors = {{TEXT("BaseColor"), FLinearColor(0.52f, 0.53f, 0.545f)}, {TEXT("PatchColor"), FLinearColor(0.7f, 0.71f, 0.73f)}},
				.Textures = {{TEXT("Pattern"), Spangle}},
				.Switches = {{TEXT("UsesPattern"), true}, {TEXT("UsesBroad"), true}},
			};

			return {
				{StageAssets::DeckMaterial, Deck},
				{StageAssets::ConcreteMaterial, Concrete},
				{StageAssets::ZincMaterial, Zinc},
				// The stands' precast terraces: darker than the walls, trodden pale and scuffed.
				{StageAssets::TerraceMaterial,
					{.Scalars = {{TEXT("Roughness"), 0.78f}, {TEXT("Specular"), 0.35f}, {TEXT("WornRoughness"), 0.6f}, {TEXT("DustAmount"), 0.35f}, {TEXT("AlbedoVariation"), 0.16f}, {TEXT("BroadVariation"), 0.35f}, {TEXT("ToneVariety"), 0.08f}},
						.Vectors = {{TEXT("BaseColor"), FLinearColor(0.205f, 0.2f, 0.191f)}, {TEXT("WornColor"), FLinearColor(0.29f, 0.283f, 0.27f)}, {TEXT("TapeColor"), FLinearColor(0.13f, 0.127f, 0.121f)}},
						.Switches = {{TEXT("UsesWear"), true}, {TEXT("UsesBroad"), true}}}},
				// The roof's steel: satin basalt grey paint, sprayed on site, thick with dust on every upper face.
				{StageAssets::RoofSteelMaterial, {.Scalars = {{TEXT("Roughness"), 0.5f}, {TEXT("DetailStrength"), 0.25f}, {TEXT("DetailMetres"), static_cast<float>(RubberMetres)}, {TEXT("DustAmount"), 0.6f}, {TEXT("ScratchAmount"), 0.1f},
													  {TEXT("BroadVariation"), 0.25f}, {TEXT("ToneVariety"), 0.06f}},
													 .Vectors = {{TEXT("BaseColor"), FLinearColor(0.089f, 0.099f, 0.097f)}},
													 .Textures = {{TEXT("Detail"), RubberRelief}},
													 .Switches = {{TEXT("UsesBroad"), true}}}},
				// The outer walls' sheet: satin basalt grey coil coating.
				{StageAssets::LinerMaterial, {.Scalars = {{TEXT("Roughness"), 0.45f}, {TEXT("DustAmount"), 0.4f}, {TEXT("ScratchAmount"), 0.05f}, {TEXT("BroadVariation"), 0.3f}, {TEXT("ToneVariety"), 0.05f}, {TEXT("RunAmount"), 0.3f}},
												 .Vectors = {{TEXT("BaseColor"), FLinearColor(0.089f, 0.099f, 0.097f)}},
												 .Switches = {{TEXT("UsesBroad"), true}}}},
				// The seats' shells: basalt grey polypropylene with a fine grain, scratched pale at the edges.
				{StageAssets::SeatMaterial, {.Scalars = {{TEXT("Roughness"), 0.42f}, {TEXT("DetailStrength"), 0.3f}, {TEXT("DetailMetres"), static_cast<float>(RubberMetres)}, {TEXT("DustAmount"), 0.25f}, {TEXT("ScratchAmount"), 0.3f},
												 {TEXT("SmudgeAmount"), 0.2f}, {TEXT("ToneVariety"), 0.14f}},
												.Vectors = {{TEXT("BaseColor"), FLinearColor(0.088f, 0.098f, 0.103f)}, {TEXT("ScratchColor"), FLinearColor(0.19f, 0.2f, 0.205f)}},
												.Textures = {{TEXT("Detail"), RubberRelief}}}},
				// The step lights' lenses: opal plastic over a warm white diode.
				{StageAssets::StepLensMaterial, {.Scalars = {{TEXT("Roughness"), 0.4f}, {TEXT("Nits"), ScreenLuminance::StepLight}}, .Vectors = {{TEXT("BaseColor"), FLinearColor(0.6f, 0.58f, 0.54f)}, {TEXT("LitColor"), FLinearColor(1.34f, 0.95f, 0.55f)}}}},
				// The glass of the hall's lamps while they burn: 5,000 K, its colour as bright as white.
				{StageAssets::LampLensMaterial, {.Scalars = {{TEXT("Roughness"), 0.2f}, {TEXT("Nits"), ScreenLuminance::LampLens}}, .Vectors = {{TEXT("BaseColor"), FLinearColor(0.6f, 0.6f, 0.6f)}, {TEXT("LitColor"), FLinearColor(1.15f, 0.97f, 0.83f)}}}},
				// The doors' panes: wired glass, 4,000 K behind it.
				{StageAssets::DoorPaneMaterial,
					{.Scalars = {{TEXT("Roughness"), 0.08f}, {TEXT("SmudgeAmount"), 0.5f}, {TEXT("Nits"), ScreenLuminance::DoorPane}}, .Vectors = {{TEXT("BaseColor"), FLinearColor(0.02f, 0.02f, 0.02f)}, {TEXT("LitColor"), FLinearColor(1.26f, 0.97f, 0.64f)}}}},
				// The control room's screens, a cool white.
				{StageAssets::ControlRoomScreenMaterial,
					{.Scalars = {{TEXT("Roughness"), 0.3f}, {TEXT("Nits"), ScreenLuminance::ControlRoomScreen}}, .Vectors = {{TEXT("BaseColor"), FLinearColor(0.02f, 0.02f, 0.02f)}, {TEXT("LitColor"), FLinearColor(0.6f, 1.05f, 1.6f)}}}},
				// The doors: satin dark grey paint, handled and kicked.
				{StageAssets::DoorMaterial, {.Scalars = {{TEXT("Roughness"), 0.45f}, {TEXT("ScratchAmount"), 0.35f}, {TEXT("SmudgeAmount"), 0.4f}, {TEXT("DustAmount"), 0.2f}, {TEXT("ToneVariety"), 0.1f}},
												.Vectors = {{TEXT("BaseColor"), FLinearColor(0.075f, 0.077f, 0.082f)}, {TEXT("ScratchColor"), FLinearColor(0.2f, 0.2f, 0.2f)}}}},
				{StageAssets::FloorMaterial, Floor},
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
				// Black: matte black paint on the dressing.
				{StageAssets::BlackMaterial, {.Scalars = {{TEXT("Roughness"), 0.75f}, {TEXT("DustAmount"), 0.4f}, {TEXT("ScratchAmount"), 0.1f}}, .Vectors = {{TEXT("BaseColor"), FLinearColor(0.03f, 0.03f, 0.03f)}}}},
				// Dark: satin dark grey paint, a step above black.
				{StageAssets::DarkMaterial, {.Scalars = {{TEXT("Roughness"), 0.5f}, {TEXT("DustAmount"), 0.3f}, {TEXT("ScratchAmount"), 0.15f}}, .Vectors = {{TEXT("BaseColor"), FLinearColor(0.06f, 0.06f, 0.062f)}}}},
				// The ceiling: the roof's deck from below, anthracite coil coating gone matte.
				{StageAssets::CeilingMaterial,
					{.Scalars = {{TEXT("Roughness"), 0.6f}, {TEXT("DustAmount"), 0.7f}, {TEXT("BroadVariation"), 0.3f}}, .Vectors = {{TEXT("BaseColor"), FLinearColor(0.041f, 0.047f, 0.052f)}}, .Switches = {{TEXT("UsesBroad"), true}}}},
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

		// Clear glass: what lies behind it through a tenth of grey, and the lamps' glints on it.
		const FMaterialSettings Pane = {.Blend = BLEND_Translucent, .TranslucencyLighting = TLM_SurfacePerPixelLighting, .Usages = {MATUSAGE_InstancedStaticMeshes}};
		TValueOrError<UMaterial*, FString> Glass = MaterialAssetWriter::WriteGraphMaterial(Context, StageAssets::ClearGlassMaterial, Pane, [](FMaterialGraph& Graph) -> TValueOrError<void, FString> {
			Graph.Connect(MP_BaseColor, Graph.Colour(TEXT("BaseColor"), FLinearColor(0.02f, 0.02f, 0.02f)));
			Graph.Connect(MP_Roughness, Graph.Scalar(TEXT("Roughness"), 0.05f));
			Graph.Connect(MP_Specular, Graph.Constant(0.5));
			Graph.Connect(MP_Opacity, Graph.Scalar(TEXT("Opacity"), 0.1f));

			return MakeValue();
		});

		if (Glass.HasError())
		{
			return MakeError(Glass.StealError());
		}

		Written.Add(Glass.GetValue());

		return MakeValue();
	}
}
