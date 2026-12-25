#include "Engine/Texture.h"
#include "MaterialEditingLibrary.h"
#include "Materials/Material.h"
#include "Materials/MaterialExpressionTextureObjectParameter.h"
#include "Materials/MaterialExpressionVectorParameter.h"
#include "Materials/MaterialExpressionVertexInterpolator.h"
#include "Math/RandomStream.h"
#include "MeshDescription.h"
#include "StaticMeshAttributes.h"

#include "FixtureOptics.h"
#include "FixturePersonality.h"
#include "Kernel/GeneratorContext.h"
#include "Kernel/GeneratorStep.h"
#include "Kernel/MaterialAssetWriter.h"
#include "Kernel/MeshAssetWriter.h"
#include "LaserBeams.h"
#include "Light/SmokeExpressions.h"
#include "Motes.h"
#include "RigLights.h"
#include "ShowParameters.h"
#include "StageAssets.h"
#include "StageHaze.h"
#include "StageSpace.h"

namespace Perihelion::MoteAssets
{
	namespace
	{
		/**
		 * The seed of the motes' places in their block.
		 */
		constexpr int32 PlacesSeed = 2450;

		/**
		 * How far the corners of a quad stand from the mote's place in the mesh, centimetres, where the material has
		 * not placed them: enough that the engine keeps the quad and far less than one of the block's cells.
		 */
		constexpr float CornerOffset = 0.002f;

		/**
		 * The mote a vertex belongs to and how the lens draws it: what the corners and the light both start from.
		 */
		const TCHAR* const Seen = TEXT(R"hlsl(
			const int3 Cell = int3(round(Local.xyz / 100.0 * MoteCells)) + MoteCells / 2;
			FStageMoteLens Eye;
			Eye.Camera = StageHazePlanFromWorld(ResolvedView.TranslatedWorldCameraOrigin - GetTranslatedWorldPosition(Parameters) + Point);
			Eye.Velocity = CameraSpeed.xyz;
			Eye.Aperture = Lens.x;
			Eye.Focus = max(Lens.y, 0.1);
			Eye.Shutter = Lens.z;
			Eye.PixelAngle = 2.0 / (ResolvedView.ViewToClip[1][1] * ResolvedView.ViewSizeAndInvSize.y);
			const FStageMote Mote = StageMoteAt(Cell, Middle.xyz, Time, Air, AirSampler, Densities, Mist);
			const FStageMoteImage Image = StageMoteThrough(Mote, Eye);
		)hlsl");

		/**
		 * Where a corner of a mote's quad goes, as an offset from where the mesh has it, centimetres. A mote that does
		 * not show folds away.
		 */
		const TCHAR* const Placed = TEXT(R"hlsl(
			const float2 Corner = Coordinates * 2.0 - 1.0;
			const float3 Aside = Mote.Shown > 0.0 ? Image.Radius * ((1.0 + Image.Streak) * Corner.x * Image.Along + Corner.y * Image.Across) : 0.0;
			const float3 At = (Mote.Place + Aside) * 100.0;
			return float3(-At.z, At.x, At.y) - Point;
		)hlsl");

		/**
		 * The mote's light, nits, and how long its streak is.
		 */
		const TCHAR* const Lit = TEXT(R"hlsl(
			return float4(StageMoteLight(Mote, Image, Eye, Densities, Lights, int(LightCount), LensRadius, LaserBeam, Images, ImagesSampler, Reaches, BeamExtinction), Image.Streak);
		)hlsl");

		/**
		 * A texture the motes' part sets, a stand-in until it does.
		 */
		FGraphValue TextureParameter(FMaterialGraph& Graph, const TCHAR* const Name, UTexture& Blank)
		{
			UMaterialExpressionTextureObjectParameter& Texture = *CastChecked<UMaterialExpressionTextureObjectParameter>(UMaterialEditingLibrary::CreateMaterialExpression(&Graph.GetMaterial(), UMaterialExpressionTextureObjectParameter::StaticClass()));
			Texture.ParameterName = Name;
			Texture.Texture = &Blank;
			Texture.AutoSetSampleType();

			return {.Graph = &Graph, .Expression = &Texture};
		}

		/**
		 * A vector the motes' part sets.
		 */
		FGraphValue VectorParameter(FMaterialGraph& Graph, const TCHAR* const Name, const FLinearColor& Default)
		{
			UMaterialExpressionVectorParameter& Vector = *CastChecked<UMaterialExpressionVectorParameter>(UMaterialEditingLibrary::CreateMaterialExpression(&Graph.GetMaterial(), UMaterialExpressionVectorParameter::StaticClass()));
			Vector.ParameterName = Name;
			Vector.DefaultValue = Default;

			return {.Graph = &Graph, .Expression = &Vector};
		}

