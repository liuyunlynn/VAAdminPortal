# VAAdminPortal

## Microsoft Entra Cookie/OIDC Authentication

The ASP.NET Core backend handles Microsoft sign-in through OpenID Connect and
stores the session in an encrypted HttpOnly cookie. React does not store access
tokens or request the `access_as_user` scope. The API validates the authentication
cookie, CSRF token, and email allowlist in `authorizedUsers.json`.

Configure the app registration in the Microsoft Entra admin center:

1. Under Supported account types, select **Accounts in any organizational directory**
   (Multitenant).
2. Under Authentication, add the **Web** platform and the following redirect URIs:
   - Local: `https://localhost:7199/signin-oidc`
   - Production:
     `https://vaadminportal-e0gddca4argnged8.westus3-01.azurewebsites.net/signin-oidc`
3. Add a front-channel logout URL (optional):
   `https://vaadminportal-e0gddca4argnged8.westus3-01.azurewebsites.net/signout-oidc`.
4. Under Certificates & secrets, create a client secret.
5. The previous SPA platform, SPA redirect URI, and `access_as_user` scope are no
   longer used. Remove them after confirming that no other clients depend on them.

The backend Entra configuration is in `src\VAAdminPortalAPI\appsettings.json`:

```json
{
  "AzureAd": {
    "Instance": "https://login.microsoftonline.com/",
    "TenantId": "organizations",
    "ClientId": "0a41b070-52fd-47fb-9292-5409acf66b45",
    "CallbackPath": "/signin-oidc",
    "SignedOutCallbackPath": "/signout-callback-oidc"
  }
}
```

In Azure App Service environment variables, use `client_secret` as the key and
the secret value as its value. The application injects it into `AzureAd:ClientSecret`
at startup; the secret is not stored in source code.

For local development, use environment variables or .NET User Secrets:

```powershell
dotnet user-secrets set "AzureAd:ClientSecret" "<secret>" `
  --project .\src\VAAdminPortalAPI\VAAdminPortalAPI.csproj
dotnet run --project .\src\VAAdminPortalAPI\VAAdminPortalAPI.csproj `
  --launch-profile https
```

## API Allowlist

The allowlist file is `src\VAAdminPortalAPI\authorizedUsers.json`:

```json
{
  "AuthorizedUsers": {
    "Emails": [
      "xxx",
      "xxx"
    ]
  }
}
```

Authorization performs a case-insensitive exact match against the OIDC identity's
`preferred_username`, UPN, or email claim. Administrators can rename or reassign
email addresses and UPNs, so update the allowlist whenever an account changes.
File changes are automatically reloaded while the application is running. Azure
Web App deployments overwrite the current file with the version in the deployment
package. To persist allowlist changes, update the source file and redeploy.

## Multitenant Consent

Sign-in always displays the account selection page. The backend requests only the
basic identity scopes required for OIDC sign-in, not custom API scopes. If the
target tenant prohibits users from consenting to external multitenant applications,
its administrator may still need to approve the application. This is a security
policy of the target tenant and cannot be bypassed through application code.

If the sign-in callback fails, the page displays a trace ID, and the server logs
the full OIDC exception. Search for the trace ID in the App Service **Log stream**
in the Azure portal. Common causes include setting `client_secret` to the secret
ID instead of the secret value, using an expired secret, or using a secret that
belongs to a different app registration.

## Teams Graph Data Source

The portal backend selects the authentication tenant using the signed-in identity's `tid`.
It obtains an app-only token for the Admin Portal app registration
(`0a41b070-52fd-47fb-9292-5409acf66b45`) in that tenant, then calls the existing
Teams Graph endpoint directly:

```text
GET {Tgs:BaseUrl}/v1.0/aiVirtualAssistants/allTenants?$top=100
```

In Azure, no client secret or certificate is used for TGS. The App Service
system-assigned managed identity acts as a federated identity credential (FIC) of
the Admin Portal app registration:

1. The backend requests a managed identity token for `api://AzureADTokenExchange`.
2. MSAL uses that token as the client assertion for the Admin Portal app and
   acquires `{Tgs:Audience}/.default` with the signed-in identity's tenant ID.
3. The resulting token's `appid`/`azp` is the Admin Portal app ID, not the managed
   identity ID. TGS allowlisting, app role assignment, and tenant admin consent
   therefore apply to the Admin Portal app.

Configure the FIC on the Admin Portal app registration under
**Certificates & secrets** > **Federated credentials**:

| Field | Value |
|---|---|
| Issuer | `https://login.microsoftonline.com/<app-tenant-id>/v2.0` |
| Subject | Object (principal) ID of the App Service system-assigned managed identity |
| Audience | `api://AzureADTokenExchange` |

The managed identity and the app registration must belong to the same tenant.
Disabling and re-enabling the system-assigned identity, recreating the App Service,
or adding deployment slots produces new principal IDs, and each one needs its own
FIC entry.

The default configuration targets Internal DEV:

```json
{
  "Tgs": {
    "AuthenticationMode": "ManagedIdentity",
    "BaseUrl": "https://dev.teamsgraph.teams.microsoft.net",
    "Audience": "ab3be6b7-f5df-413d-ac2d-abf1e3fd9c0b",
    "Authority": "https://login.microsoftonline.com/",
    "ClientId": "0a41b070-52fd-47fb-9292-5409acf66b45"
  }
}
```

