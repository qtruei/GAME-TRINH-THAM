using Microsoft.AspNetCore.DataProtection;
using System.Security.Cryptography;
using System.Text.Json;

namespace LangVuDai.Mvc.Services;

public record InvestigationSave(Guid RunId, long Revision, JsonElement? Snapshot);

public sealed class InvestigationStore
{
    // A browser owns one active run. Rotate its ID on reset to reject stale tabs.
    private const string Cookie = "vu-dai-player";
    private static readonly object[] Locks = Enumerable.Range(0, 64).Select(_ => new object()).ToArray();
    private readonly string _path;
    private readonly object _gate;

    public InvestigationStore(IHttpContextAccessor accessor, IDataProtectionProvider protection, IWebHostEnvironment env)
    {
        var http = accessor.HttpContext!;
        var protector = protection.CreateProtector("VuDai.Player.v1");
        Guid owner = default;
        if (http.Request.Cookies.TryGetValue(Cookie, out var value))
        {
            try { Guid.TryParse(protector.Unprotect(value), out owner); }
            catch (CryptographicException) { /* expired identity */ }
        }
        if (owner == default)
        {
            owner = Guid.NewGuid();
            http.Response.Cookies.Append(Cookie, protector.Protect(owner.ToString()), new CookieOptions
            {
                HttpOnly = true, SameSite = SameSiteMode.Strict, Secure = http.Request.IsHttps,
                MaxAge = TimeSpan.FromDays(90), Path = "/"
            });
        }
        _gate = Locks[owner.ToByteArray()[0] % Locks.Length];
        _path = Path.Combine(env.ContentRootPath, "App_Data", "Investigations", $"{owner:N}.json");
    }

    private InvestigationSave Write(InvestigationSave save)
    {
        Directory.CreateDirectory(Path.GetDirectoryName(_path)!);
        var tmp = _path + ".tmp";
        File.WriteAllText(tmp, JsonSerializer.Serialize(save));
        File.Move(tmp, _path, true);
        return save;
    }

    public InvestigationSave Read()
    {
        lock (_gate)
            return File.Exists(_path)
                ? JsonSerializer.Deserialize<InvestigationSave>(File.ReadAllText(_path))!
                : Write(new(Guid.NewGuid(), 0, null));
    }

    public InvestigationSave? Commit(Guid runId, long revision, JsonElement? snapshot)
    {
        lock (_gate)
        {
            var current = Read();
            if (current.RunId != runId || current.Revision != revision) return null;
            return Write(snapshot is null ? new(Guid.NewGuid(), 0, null) : new(runId, revision + 1, snapshot));
        }
    }
}