		/**
		 * The material: light added over the scene at each mote, worked out at its quad's corners and drawn over the
		 * quad in the shape the lens gives it. The lens's blur and the shutter's are in the quad, so the engine's own
		 * leave it alone.
		 */
		TValueOrError<void, FString> BuildDust(FMaterialGraph& Graph, UTexture& Blank, UTexture& Air, const SmokeExpressions::FTargets& Smoke)
		{
			UMaterial& Material = Graph.GetMaterial();
			// The motes dim themselves by the haze in front of them, as the beams do.
			Material.bUseTranslucencyVertexFog = false;
			Material.TranslucencyPass = MTP_AfterDOF;

			const FGraphValue Haze = Graph.ShowScalar(ShowParameters::Haze);
			TArray<TPair<FName, FGraphValue>> Inputs = {
				{TEXT("Local"), Graph.LocalPosition()},
				{TEXT("Point"), Graph.WorldPosition()},
				{TEXT("Coordinates"), Graph.TextureCoordinate(0)},
				{TEXT("CameraSpeed"), VectorParameter(Graph, Motes::CameraSpeedParameter, FLinearColor::Transparent)},
				{TEXT("Lens"), VectorParameter(Graph, Motes::LensParameter, FLinearColor(0.003f, 10.0f, 0.0f))},
				{TEXT("Middle"), VectorParameter(Graph, Motes::MiddleParameter, FLinearColor::Transparent)},
				{TEXT("Time"), Graph.ShowScalar(ShowParameters::Time)},
				{TEXT("Mist"), Graph.ShowScalar(ShowParameters::Mist)},
				{TEXT("Air"), Graph.TextureObject(Air)},
				{TEXT("Densities"), Graph.Constant(StageHaze::Densities) * Haze},
			};
			Graph.Connect(MP_WorldPositionOffset, Graph.Custom(TEXT("Placed"), CMOT_Float3, FString(Seen) + Placed, Inputs, {TEXT("StageMotes.ush")}));

			Inputs.Append({
				{TEXT("Lights"), TextureParameter(Graph, Motes::LightsParameter, Blank)},
				{TEXT("LightCount"), Graph.Scalar(Motes::LightCountParameter, 0.0f)},
				{TEXT("LensRadius"), Graph.Constant(Personalities::Profile.LensRadius() * StageSpace::CentimetresPerMetre)},
				{TEXT("LaserBeam"), Graph.Constant(FVector2D(LaserBeams::Personality.BeamDiameterMetres, LaserBeams::Personality.DivergenceRadians))},
				{TEXT("Images"), TextureParameter(Graph, FixtureOptics::ImagesParameter, Blank)},
				{TEXT("Reaches"), TextureParameter(Graph, RigLights::ReachesParameter, Blank)},
				{TEXT("BeamExtinction"), Haze * StageHaze::BeamExtinction},
			});
			const FGraphValue Light = Graph.Custom(TEXT("Lit"), CMOT_Float4, FString(Seen) + Lit, Inputs, {TEXT("StageMotes.ush")});
			UMaterialExpression* const Corners = UMaterialEditingLibrary::CreateMaterialExpression(&Material, UMaterialExpressionVertexInterpolator::StaticClass());
			UMaterialEditingLibrary::ConnectMaterialExpressions(Light.Expression, FString(), Corners, FString());
			const TPair<FName, FGraphValue> Shape[] = {{TEXT("Light"), FGraphValue{.Graph = &Graph, .Expression = Corners}}, {TEXT("Coordinates"), Graph.TextureCoordinate(0)}};
			Graph.Connect(MP_EmissiveColor, Graph.Custom(TEXT("Mote"), CMOT_Float3, TEXT("return Light.xyz * StageMoteShape(Coordinates * 2.0 - 1.0, Light.w);"), Shape, {TEXT("StageMotes.ush")}) * SmokeExpressions::Clear(Graph, Smoke));

			return MakeValue();
		}