The TGS access mode is explicitly selected through configuration:

| Setting | Local TGS | DEV TGS from local development | DEV TGS from App Service |
|---|---|---|---|
| `Tgs:AuthenticationMode` | `DevelopmentAccessToken` | `DevelopmentClientSecret` | `ManagedIdentity` |
| `Tgs:BaseUrl` | `https://localhost:8659` | `https://dev.teamsgraph.teams.microsoft.net` | `https://dev.teamsgraph.teams.microsoft.net` |
| Token source | LocalTokenGenerator | Admin Portal app client secret | Admin Portal app + system-assigned managed identity FIC |

For local TGS, port `8659` is the CallingAgentConfigurationServices HTTPS endpoint
in its service manifest and launch profile. `https://localhost` uses port `443`
and reaches the local gateway instead. If TGS returns `404` with
`Requested API is not supported. Please check the path.`, check the effective
`Tgs:BaseUrl` (including environment-variable and User Secrets overrides), the
gateway route configuration, and whether the target service has the API deployed.
Restart the portal after changing TGS settings; the singleton TGS client captures
its options when it is created.

When Agent Onboarding TGS runs locally at `https://localhost:8659`, use the
LocalTokenGenerator provided by the Teams Graph repository to generate a test
token. The Microsoft tenant does not support this local token flow. Use a test
tenant where application provisioning and consent have been completed:

```powershell
Set-Location Q:\xxx\teams-graphservice
.\Source\Tools\TokenGenerator\SetupTokenGenerator.ps1

.\Development\Microsoft.Internal.Teams.LocalTokenGenerator\tools\win-x64\LocalTokenGenerator.exe `
  --TokenContext Application `
  --TokenFormat ******
  --TenantId <test-tenant-id> `
  --ConfigFile .\Source\Tools\TokenGenerator\LocalTokenGenerator\Configs\TeamsGraphServiceLocal1P.json

$env:Tgs__DevelopmentAccessToken = '<paste the generated ******'
```

`Tgs:DevelopmentAccessToken` is effective only in the Development environment and
must not be stored in configuration files or deployment environments. Regenerate
the local token when it expires.

To call DEV TGS while running the portal locally, use the Admin Portal app client
secret to acquire an app-only token. Store the secret with .NET User Secrets and
never add it to an appsettings file:

```powershell
Set-Location .\src\VAAdminPortalAPI
dotnet user-secrets set "AzureAd:ClientSecret" "<admin-portal-client-secret>"
```

The `DevelopmentClientSecret` mode is accepted only in the Development environment.
It reuses `AzureAd:ClientSecret`, and `Tgs:ClientId` must match `AzureAd:ClientId`.
The Admin Portal service principal must be provisioned in the signed-in user's tenant
and assigned the TGS `AiVirtualAssistant.Read.AllTenants` application role. Restart the
portal after changing the assignment so MSAL acquires a token containing the new role.

`ManagedIdentity` mode requires a managed identity endpoint and therefore works
only when running in App Service. When deploying, enable the system-assigned
identity on the App Service and set:

```text
Tgs__AuthenticationMode=ManagedIdentity
Tgs__BaseUrl=https://dev.teamsgraph.teams.microsoft.net
```
The registration, app, tenant, contact, legal entity, validation status, and
validation failure reason displayed on the page come from Teams Graph. Missing
validation status defaults to `NotStarted`; the portal does not fabricate statuses.
Agreement acceptance is exposed as `agreementAcceptedDateTime` and
`agreementAcceptedBy`. Verification uses the authoritative TGS `verification`
value (`Registered` or `Attested`), not technical validation alone: `Attested`
requires passed validation and valid agreement acceptance.
The frontend displays `Attested` as `Verified`, including the Bot status filter;
filter requests continue to send the backend value `Attested`.

Registration search supports name, business, email, and App ID through the existing
`searchTerm` query parameter, which is forwarded to Teams Graph.

The registration filter defaults to **Active**. **All** includes deleted
registrations and **Deleted** shows only deleted registrations. The portal requests
all matching TGS pages before applying its deleted-only filter and pagination.

The header's operation-history button opens a search by application ID and region.
The history button in a registration's details fills both values automatically.
History is regional; search each relevant region separately. Mutation records can
open a side-by-side, formatted JSON snapshot comparison. Use the previous and
next controls to navigate history pages; the total number of pages is not known
in advance. Snapshot strings may
contain contact and other sensitive registration information. TGS continuation
tokens are passed through the portal; its returned URL is never followed.

Run the frontend snapshot comparison tests with Node.js 22.18 or later:

```powershell
Set-Location .\src\VAAdminPortalAPI\ClientApp
npm test
```

Validation approval calls the admin endpoint using the registration's tenant ID:

```text
PUT {Tgs:BaseUrl}/v1.0/admin/tenants/{tenantId}/aiVirtualAssistants/{registrationId}/validationStatus
Content-Type: application/json

"Passed"
```

The body is a raw JSON string, not an object. Authentication still uses the
signed-in tenant. The portal action body includes `registrationId`, `tenantId`,
`action`, and a required `reason`. Other actions remain mock-backed; they update
validation only and recompute mock verification from validation and agreement
acceptance. Legal review statuses and NDA numbers are no longer part of the model.
