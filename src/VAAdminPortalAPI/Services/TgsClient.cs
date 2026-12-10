using System.Globalization;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using System.Text.Json.Serialization;
using Microsoft.AspNetCore.WebUtilities;
using Microsoft.Extensions.Options;
using VAAdminPortalAPI.Models;

namespace VAAdminPortalAPI.Services
{
    public sealed class TgsClient : ITgsClient
    {
        private static readonly JsonSerializerOptions SerializerOptions = new(JsonSerializerDefaults.Web)
        {
            PropertyNameCaseInsensitive = true,
            Converters = { new JsonStringEnumConverter() }
        };

        private readonly IHttpClientFactory httpClientFactory;
        private readonly TgsOptions options;
        private readonly ITgsAccessTokenProvider tokenProvider;

        public TgsClient(
            IHttpClientFactory httpClientFactory,
            IOptions<TgsOptions> options,
            ITgsAccessTokenProvider tokenProvider)
        {
            this.httpClientFactory = httpClientFactory;
            this.options = options.Value;
            this.tokenProvider = tokenProvider;
        }

        public async Task<IReadOnlyList<AiVirtualAssistantRegistrationModel>> GetAiVirtualAssistantsAsync(
            string tenantId,
            AiVirtualAssistantRegistrationQueryModel? queryModel,
            CancellationToken cancellationToken)
        {
            ArgumentException.ThrowIfNullOrWhiteSpace(tenantId);

            string accessToken = await tokenProvider
                .GetAccessTokenAsync(tenantId, cancellationToken)
                .ConfigureAwait(false);

            HttpClient httpClient = httpClientFactory.CreateClient(nameof(TgsClient));
            Uri baseUri = new(options.BaseUrl.TrimEnd('/') + "/");
            List<AiVirtualAssistantRegistrationModel> registrations = [];
            HashSet<string> visitedContinuationTokens = new(StringComparer.Ordinal);
            string? continuationToken = null;

            do
            {
                string relativeUri = BuildRegistrationListRelativeUri(queryModel, continuationToken);

                using HttpRequestMessage request = new(HttpMethod.Get, new Uri(baseUri, relativeUri));
                request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", accessToken);

                using HttpResponseMessage response = await httpClient
                    .SendAsync(request, HttpCompletionOption.ResponseHeadersRead, cancellationToken)
                    .ConfigureAwait(false);
                if (!response.IsSuccessStatusCode)
                {
                    string responseBody = await response.Content
                        .ReadAsStringAsync(cancellationToken)
                        .ConfigureAwait(false);
                    throw new HttpRequestException(
                        $"Teams Graph returned {(int)response.StatusCode} ({response.ReasonPhrase}). {responseBody}",
                        inner: null,
                        response.StatusCode);
                }

                TgsRegistrationPage page = await response.Content
                    .ReadFromJsonAsync<TgsRegistrationPage>(SerializerOptions, cancellationToken)
                    .ConfigureAwait(false)
                    ?? throw new JsonException("Teams Graph returned an empty registration page.");

                registrations.AddRange(page.Value);
                continuationToken = page.ContinuationToken;
                if (!string.IsNullOrEmpty(continuationToken) &&
                    !visitedContinuationTokens.Add(continuationToken))
                {
                    throw new JsonException("Teams Graph returned a repeated continuation token.");
                }
            }
            while (!string.IsNullOrEmpty(continuationToken));

            foreach (AiVirtualAssistantRegistrationModel registration in registrations)
            {
                NormalizeRegistrationFields(registration);
            }

            return registrations;
        }

