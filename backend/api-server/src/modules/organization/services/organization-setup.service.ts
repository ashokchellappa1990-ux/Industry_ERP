import { randomUUID } from 'node:crypto';
import { withTransaction } from '../../../core/database/transaction/transaction-manager';
import { isUniqueViolation } from '../../../core/database/pg-error.util';
import { authorizationService } from '../../../core/authorization/authorization.service';
import type { ActionCode } from '../../../core/authorization/permission.types';
import { ConflictError, ForbiddenError, NotFoundError, ValidationError } from '../../../core/exceptions/app-error';
import { checkIndianTaxId, normalizeIndianTaxId } from '../../../core/validators/indian-tax-id.validator';
import type { BranchService } from '../../branch/services/branch.service';
import type { CommonMaster } from '../../platform/models/common-master.model';
import type { PlatformSettingsService } from '../../platform/services/platform-settings.service';
import type { OrganizationContact } from '../models/organization-contact.model';
import type { OrganizationHierarchy, OrganizationListItem, OrganizationSummary } from '../models/organization.model';
import { organizationAddressRepository } from '../repositories/implementations/postgres-organization-address.repository';
import { organizationContactRepository } from '../repositories/implementations/postgres-organization-contact.repository';
import { organizationTaxRegistrationRepository } from '../repositories/implementations/postgres-organization-tax-registration.repository';
import { PostgresMembershipRepository } from '../repositories/implementations/postgres-membership.repository';
import { PostgresOrganizationAddressRepository } from '../repositories/implementations/postgres-organization-address.repository';
import { PostgresOrganizationContactRepository } from '../repositories/implementations/postgres-organization-contact.repository';
import { PostgresOrganizationRepository } from '../repositories/implementations/postgres-organization.repository';
import { PostgresOrganizationTaxRegistrationRepository } from '../repositories/implementations/postgres-organization-tax-registration.repository';
import { PostgresTenantRepository } from '../repositories/implementations/postgres-tenant.repository';
import type { OrganizationRepository } from '../repositories/interfaces/organization.repository';
import type { RoleRepository } from '../repositories/interfaces/role.repository';
import type { TenantRepository } from '../repositories/interfaces/tenant.repository';
import type {
  AddressView,
  ContactView,
  CreateOrganizationInput,
  CreateTaxRegistrationInput,
  OrganizationEditDetail,
  OrganizationViewDetail,
  TaxRegistrationView,
  UpdateOrganizationInput,
} from '../types/organization.types';

const ADMIN_ROLE_CODE = 'ADMIN';

const MASTER_TYPES = {
  ORGANIZATION_TYPE: 'ORGANIZATION_TYPE',
  INDUSTRY_TYPE: 'INDUSTRY_TYPE',
  CURRENCY: 'CURRENCY',
  TIME_ZONE: 'TIME_ZONE',
  DATE_FORMAT: 'DATE_FORMAT',
  NUMBER_FORMAT: 'NUMBER_FORMAT',
  LANGUAGE: 'LANGUAGE',
  TAX_TYPE: 'TAX_TYPE',
  TAX_REGISTRATION_STATUS: 'TAX_REGISTRATION_STATUS',
  ADDRESS_TYPE: 'ADDRESS_TYPE',
  STATE: 'STATE',
  ENTITY_NATURE: 'ENTITY_NATURE',
  GST_STATE_CODE: 'GST_STATE_CODE',
} as const;

interface TaxTypeMetadata {
  fieldLabel?: string;
  minLength?: number;
  maxLength?: number;
  registrationRequired?: boolean;
  expiryDateApplicable?: boolean;
}

interface EntityNatureMetadata {
  panHolderCode?: string;
}

const MAX_TENANT_CODE_ATTEMPTS = 5;

export class OrganizationSetupService {
  constructor(
    private readonly organizationRepository: OrganizationRepository,
    private readonly platformSettingsService: PlatformSettingsService,
    private readonly roleRepository: RoleRepository,
    private readonly tenantRepository: TenantRepository,
    private readonly branchService: BranchService,
  ) {}

