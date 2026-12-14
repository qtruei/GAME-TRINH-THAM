using LangVuDai.Mvc.Models;
using LangVuDai.Mvc.Services;
using Microsoft.AspNetCore.Mvc;

namespace LangVuDai.Mvc.Controllers;

[ApiController]
[Route("api/world")]
public sealed class WorldApiController : ControllerBase
{
    private readonly IVillageWorldService _worldService;
    private readonly ICaseInvestigationService _investigationService;
    private readonly IVillageLayoutService _layoutService;

    public WorldApiController(
        IVillageWorldService worldService,
        ICaseInvestigationService investigationService,
        IVillageLayoutService layoutService)
    {
        _worldService = worldService;
        _investigationService = investigationService;
        _layoutService = layoutService;
    }

    [HttpGet("manifest")]
    public ActionResult<VillageWorldManifestDto> GetManifest()
    {
        return Ok(_worldService.GetWorldManifest());
    }

    [HttpGet("investigation")]
    public ActionResult<InvestigationStateDto> GetInvestigationState()
    {
        return Ok(_investigationService.GetState());
    }

    [HttpPost("clues/discover")]
    public ActionResult<DiscoverClueResponseDto> DiscoverClue([FromBody] DiscoverClueRequest request)
    {
        var result = _investigationService.DiscoverClue(request.ClueId);
        if (result is null)
        {
            return NotFound(new ProblemDetails
            {
                Title = "Không tìm thấy manh mối",
                Detail = $"Mã manh mối '{request.ClueId}' không tồn tại trong hồ sơ Làng Vũ Đại.",
                Status = StatusCodes.Status404NotFound
            });
        }

        return Ok(result);
    }

    [HttpPost("npcs/{npcId}/talk")]
    public ActionResult<WitnessReplyDto> TalkToWitness([FromRoute] string npcId)
    {
        if (string.IsNullOrWhiteSpace(npcId) || npcId.Length > 64)
        {
            return BadRequest(new ProblemDetails
            {
                Title = "Mã nhân chứng không hợp lệ",
                Status = StatusCodes.Status400BadRequest
            });
        }

        var reply = _investigationService.TalkToWitness(npcId);
        if (reply is null)
        {
            return NotFound(new ProblemDetails
            {
                Title = "Không tìm thấy nhân chứng",
                Detail = $"Nhân chứng '{npcId}' không có trong danh sách Làng Vũ Đại.",
                Status = StatusCodes.Status404NotFound
            });
        }

        return Ok(reply);
    }

    [HttpPost("investigation/reset")]
    public ActionResult<InvestigationStateDto> ResetInvestigation()
    {
        return Ok(_investigationService.Reset());
    }

    [HttpGet("layout")]
    public ActionResult<VillageMapLayoutDto> GetMapLayout()
    {
        return Ok(_layoutService.GetLayout());
    }
}
