using Banafsheh.Identity.Dtos;
using Diamond.AspNetCore.Html;
using Microsoft.AspNetCore.Mvc;

namespace Banafsheh.Identity.Controllers;

/// <summary>
/// Diamond.Captcha endpoints for the patient register flow (owner round §11).
///
/// The Next.js frontend never exposes the Orchard host directly: its
/// <c>/api/auth/captcha</c> proxy mints a challenge here (ref id + inline
/// base64 PNG rendered in-memory by the Diamond.Captcha library — zero
/// external graphic dependency), shows the image on the register form, and
/// its register proxy validates the retyped answer through <c>Validate</c>
/// below BEFORE the account-creation call. Answers live in IMemoryCache
/// bound to the ref id, expire automatically (CachedCaptchaOptions), and are
/// consumed on validation (AutoExpireTokenOnValidate) so a passed challenge
/// cannot be replayed. The whole flow rides the library's own
/// CachedCaptcha — no custom captcha code anywhere.
/// </summary>
[ApiController]
[IgnoreAntiforgeryToken]
[Route("api/auth/captcha")]
[Produces("application/json")]
public class CaptchaApiController : ControllerBase
{
    private readonly ICachedCaptcha _captcha;
    private readonly Microsoft.Extensions.Options.IOptions<
        Diamond.AspNetCore.Html.Captcha.CachedCaptchaOptions
    > _options;

    public CaptchaApiController(
        ICachedCaptcha captcha,
        Microsoft.Extensions.Options.IOptions<
            Diamond.AspNetCore.Html.Captcha.CachedCaptchaOptions
        > options
    )
    {
        _captcha = captcha;
        _options = options;
    }

    /// <summary>
    /// Mint a fresh challenge: a one-time ref id plus the rendered image as
    /// an inline base64 data URI (no second round trip for the browser).
    /// </summary>
    [HttpGet("new")]
    [ProducesResponseType(typeof(CaptchaChallengeResponse), 200)]
    [ProducesResponseType(400)]
    public IActionResult New()
    {
        var refId = _captcha.NewRefID();
        using var stream = new MemoryStream();
        if (string.IsNullOrEmpty(refId) || !_captcha.GetImage(stream, refId))
        {
            return BadRequest(new { error = "captcha_render_failed" });
        }

        var image =
            $"data:{_captcha.ContentType};base64,{Convert.ToBase64String(stream.ToArray())}";
        return Ok(new CaptchaChallengeResponse(refId, image, _options.Value.WordLength));
    }

    /// <summary>
    /// Validate a retyped answer against its ref id. Consumed on success
    /// (one challenge = one registration attempt); a failed answer keeps the
    /// challenge alive so a human may simply retry or refresh.
    /// </summary>
    [HttpPost("validate")]
    [ProducesResponseType(typeof(CaptchaValidateResponse), 200)]
    [ProducesResponseType(400)]
    public IActionResult Validate([FromBody] CaptchaValidateRequest request)
    {
        if (string.IsNullOrWhiteSpace(request.RefId) ||
            string.IsNullOrWhiteSpace(request.Answer))
        {
            return BadRequest(new { error = "captcha_invalid_request" });
        }

        var ok = _captcha.Validate(request.RefId, request.Answer);
        return ok
            ? Ok(new CaptchaValidateResponse(true))
            : BadRequest(new { error = "captcha_failed" });
    }
}