  async getCurrentOrganization(userId: string): Promise<OrganizationSummary | null> {
    return this.organizationRepository.findSummaryByUserId(userId);
  }

  async listOrganizations(userId: string): Promise<OrganizationListItem[]> {
    return this.organizationRepository.findAllByUserId(userId);
  }

  // Backs the read-only Organization Hierarchy page: the tenant (account) the user belongs to,
  // every organization under it, and each organization's branches - composed from the
  // organization module's own data plus the branch module's own listBranches service method
  // (never its repository directly), so tenant isolation and branch-list scoping rules are
  // enforced in exactly one place each.
  async getHierarchy(userId: string): Promise<OrganizationHierarchy> {
    const [tenant, organizations] = await Promise.all([
      this.tenantRepository.findForUser(userId),
      this.organizationRepository.findAllByUserId(userId),
    ]);

    const organizationsWithBranches = await Promise.all(
      organizations.map(async (organization) => {
        const branchResult = await this.branchService.listBranches(userId, {
          filters: { organizationId: organization.id },
          sortColumn: 'branchName',
          sortDirection: 'asc',
          page: 1,
          pageSize: 200,
        });

        return {
          ...organization,
          branches: branchResult.items.map((branch) => ({
            id: branch.id,
            branchCode: branch.branchCode,
            branchName: branch.branchName,
            branchEntityTypeName: branch.branchEntityTypeName,
            isPrimaryBranch: branch.isPrimaryBranch,
            branchStatus: branch.branchStatus,
          })),
        };
      }),
    );

    return { tenant, organizations: organizationsWithBranches };
  }

  async createOrganization(userId: string, input: CreateOrganizationInput): Promise<{ item: OrganizationSummary; warnings: string[] }> {
    const existing = await this.organizationRepository.findSummaryByUserId(userId);
    if (existing) {
      throw new ConflictError('An organization has already been set up for your account');
    }

    const warnings = await this.validateInput(input);

    const adminRole = await this.roleRepository.findByCode(ADMIN_ROLE_CODE);
    if (!adminRole) {
      throw new Error(`Role '${ADMIN_ROLE_CODE}' is missing - it should have been seeded by migration 018`);
    }

    const tenantName = input.organizationName;

    const organizationId = await this.createInTransaction(userId, input, tenantName, adminRole.id);

    // Future milestone: send a notification email once the organization is created.
    // No mail provider is configured yet - this is intentionally left as a no-op hook so the
    // transaction/service boundary does not need to change when that milestone is built.
    await this.notifyOrganizationCreated(organizationId);

    const summary = await this.organizationRepository.findSummaryByUserId(userId);
    if (!summary) {
      throw new Error('Organization was created but could not be re-read immediately afterwards');
    }
    return { item: summary, warnings };
  }

  private async requirePermission(userId: string, organizationId: string, action: ActionCode): Promise<void> {
    if (!(await authorizationService.hasPermission(userId, organizationId, 'ORGANIZATION', action))) {
      throw new ForbiddenError();
    }
  }

  // A fallback label (the raw id/code) is used instead of throwing when a master record can no
  // longer be resolved - this is a read-only view of already-saved data, and a master going
  // inactive later should never make past organization data un-viewable.
  private async resolveMasterName(id: string, masterType: string): Promise<string> {
    try {
      const master = await this.platformSettingsService.requireMasterById(id, masterType, 'id');
      return master.masterName;
    } catch {
      return id;
    }
  }

  private async resolveMasterNameByCode(masterType: string, code: string): Promise<string> {
    try {
      const master = await this.platformSettingsService.requireMasterByCode(masterType, code, 'code');
      return master.masterName;
    } catch {
      return code;
    }
  }

  private async resolveCountryName(countryCode: string): Promise<string> {
    try {
      const country = await this.platformSettingsService.requireCountry(countryCode, 'countryCode');
      return country.name;
    } catch {
      return countryCode;
    }
  }

