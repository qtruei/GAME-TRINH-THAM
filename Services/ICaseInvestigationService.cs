using LangVuDai.Mvc.Models;

namespace LangVuDai.Mvc.Services;

public interface ICaseInvestigationService
{
    InvestigationStateDto GetState();
    DiscoverClueResponseDto? DiscoverClue(string clueId);
    WitnessReplyDto? TalkToWitness(string npcId);
    InvestigationStateDto Reset();
}
