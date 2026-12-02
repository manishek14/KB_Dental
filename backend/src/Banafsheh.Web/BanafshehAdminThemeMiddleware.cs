using Microsoft.AspNetCore.Http;
using System.Text;

namespace Banafsheh.Web;

/// <summary>
/// Injects the Banafsheh admin theme stylesheet (#104E6F primary) into every
/// Orchard HTML page served by this host (the Orchard Admin UI, the login
/// screen, etc.). TheAdmin does not expose a "custom admin CSS" extension
/// point, so the <link> is appended to the <head> of the rendered HTML —
/// a small, dependency-free hook that survives TheAdmin updates.
/// </summary>
public class BanafshehAdminThemeMiddleware
{
    private const string StylesheetPath = "/Banafsheh.Web/admin-theme.css?v=orbit-dark-1";

    private readonly RequestDelegate _next;

    public BanafshehAdminThemeMiddleware(RequestDelegate next)
    {
        _next = next;
    }

    public async Task InvokeAsync(HttpContext context)
    {
        // Only Orchard's own UI pages (they all live under the /orchard path base
        // and are served as HTML); JSON/API and static responses stay untouched.
        var pathBase = context.Request.PathBase.HasValue
            ? context.Request.PathBase.Value.TrimEnd('/')
            : string.Empty;

        var isOrchardUi = string.Equals(pathBase, "/orchard", StringComparison.OrdinalIgnoreCase)
            && !context.Request.Path.StartsWithSegments("/api", StringComparison.OrdinalIgnoreCase);

        if (!isOrchardUi)
        {
            await _next(context);
            return;
        }

        var originalBody = context.Response.Body;
        await using var buffer = new MemoryStream();
        context.Response.Body = buffer;

        try
        {
            await _next(context);

            var contentType = context.Response.ContentType ?? string.Empty;
            if (!contentType.StartsWith("text/html", StringComparison.OrdinalIgnoreCase) ||
                context.Response.StatusCode != StatusCodes.Status200OK)
            {
                buffer.Position = 0;
                await buffer.CopyToAsync(originalBody);
                return;
            }

            buffer.Position = 0;
            using var reader = new StreamReader(buffer, leaveOpen: true);
            var html = await reader.ReadToEndAsync();
            buffer.SetLength(0);

            var injection =
                $"<link href=\"{pathBase}{StylesheetPath}\" rel=\"stylesheet\" type=\"text/css\" data-banafsheh-theme=\"104E6F\" />";

            var headClose = html.LastIndexOf("</head>", StringComparison.OrdinalIgnoreCase);
            if (headClose >= 0)
            {
                html = html.Insert(headClose, injection);
            }
            else
            {
                html += injection;
            }

            context.Response.ContentLength = null;
            var injected = Encoding.UTF8.GetBytes(html);
            await originalBody.WriteAsync(injected, context.RequestAborted);
        }
        finally
        {
            context.Response.Body = originalBody;
        }
    }
}
