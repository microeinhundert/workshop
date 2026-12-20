#include "DynamicMesh/DynamicMesh3.h"
#include "Engine/StaticMesh.h"
#include "HAL/PlatformTime.h"
#include "Logging/StructuredLog.h"

#include "Kernel/GeneratorStep.h"
#include "PerihelionGenerateLog.h"
#include "Venue/VenueMeshAsset.h"
#include "Venue/VenueMeshes.h"
#include "Venue/VenueModel.h"

PERIHELION_GENERATOR_STEP(Venue, Perihelion::StepOrder::Meshes)
{
	using namespace Perihelion;

	const double Start = FPlatformTime::Seconds();

	for (const VenueMeshes::FVenueMesh& Mesh : VenueMeshes::All())
	{
		const double MeshStart = FPlatformTime::Seconds();
		const FVenueModel Model = Mesh.Model();
		const TValueOrError<UStaticMesh*, FString> Written = VenueMeshAsset::Write(Context, Mesh.Name, Model, VenueMeshes::Settings(Mesh.Surface));

		if (Written.HasError())
		{
			return MakeError(Written.GetError());
		}

		UE_LOGFMT(LogPerihelionGenerate, Display, "Venue mesh {Mesh}: {Triangles} triangles in {Seconds} s.", Mesh.Name, Model.Mesh().TriangleCount(), FString::Printf(TEXT("%.2f"), FPlatformTime::Seconds() - MeshStart));
	}

	UE_LOGFMT(LogPerihelionGenerate, Display, "The venue's meshes took {Seconds} s.", FString::Printf(TEXT("%.1f"), FPlatformTime::Seconds() - Start));

	return MakeValue();
}
