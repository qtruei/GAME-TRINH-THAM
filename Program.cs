using System.IO.Compression;
using LangVuDai.Mvc.Services;
using Microsoft.AspNetCore.ResponseCompression;
using Microsoft.AspNetCore.StaticFiles;
using Microsoft.Extensions.FileProviders;

var builder = WebApplication.CreateBuilder(args);

builder.Services.AddControllersWithViews();
builder.Services.AddSingleton<IVillageWorldService, VillageWorldService>();
builder.Services.AddDataProtection();
builder.Services.AddHttpContextAccessor();
builder.Services.AddMemoryCache();
builder.Services.AddScoped<ICaseInvestigationService, CaseInvestigationService>();
builder.Services.AddScoped<InvestigationStore>();
builder.Services.AddScoped(sp => new Lazy<InvestigationStore>(sp.GetRequiredService<InvestigationStore>));
builder.Services.AddSingleton<IVillageLayoutService, VillageLayoutService>();

builder.Services.AddResponseCompression(options =>
{
    options.EnableForHttps = true;
    options.Providers.Add<BrotliCompressionProvider>();
    options.Providers.Add<GzipCompressionProvider>();
    options.MimeTypes = ResponseCompressionDefaults.MimeTypes.Concat(new[]
    {
        "application/javascript",
        "text/javascript",
        "text/css",
        "application/json",
        "application/manifest+json",
        "application/wasm",
        "model/gltf-binary",
        "model/gltf+json",
        "image/svg+xml"
    });
});
builder.Services.Configure<BrotliCompressionProviderOptions>(options =>
{
    options.Level = CompressionLevel.Fastest;
});
builder.Services.Configure<GzipCompressionProviderOptions>(options =>
{
    options.Level = CompressionLevel.Fastest;
});

var app = builder.Build();

if (!app.Environment.IsDevelopment())
{
    app.UseExceptionHandler("/Village/Error");
}

app.UseResponseCompression();

var contentTypeProvider = new FileExtensionContentTypeProvider();
contentTypeProvider.Mappings[".glb"] = "model/gltf-binary";
contentTypeProvider.Mappings[".gltf"] = "model/gltf+json";
contentTypeProvider.Mappings[".ktx2"] = "image/ktx2";
contentTypeProvider.Mappings[".wasm"] = "application/wasm";
contentTypeProvider.Mappings[".woff2"] = "font/woff2";
contentTypeProvider.Mappings[".ico"] = "image/x-icon";
contentTypeProvider.Mappings[".hdr"] = "image/vnd.radiance";
contentTypeProvider.Mappings[".exr"] = "image/x-exr";
contentTypeProvider.Mappings[".webmanifest"] = "application/manifest+json";
contentTypeProvider.Mappings[".mp3"] = "audio/mpeg";
contentTypeProvider.Mappings[".ogg"] = "audio/ogg";
contentTypeProvider.Mappings[".webp"] = "image/webp";

static void ApplyStaticCacheHeaders(StaticFileResponseContext ctx)
{
    var reqPath = ctx.Context.Request.Path.Value ?? string.Empty;
    var ext = Path.GetExtension(ctx.File.Name);

    // Immutable vendor & binary assets (/lib, /basis, /fonts, /asset, /bg-grass, /audio/voices, and .glb/.ktx2/.wasm/.woff2/.ico/.mp3/.ogg)
    bool isImmutablePrefix =
        reqPath.StartsWith("/lib/", StringComparison.OrdinalIgnoreCase) ||
        reqPath.StartsWith("/basis/", StringComparison.OrdinalIgnoreCase) ||
        reqPath.StartsWith("/fonts/", StringComparison.OrdinalIgnoreCase) ||
        reqPath.StartsWith("/asset/", StringComparison.OrdinalIgnoreCase) ||
        reqPath.StartsWith("/bg-grass/", StringComparison.OrdinalIgnoreCase) ||
        reqPath.StartsWith("/audio/voices/", StringComparison.OrdinalIgnoreCase);

    bool isBinaryAssetExt =
        string.Equals(ext, ".glb", StringComparison.OrdinalIgnoreCase) ||
        string.Equals(ext, ".ktx2", StringComparison.OrdinalIgnoreCase) ||
        string.Equals(ext, ".wasm", StringComparison.OrdinalIgnoreCase) ||
        string.Equals(ext, ".woff2", StringComparison.OrdinalIgnoreCase) ||
        string.Equals(ext, ".ico", StringComparison.OrdinalIgnoreCase) ||
        string.Equals(ext, ".png", StringComparison.OrdinalIgnoreCase) ||
        string.Equals(ext, ".jpg", StringComparison.OrdinalIgnoreCase) ||
        string.Equals(ext, ".jpeg", StringComparison.OrdinalIgnoreCase) ||
        string.Equals(ext, ".webp", StringComparison.OrdinalIgnoreCase) ||
        string.Equals(ext, ".hdr", StringComparison.OrdinalIgnoreCase) ||
        string.Equals(ext, ".exr", StringComparison.OrdinalIgnoreCase) ||
        string.Equals(ext, ".mp3", StringComparison.OrdinalIgnoreCase) ||
        string.Equals(ext, ".ogg", StringComparison.OrdinalIgnoreCase);

    if (isImmutablePrefix || isBinaryAssetExt)
    {
        ctx.Context.Response.Headers["Cache-Control"] = "public, max-age=604800, immutable";
        return;
    }

    // App ES modules, CSS, JSON & HTML: validate via fast 304 ETag (no-cache, NOT no-store!)
    if (string.Equals(ext, ".js", StringComparison.OrdinalIgnoreCase) ||
        string.Equals(ext, ".css", StringComparison.OrdinalIgnoreCase) ||
        string.Equals(ext, ".json", StringComparison.OrdinalIgnoreCase) ||
        string.Equals(ext, ".webmanifest", StringComparison.OrdinalIgnoreCase) ||
        string.Equals(ext, ".html", StringComparison.OrdinalIgnoreCase))
    {
        ctx.Context.Response.Headers["Cache-Control"] = "no-cache";
    }
}

