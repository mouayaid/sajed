using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Sajed.Api.Domain;

namespace Sajed.Api.Controllers;

[ApiController]
[Route("api/account")]
[Authorize]
public sealed class AccountController : ControllerBase
{
    [HttpGet]
    public IActionResult Get() => Ok(new { message = "Authentifizierter Kundenbereich." });
}

[ApiController]
[Route("api/admin")]
[Authorize(Roles = AuthRoles.Administrator)]
public sealed class AdminController : ControllerBase
{
    [HttpGet("status")]
    public IActionResult Status() => Ok(new { message = "Administratorzugriff bestätigt." });
}