  async getOrganizationForView(userId: string): Promise<OrganizationViewDetail | null> {
    const organization = await this.organizationRepository.findByUserId(userId);
    if (!organization) return null;
    await this.requirePermission(userId, organization.id, 'VIEW');

    const [taxRegistrations, addresses, contacts] = await Promise.all([
      organizationTaxRegistrationRepository.findAllByOrganizationId(organization.id),
      organizationAddressRepository.findAllByOrganizationId(organization.id),
      organizationContactRepository.findAllByOrganizationId(organization.id),
    ]);

    const [organizationTypeName, industryTypeName, entityNatureName, countryName, baseCurrencyName, timezoneName, dateFormatName, numberFormatName, languageName] =
      await Promise.all([
        this.resolveMasterName(organization.organizationTypeId, MASTER_TYPES.ORGANIZATION_TYPE),
        this.resolveMasterName(organization.industryTypeId, MASTER_TYPES.INDUSTRY_TYPE),
        organization.entityNatureId ? this.resolveMasterName(organization.entityNatureId, MASTER_TYPES.ENTITY_NATURE) : Promise.resolve(null),
        this.resolveCountryName(organization.countryCode),
        this.resolveMasterNameByCode(MASTER_TYPES.CURRENCY, organization.baseCurrencyCode),
        this.resolveMasterNameByCode(MASTER_TYPES.TIME_ZONE, organization.timezone),
        this.resolveMasterNameByCode(MASTER_TYPES.DATE_FORMAT, organization.dateFormat),
        this.resolveMasterNameByCode(MASTER_TYPES.NUMBER_FORMAT, organization.numberFormat),
        this.resolveMasterNameByCode(MASTER_TYPES.LANGUAGE, organization.languageCode),
      ]);

    const taxRegistrationViews: TaxRegistrationView[] = await Promise.all(
      taxRegistrations.map(async (tax) => ({
        taxTypeName: await this.resolveMasterName(tax.taxTypeId, MASTER_TYPES.TAX_TYPE),
        registrationNumber: tax.registrationNumber,
        registrationStatusName: await this.resolveMasterName(tax.registrationStatusId, MASTER_TYPES.TAX_REGISTRATION_STATUS),
        effectiveDate: tax.effectiveDate,
        expiryDate: tax.expiryDate,
      })),
    );

    const addressViews: AddressView[] = await Promise.all(
      addresses.map(async (address) => ({
        addressTypeName: await this.resolveMasterName(address.addressTypeId, MASTER_TYPES.ADDRESS_TYPE),
        addressLine1: address.addressLine1,
        addressLine2: address.addressLine2,
        countryName: await this.resolveCountryName(address.countryCode),
        stateName: await this.resolveMasterName(address.stateId, MASTER_TYPES.STATE),
        city: address.city,
        postalCode: address.postalCode,
        landmark: address.landmark,
        isPrimary: address.isPrimary,
      })),
    );

    const primaryContact = this.requirePrimaryContact(contacts, organization.id);

    const additionalContactViews: ContactView[] = contacts
      .filter((contact) => !contact.isPrimary)
      .map((contact) => ({
        contactPerson: contact.contactPerson,
        email: contact.email,
        mobileNumber: contact.mobileNumber,
      }));

    return {
      id: organization.id,
      organizationCode: organization.organizationCode,
      organizationName: organization.organizationName,
      displayName: organization.displayName,
      businessDescription: organization.businessDescription,
      website: organization.website,
      organizationTypeName,
      industryTypeName,
      entityNatureName,
      countryName,
      baseCurrencyName,
      timezoneName,
      dateFormatName,
      numberFormatName,
      languageName,
      primaryContactPerson: primaryContact.contactPerson,
      businessEmail: primaryContact.email ?? '',
      mobileNumber: primaryContact.mobileNumber,
      alternateContactNumber: primaryContact.alternateMobileNumber,
      organizationStatus: organization.organizationStatus,
      createdAt: organization.createdAt,
      hasLogo: organization.logoFileName !== null,
      taxRegistrations: taxRegistrationViews,
      addresses: addressViews,
      additionalContacts: additionalContactViews,
    };
  }

