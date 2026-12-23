using System.Collections.Concurrent;
using Microsoft.Extensions.Caching.Memory;
using LangVuDai.Mvc.Models;

namespace LangVuDai.Mvc.Services;

public sealed class CaseInvestigationService : ICaseInvestigationService
{
    private readonly IVillageWorldService _worldService;
    private sealed class LegacyProgress
    {
        public readonly ConcurrentDictionary<string, byte> Clues = new(StringComparer.OrdinalIgnoreCase);
        public readonly ConcurrentDictionary<string, int> Talks = new(StringComparer.OrdinalIgnoreCase);
    }
    private readonly Lazy<LegacyProgress> _lazy;
    private LegacyProgress _progress => _lazy.Value;
    private ConcurrentDictionary<string, byte> _discoveredClues => _progress.Clues;
    private ConcurrentDictionary<string, int> _npcTalkCounters => _progress.Talks;

    public CaseInvestigationService(IVillageWorldService worldService, Lazy<InvestigationStore> store, IMemoryCache cache)
    {
        _worldService = worldService;
        _lazy = new(() => cache.GetOrCreate(store.Value.Read().RunId, entry =>
        {
            entry.SlidingExpiration = TimeSpan.FromHours(6);
            return new LegacyProgress();
        })!);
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
