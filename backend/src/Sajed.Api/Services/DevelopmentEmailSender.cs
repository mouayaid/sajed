using System.Text.Json;

namespace Sajed.Api.Services;

public interface IEmailSender
{
    Task SendAsync(string address, string subject, string body, CancellationToken cancellationToken);
}

/// Development-only delivery. Messages stay on disk and are never returned by an API response.
public sealed class DevelopmentEmailSender(IHostEnvironment environment) : IEmailSender
{
    public async Task SendAsync(string address, string subject, string body, CancellationToken cancellationToken)
    {
        var directory = Path.Combine(environment.ContentRootPath, "dev-mail");
        Directory.CreateDirectory(directory);
        var file = Path.Combine(directory, $"{DateTimeOffset.UtcNow:yyyyMMddHHmmssfff}-{Guid.NewGuid():N}.json");
        await File.WriteAllTextAsync(file, JsonSerializer.Serialize(new { address, subject, body }), cancellationToken);
    }
}