  // Every organization always has exactly one primary contact row, created in the same
  // transaction as the organization itself - its absence means the data is corrupted, not that the
  // caller supplied bad input, so this throws a plain Error rather than a user-facing one.
  private requirePrimaryContact(contacts: OrganizationContact[], organizationId: string): OrganizationContact {
    const primaryContact = contacts.find((contact) => contact.isPrimary);
    if (!primaryContact) {
      throw new Error(`Organization ${organizationId} has no primary contact record`);
    }
    return primaryContact;
  }

  async getOrganizationForEdit(userId: string): Promise<OrganizationEditDetail | null> {
    const organization = await this.organizationRepository.findByUserId(userId);
    if (!organization) return null;
    await this.requirePermission(userId, organization.id, 'VIEW');

    const [taxRegistrations, addresses, contacts] = await Promise.all([
      organizationTaxRegistrationRepository.findAllByOrganizationId(organization.id),
      organizationAddressRepository.findAllByOrganizationId(organization.id),
      organizationContactRepository.findAllByOrganizationId(organization.id),
    ]);

    const primaryContact = this.requirePrimaryContact(contacts, organization.id);

    return {
      id: organization.id,
      organizationName: organization.organizationName,
      displayName: organization.displayName ?? undefined,
      organizationCode: organization.organizationCode,
      organizationTypeId: organization.organizationTypeId,
      industryTypeId: organization.industryTypeId,
      entityNatureId: organization.entityNatureId ?? undefined,
      businessDescription: organization.businessDescription ?? undefined,
      website: organization.website ?? undefined,
      countryCode: organization.countryCode,
      baseCurrencyCode: organization.baseCurrencyCode,
      timezone: organization.timezone,
      dateFormat: organization.dateFormat,
      numberFormat: organization.numberFormat,
      languageCode: organization.languageCode,
      taxRegistrations: taxRegistrations.map((tax) => ({
        taxTypeId: tax.taxTypeId,
        registrationNumber: tax.registrationNumber ?? undefined,
        registrationStatusId: tax.registrationStatusId,
        effectiveDate: tax.effectiveDate ?? undefined,
        expiryDate: tax.expiryDate ?? undefined,
      })),
      primaryContactPerson: primaryContact.contactPerson,
      businessEmail: primaryContact.email ?? '',
      mobileNumber: primaryContact.mobileNumber,
      alternateContactNumber: primaryContact.alternateMobileNumber ?? undefined,
      addresses: addresses.map((address) => ({
        addressTypeId: address.addressTypeId,
        addressLine1: address.addressLine1,
        addressLine2: address.addressLine2 ?? undefined,
        countryCode: address.countryCode,
        stateId: address.stateId,
        city: address.city,
        postalCode: address.postalCode,
        landmark: address.landmark ?? undefined,
      })),
      additionalContacts: contacts
        .filter((contact) => !contact.isPrimary)
        .map((contact) => ({
          contactPerson: contact.contactPerson,
          email: contact.email ?? undefined,
          mobileNumber: contact.mobileNumber,
        })),
      hasLogo: organization.logoFileName !== null,
      organizationStatus: organization.organizationStatus,
    };
  }

