namespace LangVuDai.Mvc.Models;

public sealed record EntityTransformOverrideDto(
    double X,
    double Y,
    double Z,
    double RotY,
    double Scale = 1.0,
    bool Deleted = false,
    bool AutoGround = true,
    double YOffset = 0.0
);

public sealed record SpawnedMapEntityDto(
    string Id,
    string PrefabType,
    string Label,
    double X,
    double Y,
    double Z,
    double RotY,
    double Scale = 1.0,
    bool AutoGround = true,
    double YOffset = 0.0
);

public sealed record PondLayoutDto(
    double Cx,
    double Cz,
    double Rx,
    double Rz,
    string? Id = null
);

public sealed record VillageMapLayoutDto(
    int Version = 1,
    string? UpdatedAtUtc = null,
    Dictionary<string, EntityTransformOverrideDto>? Overrides = null,
    List<SpawnedMapEntityDto>? Spawned = null,
    Dictionary<string, List<double[]>>? Roads = null,
    List<PondLayoutDto>? Ponds = null
)
{
    public static VillageMapLayoutDto Empty() => new(
        Version: 1,
        UpdatedAtUtc: null,
        Overrides: new Dictionary<string, EntityTransformOverrideDto>(),
        Spawned: new List<SpawnedMapEntityDto>(),
        Roads: null,
        Ponds: null
    );
}

public sealed record SaveMapLayoutResponseDto(
    bool Saved,
    string UpdatedAtUtc,
    int OverrideCount,
    int SpawnedCount
);
