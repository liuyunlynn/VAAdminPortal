using System.Text.Json.Serialization;

namespace VAAdminPortalAPI.Models
{
    public sealed record OperationValidationState(
        string? Status,
        DateTimeOffset? UpdatedDateTime,
        string? FailureReason);

    public sealed record OperationHistoryEntry(
        string Id,
        string? TenantId,
        string? RegistrationId,
        string? AppId,
        string OperationType,
        DateTimeOffset OccurredDateTime,
        string? ActorUserId,
        string? ActorAppId,
        string? RequestPath,
        [property: JsonNumberHandling(JsonNumberHandling.WriteAsString)] ulong? ResourceVersion,
        OperationValidationState? BeforeValidationState,
        OperationValidationState? AfterValidationState);

    public sealed record OperationHistoryPage(
        IReadOnlyList<OperationHistoryEntry> Value,
        bool HasMore,
        string? ContinuationToken);

    public sealed record OperationHistoryDetail(
        string Id,
        string? BeforeSnapshot,
        string? AfterSnapshot);
}