  async updateOrganization(userId: string, input: UpdateOrganizationInput): Promise<{ item: OrganizationSummary; warnings: string[] }> {
    const existing = await this.organizationRepository.findByUserId(userId);
    if (!existing) {
      throw new NotFoundError('No organization has been set up for this account yet');
    }
    await this.requirePermission(userId, existing.id, 'EDIT');

    const warnings = await this.validateInput(input);

    // An omitted status leaves the current one untouched, rather than silently reactivating an
    // organization an admin had deliberately deactivated.
    const resolvedInput: UpdateOrganizationInput = {
      ...input,
      organizationStatus: input.organizationStatus ?? existing.organizationStatus,
    };

    try {
      await this.updateInTransaction(existing.id, resolvedInput);
    } catch (error) {
      if (isUniqueViolation(error) && error.constraint === 'uq_organizations_tenant_code') {
        throw new ConflictError('An organization code already exists for your account', [
          { field: 'organizationCode', message: 'This organization code is already in use' },
        ]);
      }
      throw error;
    }

    const summary = await this.organizationRepository.findSummaryByUserId(userId);
    if (!summary) {
      throw new Error('Organization was updated but could not be re-read immediately afterwards');
    }
    return { item: summary, warnings };
  }

  private async updateInTransaction(organizationId: string, input: UpdateOrganizationInput): Promise<void> {
    await withTransaction(async (db) => {
      const txOrganizationRepository = new PostgresOrganizationRepository(db);
      const txTaxRegistrationRepository = new PostgresOrganizationTaxRegistrationRepository(db);
      const txAddressRepository = new PostgresOrganizationAddressRepository(db);
      const txContactRepository = new PostgresOrganizationContactRepository(db);

      await txOrganizationRepository.update(organizationId, input);

      // Replace-all semantics for the child collections, matching the arrays the form submits -
      // simplest correct behaviour, consistent with how these are created in one shot.
      await txTaxRegistrationRepository.deleteAllByOrganizationId(organizationId);
      for (const taxRegistration of input.taxRegistrations) {
        await txTaxRegistrationRepository.create(organizationId, taxRegistration);
      }

      await txAddressRepository.deleteAllByOrganizationId(organizationId);
      for (let index = 0; index < input.addresses.length; index += 1) {
        await txAddressRepository.create(organizationId, input.addresses[index], index === 0);
      }

      await txContactRepository.deleteAllByOrganizationId(organizationId);
      await txContactRepository.create(
        organizationId,
        {
          contactPerson: input.primaryContactPerson,
          email: input.businessEmail,
          mobileNumber: input.mobileNumber,
          alternateMobileNumber: input.alternateContactNumber,
        },
        true,
      );
      for (const contact of input.additionalContacts) {
        await txContactRepository.create(organizationId, contact, false);
      }
    });
  }

  private async createInTransaction(userId: string, input: CreateOrganizationInput, tenantName: string, adminRoleId: string): Promise<string> {
    let lastError: unknown;

    for (let attempt = 0; attempt < MAX_TENANT_CODE_ATTEMPTS; attempt += 1) {
      const tenantCode = attempt === 0 ? input.organizationCode : `${input.organizationCode}-${randomUUID().slice(0, 6).toUpperCase()}`;

      try {
        return await withTransaction(async (db) => {
          const txTenantRepository = new PostgresTenantRepository(db);
          const txOrganizationRepository = new PostgresOrganizationRepository(db);
          const txTaxRegistrationRepository = new PostgresOrganizationTaxRegistrationRepository(db);
          const txAddressRepository = new PostgresOrganizationAddressRepository(db);
          const txContactRepository = new PostgresOrganizationContactRepository(db);
          const txMembershipRepository = new PostgresMembershipRepository(db);

          const tenant = await txTenantRepository.create(tenantCode, tenantName);
          const organization = await txOrganizationRepository.create(tenant.id, input);

          for (const taxRegistration of input.taxRegistrations) {
            await txTaxRegistrationRepository.create(organization.id, taxRegistration);
          }

          for (let index = 0; index < input.addresses.length; index += 1) {
            await txAddressRepository.create(organization.id, input.addresses[index], index === 0);
          }

          await txContactRepository.create(
            organization.id,
            {
              contactPerson: input.primaryContactPerson,
              email: input.businessEmail,
              mobileNumber: input.mobileNumber,
              alternateMobileNumber: input.alternateContactNumber,
            },
            true,
          );
          for (const contact of input.additionalContacts) {
            await txContactRepository.create(organization.id, contact, false);
          }

          await txMembershipRepository.createTenantMembership(userId, tenant.id);
          await txMembershipRepository.createOrganizationMembership(userId, organization.id, adminRoleId, null);

          return organization.id;
        });
      } catch (error) {
        lastError = error;
        if (isUniqueViolation(error) && error.constraint === 'uq_tenants_tenant_code') {
          continue;
        }
        throw error;
      }
    }

    throw lastError;
  }

