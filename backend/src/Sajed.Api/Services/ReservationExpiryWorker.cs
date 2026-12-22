using Microsoft.Extensions.Options;

namespace Sajed.Api.Services;

internal sealed class ReservationExpiryWorker(IServiceScopeFactory scopes, IOptions<InventoryOptions> settings, ILogger<ReservationExpiryWorker> logger)
    : BackgroundService
{
    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        using var timer = new PeriodicTimer(TimeSpan.FromSeconds(settings.Value.ExpirySweepSeconds));
        do
        {
            try
            {
                await using var scope = scopes.CreateAsyncScope();
                var orders = scope.ServiceProvider.GetRequiredService<OrderService>();
                await orders.ExpireBatchAsync(stoppingToken);
                var oversold = await orders.CountOversoldVariantsAsync(stoppingToken);
                if (oversold > 0)
                    logger.LogWarning("{Count} product variants have active reservations exceeding physical stock.", oversold);
            }
            catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested) { return; }
            catch (Exception error)
            {
                logger.LogWarning(error, "Reservation expiry batch failed; it will be retried.");
            }
        } while (await timer.WaitForNextTickAsync(stoppingToken));
    }
}
