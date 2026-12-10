// Types that mirror the ASP.NET Core backend models (camelCase JSON).

export type ValidationStatus = 'NotStarted' | 'Pending' | 'Passed' | 'Failed';
export type BotVerificationLevel = 'Registered' | 'Attested';
export type EntityType = 'Company' | 'Individual';
export type RegistrationDeletionStatus = 'Active' | 'All' | 'Deleted';

export interface ResponseMessage {
  code?: string | null;
  detailsDescription?: string | null;
  responseMessageType: number;
  value: string;
}

export interface ApiResponse<TModel> {
  model: TModel | null;
  hasError: boolean;
  hasWarning: boolean;
  responseMessages: ResponseMessage[];
}

export interface AdminInfo {
  id: string;
  name: string;
  email: string;
}

export interface AllOverview {
  totalRegistrationsCount: number;
  validationPassedCount: number;
  validationPendingCount: number;
  validationNotStartedCount: number;
  validationFailedCount: number;
  verifiedCount: number;
  monthlyRegistrations: MonthlyRegistrationOverview[];
}

export interface MonthlyRegistrationOverview {
  month: string;
  registrations: number;
  fullyPassed: number;
}

export interface LegalEntity {
  entityType: EntityType;
  businessName: string;
  addressLine1?: string | null;
  addressLine2?: string | null;
  city?: string | null;
  stateProvince?: string | null;
  country?: string | null;
  countryCode?: string | null;
  zipCode?: string | null;
  legalIdentifier?: string | null;
}

export interface PrimaryContact {
  name: string;
  email: string;
  phone: string;
  title: string;
}

export interface Contact {
  name: string;
  email: string;
}

export interface AiVirtualAssistantRegistration {
  id: string;
  appId: string;
  tenantId: string;
  displayName: string;
  region?: string | null;
  isDeleted: boolean;
  domain?: string | null;
  logoUrl?: string | null;
  privacyStatementUrl?: string | null;
  verification: string;
  verified: boolean;
  agreementAcceptedDateTime: string | null;
  agreementAcceptedBy: string | null;
  createdDateTime: string;
  legalEntity: LegalEntity;
  primaryContact: PrimaryContact;
  technicalContact: Contact;
  programManagerContact: Contact;
  onboardingDocUrl: string;
  validationStatus: ValidationStatus;
  validationFailureReason?: string | null;
  approvalReason?: string | null;
}

export interface RegistrationList {
  registrations: AiVirtualAssistantRegistration[];
  totalCount: number;
}

export type RegistrationAction =
  | 'ApproveRegistration'
  | 'RejectRegistration'
  | 'ApproveValidation'
  | 'ResetValidation';

export interface RegistrationActionRequest {
  registrationId: string;
  tenantId: string;
  action: RegistrationAction;
  reason: string;
}

export interface RegistrationQuery {
  pageIndex?: number;
  pageSize?: number;
  startDate?: string | null;
  endDate?: string | null;
  searchTerm?: string | null;
  validationStatus?: ValidationStatus | null;
  verification?: BotVerificationLevel | null;
  deletionStatus?: RegistrationDeletionStatus;
}

export interface OperationValidationState {
  status: string | null;
  updatedDateTime: string | null;
  failureReason: string | null;
}

export interface OperationHistoryEntry {
  id: string;
  tenantId: string | null;
  registrationId: string | null;
  appId: string | null;
  operationType: string;
  occurredDateTime: string;
  actorUserId: string | null;
  actorAppId: string | null;
  requestPath: string | null;
  resourceVersion: string | null;
  beforeValidationState: OperationValidationState | null;
  afterValidationState: OperationValidationState | null;
}

export interface OperationHistoryPage {
  value: OperationHistoryEntry[];
  hasMore: boolean;
  continuationToken: string | null;
}

export interface OperationHistoryDetail {
  id: string;
  beforeSnapshot: string | null;
  afterSnapshot: string | null;
}
