namespace Sajed.Api.Services;

/// Explicit production guard until a real provider is configured.
public sealed class UnavailableEmailSender : IEmailSender
{
    public Task SendAsync(string address, string subject, string body, CancellationToken cancellationToken) =>
        throw new InvalidOperationException("Kein Produktions-E-Mail-Anbieter ist konfiguriert.");
}