        public async Task<AiVirtualAssistantRegistrationModel> UpdateValidationStatusAsync(
            string authenticationTenantId,
            string targetTenantId,
            string registrationId,
            ValidationStatus status,
            string approvalReason,
            CancellationToken cancellationToken)
        {
            ArgumentException.ThrowIfNullOrWhiteSpace(authenticationTenantId);
            ArgumentException.ThrowIfNullOrWhiteSpace(targetTenantId);
            ArgumentException.ThrowIfNullOrWhiteSpace(registrationId);
            ArgumentException.ThrowIfNullOrWhiteSpace(approvalReason);

            string accessToken = await tokenProvider
                .GetAccessTokenAsync(authenticationTenantId, cancellationToken)
                .ConfigureAwait(false);

            HttpClient httpClient = httpClientFactory.CreateClient(nameof(TgsClient));
            Uri baseUri = new(options.BaseUrl.TrimEnd('/') + "/");
            string relativeUri =
                $"v1.0/admin/tenants/{Uri.EscapeDataString(targetTenantId)}/aiVirtualAssistants/{Uri.EscapeDataString(registrationId)}/validationStatus";
            using HttpRequestMessage request = new(HttpMethod.Put, new Uri(baseUri, relativeUri));
            request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", accessToken);
            request.Content = JsonContent.Create(
                new AiVirtualAssistantAdminStatusUpdatePayload(status.ToString(), approvalReason),
                options: SerializerOptions);

            using HttpResponseMessage response = await httpClient
                .SendAsync(request, HttpCompletionOption.ResponseHeadersRead, cancellationToken)
                .ConfigureAwait(false);
            if (!response.IsSuccessStatusCode)
            {
                string responseBody = await response.Content
                    .ReadAsStringAsync(cancellationToken)
                    .ConfigureAwait(false);
                throw new HttpRequestException(
                    $"Teams Graph returned {(int)response.StatusCode} ({response.ReasonPhrase}). {responseBody}",
                    inner: null,
                    response.StatusCode);
            }

            AiVirtualAssistantRegistrationModel registration = await response.Content
                .ReadFromJsonAsync<AiVirtualAssistantRegistrationModel>(SerializerOptions, cancellationToken)
                .ConfigureAwait(false)
                ?? throw new JsonException("Teams Graph returned an empty registration.");

            NormalizeRegistrationFields(registration);
            return registration;
        }

        public async Task<OperationHistoryPage> GetOperationHistoryAsync(
            string tenantId, string appId, string region, string? continuationToken, CancellationToken cancellationToken)
        {
            string uri = $"v1.0/aiVirtualAssistants/{Uri.EscapeDataString(appId)}/operationHistory?region={Uri.EscapeDataString(region)}&$top=50";
            if (!string.IsNullOrEmpty(continuationToken))
            {
                uri += $"&$skiptoken={Uri.EscapeDataString(continuationToken)}";
            }

            TgsOperationHistoryPage page = await GetAsync<TgsOperationHistoryPage>(tenantId, uri, cancellationToken);
            if (page.Value is null)
            {
                throw new JsonException("Teams Graph returned an operation history page without entries.");
            }

            string? nextToken = null;
            if (page.HasMore)
            {
                if (!Uri.TryCreate(page.NextLink, UriKind.Absolute, out Uri? nextUri) ||
                    !QueryHelpers.ParseQuery(nextUri.Query).TryGetValue("$skiptoken", out var tokens) ||
                    tokens.Count != 1 || string.IsNullOrEmpty(tokens[0]))
                {
                    throw new JsonException("Teams Graph returned an invalid operation history continuation link.");
                }

                nextToken = tokens[0];
                if (string.Equals(nextToken, continuationToken, StringComparison.Ordinal))
                {
                    throw new JsonException("Teams Graph returned a repeated operation history continuation token.");
                }
            }

            return new OperationHistoryPage(page.Value, page.HasMore, nextToken);
        }

        public Task<OperationHistoryDetail> GetOperationAsync(
            string tenantId, string appId, string region, string operationId, CancellationToken cancellationToken)
        {
            string uri = $"v1.0/aiVirtualAssistants/{Uri.EscapeDataString(appId)}/operationHistory/{Uri.EscapeDataString(operationId)}?region={Uri.EscapeDataString(region)}";
            return GetAsync<OperationHistoryDetail>(tenantId, uri, cancellationToken);
        }