// 1. Serve standard MVC static files from wwwroot/ (CSS, JS, Three.js, Basis WASM, Fonts)
app.UseStaticFiles(new StaticFileOptions
{
    ContentTypeProvider = contentTypeProvider,
    OnPrepareResponse = ApplyStaticCacheHeaders
});

static string ResolveAssetDirectory(
    string contentRoot,
    string? configuredRelativePath,
    string modernDefault,
    string legacyFallback)
{
    var primary = Path.Combine(
        contentRoot,
        string.IsNullOrWhiteSpace(configuredRelativePath) ? modernDefault : configuredRelativePath
    );
    if (Directory.Exists(primary))
    {
        return primary;
    }

    var modern = Path.Combine(contentRoot, modernDefault);
    if (Directory.Exists(modern))
    {
        return modern;
    }

    return Path.Combine(contentRoot, legacyFallback);
}

// 2. Safely mount read-only 3D GLB assets (/asset/*) from Assets/Models (with legacy fallback)
var glbRoot = ResolveAssetDirectory(
    app.Environment.ContentRootPath,
    app.Configuration["VillageAssets:GlbDirectory"],
    "Assets/Models",
    "asset"
);
if (Directory.Exists(glbRoot))
{
    app.UseStaticFiles(new StaticFileOptions
    {
        FileProvider = new PhysicalFileProvider(glbRoot),
        RequestPath = "/asset",
        ContentTypeProvider = contentTypeProvider,
        OnPrepareResponse = ApplyStaticCacheHeaders
    });
}

// 3. Safely mount read-only 2K KTX2 terrain textures (/bg-grass/*) from Assets/TerrainKtx2 (with legacy fallback)
var ktxRoot = ResolveAssetDirectory(
    app.Environment.ContentRootPath,
    app.Configuration["VillageAssets:Ktx2Directory"],
    "Assets/TerrainKtx2",
    "BackGroud Crass"
);
if (Directory.Exists(ktxRoot))
{
    app.UseStaticFiles(new StaticFileOptions
    {
        FileProvider = new PhysicalFileProvider(ktxRoot),
        RequestPath = "/bg-grass",
        ContentTypeProvider = contentTypeProvider,
        OnPrepareResponse = ApplyStaticCacheHeaders
    });
}

app.UseRouting();
app.UseAuthorization();

// Temporary, opt-in LAN playtest. No client data is served back over HTTP.
if (Environment.GetEnvironmentVariable("VILLAGE_PLAYTEST") == "1")
{
    var until = DateTime.UtcNow.AddHours(1);
    var logPath = Path.Combine(app.Environment.ContentRootPath, "BaoCao", "Playtest", "iphone-live.log");
    var gate = new object();
    int remaining = 2400;
    app.MapPost("/_playtest/phone", (HttpContext ctx) =>
    {
        var req = ctx.Request;
        if (DateTime.UtcNow > until || req.Headers["X-Playtest"] != "phone" ||
            req.Headers.Origin != $"{req.Scheme}://{req.Host}" || req.QueryString.Value is not {Length: <= 380} line ||
            !System.Text.RegularExpressions.Regex.IsMatch(line, @"^[?a-zA-Z0-9%&=._+-]+$"))
            return Results.BadRequest();
        lock (gate)
        {
            if (remaining <= 0) return Results.StatusCode(429);
            remaining--;
            File.AppendAllText(logPath, $"{DateTime.Now:HH:mm:ss} {line}\n");
        }
        return Results.NoContent();
    });
}

app.MapControllers();
app.MapControllerRoute(
    name: "default",
    pattern: "{controller=Village}/{action=Index}/{id?}"
);

app.Run();
