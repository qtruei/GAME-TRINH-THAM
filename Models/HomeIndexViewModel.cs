namespace LangVuDai.Mvc.Models;

public sealed class HomeIndexViewModel
{
    public required string PageTitle { get; init; }
    public required string EraEyebrow { get; init; }
    public required string HeroTitle { get; init; }
    public required string HeroSubtitle { get; init; }
    public required IReadOnlyList<ZoneModel> Zones { get; init; }
    public required IReadOnlyList<ClueModel> Clues { get; init; }
    public required IReadOnlyList<WeatherPresetModel> WeatherPresets { get; init; }
    public required AssetInventoryDto Assets { get; init; }
    public required InvestigationStateDto Investigation { get; init; }
}

public sealed class ErrorViewModel
{
    public string? RequestId { get; init; }
    public bool ShowRequestId => !string.IsNullOrEmpty(RequestId);
}
