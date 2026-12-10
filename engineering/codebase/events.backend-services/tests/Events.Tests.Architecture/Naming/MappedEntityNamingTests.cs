using Microsoft.EntityFrameworkCore;
using WoD.Sdk.Beta.Be.Events.Module.Persistence;
using WoD.Sdk.Beta.Be.Testing.Data.Architecture;

namespace Events.Tests.Architecture.Naming;

/// <summary>Every type <see cref="EventsDbContext"/> maps ends with <c>Entity</c>; the model is built, never connected.</summary>
public sealed class MappedEntityNamingTests : MappedEntityNamingTestBase
{
    /// <inheritdoc />
    protected override DbContext CreateContext() =>
        new EventsDbContext(
            new DbContextOptionsBuilder<EventsDbContext>()
                .UseNpgsql("Host=127.0.0.1;Port=1;Database=unused;Timeout=1")
                .Options);
}
