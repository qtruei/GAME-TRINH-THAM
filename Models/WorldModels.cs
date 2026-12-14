namespace LangVuDai.Mvc.Models;

public sealed record Vec2Dto(double X, double Z);

public sealed record Vec3Dto(double X, double Y, double Z);

public sealed record BoundsDto(double MinX, double MaxX, double MinZ, double MaxZ);

public sealed record PlayerConfigDto(
    double StandEyeHeight,
    double CrouchEyeHeight,
    double WalkSpeed,
    double SprintSpeed,
    double CrouchSpeed,
    double ZoomSpeed,
    double BaseFov,
    double ZoomFov,
    double CollisionRadius,
    BoundsDto Bounds
);

public sealed record WeatherPresetModel(string Id, string Label);

public sealed record PondModel(string Id, double Cx, double Cz, double Rx, double Rz);

public sealed record ZoneModel(
    string Id,
    string Code,
    string Name,
    string Desc,
    Vec3Dto Center,
    Vec3Dto Spawn,
    Vec3Dto LookAt,
    double Radius
);

public sealed record ClueModel(
    string Id,
    string ZoneId,
    string Title,
    string Prompt,
    string Body,
    Vec3Dto Position,
    double Radius = 3.8
);

public sealed record NpcWitnessModel(
    string Id,
    string Speaker,
    string Role,
    string Prompt,
    Vec3Dto Position,
    IReadOnlyList<string> Lines,
    bool IsPatrolling = false
);

public sealed record AssetInventoryDto(
    int GlbCount,
    IReadOnlyList<string> GlbFiles,
    int Ktx2Count,
    IReadOnlyList<string> Ktx2Files
);

public sealed record VillageWorldManifestDto(
    double WorldScale,
    PlayerConfigDto PlayerConfig,
    IReadOnlyList<WeatherPresetModel> WeatherPresets,
    IReadOnlyList<double[]> RiverControlPoints,
    IReadOnlyDictionary<string, IReadOnlyList<double[]>> Roads,
    IReadOnlyList<PondModel> Ponds,
    IReadOnlyList<ZoneModel> Zones,
    IReadOnlyList<ClueModel> Clues,
    IReadOnlyList<NpcWitnessModel> Npcs,
    AssetInventoryDto Assets
);
