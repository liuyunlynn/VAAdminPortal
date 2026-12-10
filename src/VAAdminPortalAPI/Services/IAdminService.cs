using VAAdminPortalAPI.Models;

namespace VAAdminPortalAPI.Services
{
    public interface IAdminService
    {
        Task<OperationHistoryPage> GetOperationHistoryAsync(
            string tenantId, string appId, string region, string? continuationToken, CancellationToken cancellationToken);

        Task<OperationHistoryDetail> GetOperationAsync(
            string tenantId, string appId, string region, string operationId, CancellationToken cancellationToken);

        Task<AiVirtualAssistantRegistrationListModel> GetAiVirtualAssistantRegistrationsAsync(
            string tenantId,
            AiVirtualAssistantRegistrationQueryModel queryModel,
            CancellationToken cancellationToken);

        Task<AllOverviewModel> GetAllOverviewAsync(
            string tenantId,
            AiVirtualAssistantRegistrationQueryModel queryModel,
            CancellationToken cancellationToken);

        Task<AiVirtualAssistantRegistrationModel?> ApplyRegistrationActionAsync(
            string authenticationTenantId,
            RegistrationActionModel actionModel,
            CancellationToken cancellationToken);
    }
}