  private async notifyOrganizationCreated(_organizationId: string): Promise<void> {
    return Promise.resolve();
  }

  /** Returns non-blocking warnings (currently just a PAN-holder-category vs Nature-of-Entity
   * mismatch) discovered while validating - anything that should stop the save throws instead. */
  private async validateInput(input: CreateOrganizationInput): Promise<string[]> {
    await this.platformSettingsService.requireMasterById(input.organizationTypeId, MASTER_TYPES.ORGANIZATION_TYPE, 'organizationTypeId');
    await this.platformSettingsService.requireMasterById(input.industryTypeId, MASTER_TYPES.INDUSTRY_TYPE, 'industryTypeId');

    let entityNature: CommonMaster | null = null;
    if (input.entityNatureId) {
      entityNature = await this.platformSettingsService.requireMasterById(input.entityNatureId, MASTER_TYPES.ENTITY_NATURE, 'entityNatureId');
    }

    await this.platformSettingsService.requireCountry(input.countryCode, 'countryCode');
    await this.platformSettingsService.requireMasterByCode(MASTER_TYPES.CURRENCY, input.baseCurrencyCode, 'baseCurrencyCode');
    await this.platformSettingsService.requireMasterByCode(MASTER_TYPES.TIME_ZONE, input.timezone, 'timezone');
    await this.platformSettingsService.requireMasterByCode(MASTER_TYPES.DATE_FORMAT, input.dateFormat, 'dateFormat');
    await this.platformSettingsService.requireMasterByCode(MASTER_TYPES.NUMBER_FORMAT, input.numberFormat, 'numberFormat');
    await this.platformSettingsService.requireMasterByCode(MASTER_TYPES.LANGUAGE, input.languageCode, 'languageCode');

    // Resolved up front (rather than one at a time inside the loop below) so a GSTIN entry can be
    // cross-checked against this same submission's own PAN entry, whichever order they were
    // submitted in.
    const seenTaxTypeIds = new Set<string>();
    const resolvedTaxTypes: CommonMaster[] = [];
    for (let index = 0; index < input.taxRegistrations.length; index += 1) {
      const taxRegistration = input.taxRegistrations[index];
      if (seenTaxTypeIds.has(taxRegistration.taxTypeId)) {
        throw new ValidationError([{ field: `taxRegistrations.${index}.taxTypeId`, message: 'Each tax type may only be registered once' }]);
      }
      seenTaxTypeIds.add(taxRegistration.taxTypeId);
      resolvedTaxTypes.push(
        await this.platformSettingsService.requireMasterById(taxRegistration.taxTypeId, MASTER_TYPES.TAX_TYPE, `taxRegistrations.${index}.taxTypeId`),
      );
    }

    const panEntryIndex = resolvedTaxTypes.findIndex((taxType) => taxType.masterCode === 'IN-PAN');
    const siblingPan =
      panEntryIndex !== -1 && input.taxRegistrations[panEntryIndex].registrationNumber
        ? normalizeIndianTaxId(input.taxRegistrations[panEntryIndex].registrationNumber!)
        : null;

    const needsGstStateCodes = resolvedTaxTypes.some((taxType) => taxType.masterCode === 'IN-GST');
    const gstStateCodes = needsGstStateCodes
      ? new Set((await this.platformSettingsService.getMasters(MASTER_TYPES.GST_STATE_CODE, undefined, 'IN')).map((master) => master.masterCode))
      : new Set<string>();

    const warnings: string[] = [];
    for (let index = 0; index < input.taxRegistrations.length; index += 1) {
      const panHolderCategoryCode = await this.validateTaxRegistration(
        resolvedTaxTypes[index],
        input.taxRegistrations[index],
        index,
        { siblingPan, gstStateCodes },
      );

      if (panHolderCategoryCode && entityNature) {
        const expectedCode = (entityNature.metadata as EntityNatureMetadata | null)?.panHolderCode;
        if (expectedCode && expectedCode !== panHolderCategoryCode) {
          warnings.push(
            `The PAN's holder category does not match the declared Nature of Entity (${entityNature.masterName}). Please double-check both before relying on this record.`,
          );
        }
      }
    }

    for (let index = 0; index < input.addresses.length; index += 1) {
      const address = input.addresses[index];
      await this.platformSettingsService.requireMasterById(address.addressTypeId, MASTER_TYPES.ADDRESS_TYPE, `addresses.${index}.addressTypeId`);
      await this.platformSettingsService.requireCountry(address.countryCode, `addresses.${index}.countryCode`);

      const state = await this.platformSettingsService.requireMasterById(address.stateId, MASTER_TYPES.STATE, `addresses.${index}.stateId`);
      if (state.countryCode !== address.countryCode) {
        throw new ValidationError([{ field: `addresses.${index}.stateId`, message: 'Selected state does not belong to the selected country' }]);
      }
    }

    return warnings;
  }

