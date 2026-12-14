using System.Collections.Concurrent;
using LangVuDai.Mvc.Models;

namespace LangVuDai.Mvc.Services;

public sealed class CaseInvestigationService : ICaseInvestigationService
{
    private readonly IVillageWorldService _worldService;
    private readonly ConcurrentDictionary<string, byte> _discoveredClues = new(StringComparer.OrdinalIgnoreCase);
    private readonly ConcurrentDictionary<string, int> _npcTalkCounters = new(StringComparer.OrdinalIgnoreCase);

    public CaseInvestigationService(IVillageWorldService worldService)
    {
        _worldService = worldService;
    }

    public InvestigationStateDto GetState()
    {
        var total = _worldService.GetClues().Count;
        var foundList = _discoveredClues.Keys.OrderBy(k => k, StringComparer.OrdinalIgnoreCase).ToList();
        return new InvestigationStateDto(
            DiscoveredCount: foundList.Count,
            TotalClues: total,
            DiscoveredClueIds: foundList,
            IsCaseSolved: total > 0 && foundList.Count >= total
        );
    }

    public DiscoverClueResponseDto? DiscoverClue(string clueId)
    {
        var clue = _worldService.FindClueById(clueId);
        if (clue is null)
        {
            return null;
        }

        var newlyAdded = _discoveredClues.TryAdd(clue.Id, 1);
        return new DiscoverClueResponseDto(clue, newlyAdded, GetState());
    }

    public WitnessReplyDto? TalkToWitness(string npcId)
    {
        var npc = _worldService.FindNpcById(npcId);
        if (npc is null || npc.Lines.Count == 0)
        {
            return null;
        }

        var turnIndex = _npcTalkCounters.AddOrUpdate(npc.Id, 0, (_, prev) => prev + 1);
        var lineIdx = turnIndex % npc.Lines.Count;

        return new WitnessReplyDto(
            NpcId: npc.Id,
            Speaker: npc.Speaker,
            Role: npc.Role,
            Line: npc.Lines[lineIdx],
            LineIndex: lineIdx,
            TotalLines: npc.Lines.Count
        );
    }

    public InvestigationStateDto Reset()
    {
        _discoveredClues.Clear();
        _npcTalkCounters.Clear();
        return GetState();
    }
}
