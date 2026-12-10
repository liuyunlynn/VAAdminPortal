using VAAdminPortalAPI.Models;

namespace VAAdminPortalAPI.Services
{
    public interface ITgsClient
    {
        Task<OperationHistoryPage> GetOperationHistoryAsync(
            string tenantId, string appId, string region, string? continuationToken, CancellationToken cancellationToken);

        Task<OperationHistoryDetail> GetOperationAsync(
            string tenantId, string appId, string region, string operationId, CancellationToken cancellationToken);

        Task<IReadOnlyList<AiVirtualAssistantRegistrationModel>> GetAiVirtualAssistantsAsync(
            string tenantId,
            AiVirtualAssistantRegistrationQueryModel? queryModel,
            CancellationToken cancellationToken);

        Task<AiVirtualAssistantRegistrationModel> UpdateValidationStatusAsync(
            string authenticationTenantId,
            string targetTenantId,
            string registrationId,
            ValidationStatus status,
            string approvalReason,
            CancellationToken cancellationToken);
    }
}