  /** Returns the PAN holder-category code when this entry is a structurally valid IN-PAN
   * registration, for the caller to cross-check against the declared Nature of Entity - null in
   * every other case. Unlike the other three modules, there is no duplicate-PAN-within-organization
   * check here: an organization is the top-level unit in this schema (it has no parent
   * organization to scope a duplicate check within), and this milestone only ever creates one
   * organization per account. */
  private async validateTaxRegistration(
    taxType: CommonMaster,
    taxRegistration: CreateTaxRegistrationInput,
    index: number,
    context: { siblingPan: string | null; gstStateCodes: ReadonlySet<string> },
  ): Promise<string | null> {
    await this.platformSettingsService.requireMasterById(
      taxRegistration.registrationStatusId,
      MASTER_TYPES.TAX_REGISTRATION_STATUS,
      `taxRegistrations.${index}.registrationStatusId`,
    );

    const metadata = (taxType.metadata ?? {}) as TaxTypeMetadata;
    const label = metadata.fieldLabel ?? taxType.masterName;
    const field = `taxRegistrations.${index}.registrationNumber`;

    if (metadata.registrationRequired && !taxRegistration.registrationNumber) {
      throw new ValidationError([{ field, message: `${label} is required for this tax type` }]);
    }

    if (!metadata.expiryDateApplicable && taxRegistration.expiryDate) {
      throw new ValidationError([{ field: `taxRegistrations.${index}.expiryDate`, message: `${label} does not support an expiry date` }]);
    }

    if (!taxRegistration.registrationNumber) {
      return null;
    }

    const length = taxRegistration.registrationNumber.length;
    if (metadata.minLength && length < metadata.minLength) {
      throw new ValidationError([{ field, message: `${label} must be at least ${metadata.minLength} characters long` }]);
    }
    if (metadata.maxLength && length > metadata.maxLength) {
      throw new ValidationError([{ field, message: `${label} must be at most ${metadata.maxLength} characters long` }]);
    }

    // Defense in depth: the Zod layer already trims+uppercases registrationNumber, but the
    // service layer re-normalizes rather than trusting that - it is the authoritative check.
    const value = normalizeIndianTaxId(taxRegistration.registrationNumber);
    const { errors, panHolderCategoryCode } = checkIndianTaxId({
      masterCode: taxType.masterCode,
      label,
      value,
      field,
      siblingPan: context.siblingPan,
      validGstStateCodes: context.gstStateCodes,
    });
    if (errors.length > 0) {
      throw new ValidationError(errors);
    }

    return panHolderCategoryCode;
  }
}
