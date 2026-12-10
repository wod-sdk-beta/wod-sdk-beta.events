namespace WoW.Two.Sdk.Beta.Be.Events.Module.Shared;

/// <summary>Normalizes a link to an external source page that the event's reader can open.</summary>
internal static class EventSourceUrl
{
    /// <summary>Returns the trimmed HTTP(S) address, or null when it cannot be used as a source link.</summary>
    public static string? Normalize(string? value)
    {
        var url = value?.Trim();
        return url is { Length: > 0 and <= EventsConstants.MaxUrlLength }
            && Uri.TryCreate(url, UriKind.Absolute, out var uri)
            && (uri.Scheme == Uri.UriSchemeHttp || uri.Scheme == Uri.UriSchemeHttps)
            && uri.Host.Length > 0
            && uri.UserInfo.Length == 0
            ? url
            : null;
    }
}
