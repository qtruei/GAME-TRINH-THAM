using System.ComponentModel.DataAnnotations;

namespace LangVuDai.Mvc.Models;

public sealed class DiscoverClueRequest
{
    [Required(ErrorMessage = "Mã manh mối không được để trống.")]
    [StringLength(64, MinimumLength = 3, ErrorMessage = "Mã manh mối không hợp lệ.")]
    public string ClueId { get; init; } = string.Empty;
}

public sealed record InvestigationStateDto(
    int DiscoveredCount,
    int TotalClues,
    IReadOnlyList<string> DiscoveredClueIds,
    bool IsCaseSolved
);

public sealed record DiscoverClueResponseDto(
    ClueModel Clue,
    bool WasNewlyDiscovered,
    InvestigationStateDto State
);

public sealed record WitnessReplyDto(
    string NpcId,
    string Speaker,
    string Role,
    string Line,
    int LineIndex,
    int TotalLines
);
