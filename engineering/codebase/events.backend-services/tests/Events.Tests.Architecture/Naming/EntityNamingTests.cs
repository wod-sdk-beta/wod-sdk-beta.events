using System.Reflection;
using WoW.Two.Sdk.Beta.Be.Events.Module.Persistence;
using WoW.Two.Sdk.Beta.Be.Testing.Architecture;

namespace Events.Tests.Architecture.Naming;

/// <summary>Every entity type in the repo's assemblies ends with <c>Entity</c>.</summary>
public sealed class EntityNamingTests : EntityNamingTestBase
{
    /// <inheritdoc />
    protected override IEnumerable<Assembly> Assemblies => [typeof(EventsDbContext).Assembly];
}
