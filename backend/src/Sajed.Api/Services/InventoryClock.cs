using Microsoft.EntityFrameworkCore;
using Sajed.Api.Data;

namespace Sajed.Api.Services;

public interface IInventoryClock
{
    Task<DateTimeOffset> UtcNowAsync(CancellationToken ct);
}

// All API instances share the database clock. A statement during a transaction
// must use the time of the read, rather than the transaction's start time.
public sealed class InventoryClock(CatalogueDbContext db) : IInventoryClock
{
    public Task<DateTimeOffset> UtcNowAsync(CancellationToken ct) =>
        db.Database.SqlQueryRaw<DateTimeOffset>("SELECT clock_timestamp() AS \"Value\"").SingleAsync(ct);
}

public sealed class InventoryOptions
{
    public int ReservationMinutes { get; init; } = 15;
    public int ExpirySweepSeconds { get; init; } = 30;
}
