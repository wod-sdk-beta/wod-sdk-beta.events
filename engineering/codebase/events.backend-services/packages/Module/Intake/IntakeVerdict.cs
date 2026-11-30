using System.Text.Json;

namespace WoW.Two.Sdk.Beta.Be.Events.Module.Intake;

/// <summary>Represents the verdict on one delivered record: relevant, not, or undecided.</summary>
/// <param name="Relevant">Whether the record is relevant; none when nothing decided.</param>
/// <param name="Classifier">The classifier's name, recorded as the review's actor <c>classifier:{name}</c>.</param>
/// <param name="Reason">Why, recorded as the review's reason.</param>
/// <param name="Kind">The kind the verdict assigns, such as <c>runway</c>; none leaves the mapped kind. No verdict sets
/// one since the payload classifier was removed (2026-11-30).</param>
internal sealed record IntakeVerdict(bool? Relevant, string Classifier, string Reason, string? Kind = null)
{
    /// <summary>Holds the actor prefix of an automatic review.</summary>
    public const string ClassifierActor = "classifier:";

    /// <summary>Gets the review's actor.</summary>
    public string Actor => ClassifierActor + Classifier;

    /// <summary>Gives a record's verdict: it passed the source's SCFD filter (events-integration #53).</summary>
    /// <remarks>
    ///   - SCFD delivers only what the subscription's filter or selector passed, so every record is relevant
    ///   - the payload is never read for a verdict: whether a post is relevant changes with the tags and filters the
    ///     subscribers use, so subscribers decide through their SCFD filter or selector (2026-11-30)
    /// </remarks>
    /// <param name="source">The intake source.</param>
    /// <param name="payload">The record's payload; not read.</param>
    public static IntakeVerdict Of(EventsIntakeSourceOptions source, JsonElement payload)
    {
        var filter = string.IsNullOrWhiteSpace(source.Filter) ? source.Name : source.Filter.Trim();
        return new IntakeVerdict(true, $"filter:{filter}", $"passed SCFD filter {filter}");
    }
}