		/**
		 * The motes' mesh, as `Motes::Mesh` describes it: a quad for each mote, all four corners at its place but for a
		 * hair, and each corner's place in the quad in the texture coordinates.
		 */
		FMeshDescription QuadsOf(const FName Slot)
		{
			constexpr int32 Motes = StageMoteLayout::MoteCount;
			constexpr int32 Cells = StageMoteLayout::MoteCells;
			FMeshDescription Description;
			FStaticMeshAttributes Attributes(Description);
			Attributes.Register();
			Description.ReserveNewVertices(Motes * 4);
			Description.ReserveNewVertexInstances(Motes * 4);
			Description.ReserveNewTriangles(Motes * 2);
			const FPolygonGroupID Group = Description.CreatePolygonGroup();
			Attributes.GetPolygonGroupMaterialSlotNames()[Group] = Slot;
			const TVertexAttributesRef<FVector3f> Positions = Attributes.GetVertexPositions();
			const TVertexInstanceAttributesRef<FVector2f> Coordinates = Attributes.GetVertexInstanceUVs();
			const TVertexInstanceAttributesRef<FVector3f> Normals = Attributes.GetVertexInstanceNormals();
			const FRandomStream Places(PlacesSeed);

			for (int32 Mote = 0; Mote < Motes; ++Mote)
			{
				const FVector3f Place = FVector3f(Places.RandRange(0, Cells - 1), Places.RandRange(0, Cells - 1), Places.RandRange(0, Cells - 1)) / Cells - FVector3f(0.5f);
				FVertexInstanceID Corners[4];

				for (int32 Corner = 0; Corner < 4; ++Corner)
				{
					const FVector2f Across(static_cast<float>(Corner % 2), static_cast<float>(Corner / 2));
					const FVertexID Vertex = Description.CreateVertex();
					Positions[Vertex] = Place * static_cast<float>(StageSpace::CentimetresPerMetre) + CornerOffset * FVector3f(Across.X - 0.5f, Across.Y - 0.5f, 0.0f);
					Corners[Corner] = Description.CreateVertexInstance(Vertex);
					Coordinates[Corners[Corner]] = Across;
					Normals[Corners[Corner]] = FVector3f::ZAxisVector;
				}

				Description.CreateTriangle(Group, {Corners[0], Corners[1], Corners[2]});
				Description.CreateTriangle(Group, {Corners[1], Corners[3], Corners[2]});
			}

			return Description;
		}

		/**
		 * Writes the motes' material and their mesh.
		 */
		TValueOrError<void, FString> Write(FGeneratorContext& Context)
		{
			UTexture* const Blank = Context.Find<UTexture>(StageAssets::TexturePath(FixtureOptics::BlankImages));
			UTexture* const Air = Context.Find<UTexture>(StageAssets::TexturePath(StageHaze::AirTexture));

			if (!Blank || !Air)
			{
				return MakeError(FString::Printf(TEXT("The motes need the hall's air %s and the blank %s, which the textures' steps write."), StageHaze::AirTexture, FixtureOptics::BlankImages));
			}

			const FMaterialSettings Settings = {.Blend = BLEND_Additive, .ShadingModel = MSM_Unlit, .bIsTwoSided = true};
			const TValueOrError<SmokeExpressions::FTargets, FString> Smoke = SmokeExpressions::Find(Context);

			if (Smoke.HasError())
			{
				return MakeError(Smoke.GetError());
			}

			const TValueOrError<UMaterial*, FString> Material = MaterialAssetWriter::WriteGraphMaterial(Context, Motes::Material, Settings, [Blank, Air, &Smoke](FMaterialGraph& Graph) {
				return BuildDust(Graph, *Blank, *Air, Smoke.GetValue());
			});

			if (Material.HasError())
			{
				return MakeError(Material.GetError());
			}

			if (TValueOrError<void, FString> Compiled = MaterialAssetWriter::Compile(TArray<UMaterialInterface*>{Material.GetValue()}); Compiled.HasError())
			{
				return Compiled;
			}

			const FMeshSlot Slot = MeshAssetWriter::MaterialSlot(Motes::Material);
			const TValueOrError<UStaticMesh*, FString> Mesh = MeshAssetWriter::WriteStaticMesh(Context, Motes::Mesh, QuadsOf(Slot.Slot), MakeArrayView(&Slot, 1), MeshAssetWriter::NotNanite);

			return Mesh.HasError() ? TValueOrError<void, FString>(MakeError(Mesh.GetError())) : TValueOrError<void, FString>(MakeValue());
		}
	}
}

/**
 * The dust in the beams near a camera: its material and its mesh.
 */
PERIHELION_GENERATOR_STEP(Motes, Perihelion::StepOrder::Meshes, ShowCollection, FixtureOptics, SmokeTargets, StageAir)
{
	return Perihelion::MoteAssets::Write(Context);
}