        private async Task<T> GetAsync<T>(string tenantId, string relativeUri, CancellationToken cancellationToken)
        {
            ArgumentException.ThrowIfNullOrWhiteSpace(tenantId);
            string accessToken = await tokenProvider.GetAccessTokenAsync(tenantId, cancellationToken).ConfigureAwait(false);
            HttpClient httpClient = httpClientFactory.CreateClient(nameof(TgsClient));
            Uri baseUri = new(options.BaseUrl.TrimEnd('/') + "/");
            using HttpRequestMessage request = new(HttpMethod.Get, new Uri(baseUri, relativeUri));
            request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", accessToken);
            using HttpResponseMessage response = await httpClient.SendAsync(
                request, HttpCompletionOption.ResponseHeadersRead, cancellationToken).ConfigureAwait(false);
            if (!response.IsSuccessStatusCode)
            {
                string body = await response.Content.ReadAsStringAsync(cancellationToken).ConfigureAwait(false);
                throw new HttpRequestException(
                    $"Teams Graph returned {(int)response.StatusCode} ({response.ReasonPhrase}). {body}",
                    inner: null, response.StatusCode);
            }

            return await response.Content.ReadFromJsonAsync<T>(SerializerOptions, cancellationToken).ConfigureAwait(false)
                ?? throw new JsonException("Teams Graph returned an empty response.");
        }

        private static string BuildRegistrationListRelativeUri(
            AiVirtualAssistantRegistrationQueryModel? queryModel,
            string? continuationToken)
        {
            int pageSize = queryModel?.PageSize > 0 ? queryModel.PageSize : 100;
            List<string> queryParameters = [$"$top={pageSize.ToString(CultureInfo.InvariantCulture)}"];

            if (queryModel?.DeletionStatus is RegistrationDeletionStatus.All or RegistrationDeletionStatus.Deleted)
            {
                queryParameters.Add("includeDeleted=true");
            }

            if (queryModel?.StartDate is DateTimeOffset startDate)
            {
                queryParameters.Add($"startDate={Uri.EscapeDataString(startDate.ToString("O", CultureInfo.InvariantCulture))}");
            }

            if (queryModel?.EndDate is DateTimeOffset endDate)
            {
                queryParameters.Add($"endDate={Uri.EscapeDataString(endDate.ToString("O", CultureInfo.InvariantCulture))}");
            }

            if (!string.IsNullOrWhiteSpace(queryModel?.SearchTerm))
            {
                queryParameters.Add($"searchTerm={Uri.EscapeDataString(queryModel.SearchTerm.Trim())}");
            }

            if (queryModel?.ValidationStatus is ValidationStatus validationStatus)
            {
                queryParameters.Add($"validationStatus={Uri.EscapeDataString(validationStatus.ToString())}");
            }

            string? verification = queryModel?.Verification?.Trim();
            if (!string.IsNullOrEmpty(verification) &&
                !string.Equals(verification, "All", StringComparison.OrdinalIgnoreCase))
            {
                queryParameters.Add($"verification={Uri.EscapeDataString(verification)}");
            }

            if (!string.IsNullOrEmpty(continuationToken))
            {
                queryParameters.Add($"$skiptoken={Uri.EscapeDataString(continuationToken)}");
            }

            return $"v1.0/aiVirtualAssistants/allTenants?{string.Join('&', queryParameters)}";
        }

        private sealed class TgsRegistrationPage
        {
            public List<AiVirtualAssistantRegistrationModel> Value { get; init; } = [];

            public string? ContinuationToken { get; init; }
        }

        private sealed class TgsOperationHistoryPage
        {
            [JsonRequired]
            public List<OperationHistoryEntry> Value { get; init; } = [];
            [JsonRequired]
            public bool HasMore { get; init; }
            public string? NextLink { get; init; }
        }

        private sealed record AiVirtualAssistantAdminStatusUpdatePayload(
            [property: JsonPropertyName("status")] string Status,
            [property: JsonPropertyName("approvalReason")] string ApprovalReason);

        private static void NormalizeRegistrationFields(AiVirtualAssistantRegistrationModel registration)
        {
            registration.LegalEntity ??= new LegalEntityModel();
            registration.PrimaryContact ??= new PrimaryContactModel();
            registration.TechnicalContact ??= new ContactModel();
            registration.ProgramManagerContact ??= new ContactModel();
        }
    }
}
