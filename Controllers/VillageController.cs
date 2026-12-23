using System.Diagnostics;
using LangVuDai.Mvc.Models;
using LangVuDai.Mvc.Services;
using Microsoft.AspNetCore.Mvc;

namespace LangVuDai.Mvc.Controllers;

public sealed class VillageController : Controller
{
    private readonly IVillageWorldService _worldService;
    private readonly ICaseInvestigationService _investigationService;

    public VillageController(
        IVillageWorldService worldService,
        ICaseInvestigationService investigationService)
    {
        _worldService = worldService;
        _investigationService = investigationService;
    }

    [HttpGet]
    public IActionResult Index()
    {
        var viewModel = new HomeIndexViewModel
        {
            PageTitle = "Làng Vũ Đại — Vũ Đại Kỳ Án: Đêm Canh Tư",
            EraEyebrow = "VŨ ĐẠI KỲ ÁN · ĐÊM CANH TƯ · ĐẠI HOÀNG · HÀ NAM",
            HeroTitle = "LÀNG VŨ ĐẠI",
            HeroSubtitle = "Chí Phèo tỉnh dậy bên xác Lý Cường. Còn ba ngày để tìm ra sự thật.",
            Zones = _worldService.GetZones(),
            Clues = _worldService.GetClues(),
            WeatherPresets = _worldService.GetWeatherPresets(),
            Assets = _worldService.GetAssetInventory(),
            Investigation = _investigationService.GetState()
        };

        return View(viewModel);
    }

    [ResponseCache(Duration = 0, Location = ResponseCacheLocation.None, NoStore = true)]
    public IActionResult Error()
    {
        return View(new ErrorViewModel
        {
            RequestId = Activity.Current?.Id ?? HttpContext.TraceIdentifier
        });
    }
}
