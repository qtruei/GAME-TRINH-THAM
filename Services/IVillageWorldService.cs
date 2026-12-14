using LangVuDai.Mvc.Models;

namespace LangVuDai.Mvc.Services;

public interface IVillageWorldService
{
    VillageWorldManifestDto GetWorldManifest();
    IReadOnlyList<ZoneModel> GetZones();
    IReadOnlyList<ClueModel> GetClues();
    ClueModel? FindClueById(string clueId);
    NpcWitnessModel? FindNpcById(string npcId);
    IReadOnlyList<WeatherPresetModel> GetWeatherPresets();
    AssetInventoryDto GetAssetInventory();
}
