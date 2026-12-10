using System.Text.RegularExpressions;
using Microsoft.EntityFrameworkCore;
using WoW.Two.Sdk.Beta.Be.Events.Module.Persistence;

namespace WoW.Two.Sdk.Beta.Be.Events.Module.Tracking;

/// <summary>Projects named event sources and their platforms for counting and filtering.</summary>
internal sealed record TrackingSourceChannelRow
{
    public const int FilterValueLength = EventsConstants.MaxNameLength + 11;

    public required Guid EventId { get; init; }
    public required string NameKey { get; init; }
    public required string Platform { get; init; }

    public static string Value(string platform, string nameKey) => $"@{platform}:{nameKey}";

    public static IQueryable<TrackingSourceChannelRow> Named(EventsDbContext db) =>
        db.Sources.AsNoTracking()
            .Where(source => source.Name != null && source.Name.Trim() != string.Empty)
            .Select(source => new TrackingSourceChannelRow
            {
                EventId = source.EventId,
                NameKey = source.Name!.Trim().ToLower(),
                Platform = source.Url == null ? string.Empty
                    : Regex.IsMatch(source.Url, @"^https?://([a-z0-9-]+\.)*instagram\.com\.?(:[0-9]+)?([/?#]|$)", RegexOptions.IgnoreCase) ? "instagram"
                    : Regex.IsMatch(source.Url, @"^https?://([a-z0-9-]+\.)*(t\.me|telegram\.me)\.?(:[0-9]+)?([/?#]|$)", RegexOptions.IgnoreCase) ? "telegram"
                    : Regex.IsMatch(source.Url, @"^https?://([a-z0-9-]+\.)*facebook\.com\.?(:[0-9]+)?([/?#]|$)", RegexOptions.IgnoreCase) ? "facebook"
                    : Regex.IsMatch(source.Url, @"^https?://", RegexOptions.IgnoreCase) ? "website"
                    : string.Empty,
            });
}
