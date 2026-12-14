using System.Text.Json;
using LangVuDai.Mvc.Models;

namespace LangVuDai.Mvc.Services;

public interface IVillageLayoutService
{
    VillageMapLayoutDto GetLayout();
}

public sealed class VillageLayoutService : IVillageLayoutService
{
    private static readonly JsonSerializerOptions JsonOptions = new()
    {
        PropertyNamingPolicy = JsonNamingPolicy.CamelCase,
        WriteIndented = true
    };

    private readonly string _layoutFilePath;
    private readonly Lock _sync = new();

    public VillageLayoutService(IWebHostEnvironment env)
    {
        var dataDir = Path.Combine(env.ContentRootPath, "Data");
        _layoutFilePath = Path.Combine(dataDir, "village-layout.json");
    }

    public VillageMapLayoutDto GetLayout()
    {
        lock (_sync)
        {
            if (!File.Exists(_layoutFilePath))
            {
                return VillageMapLayoutDto.Empty();
            }

            try
            {
                var raw = File.ReadAllText(_layoutFilePath);
                return JsonSerializer.Deserialize<VillageMapLayoutDto>(raw, JsonOptions)
                       ?? VillageMapLayoutDto.Empty();
            }
            catch
            {
                return VillageMapLayoutDto.Empty();
            }
        }
    }
}
