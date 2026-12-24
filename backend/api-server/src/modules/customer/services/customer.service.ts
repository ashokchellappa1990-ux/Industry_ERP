import { withTransaction } from '../../../core/database/transaction/transaction-manager';
import { isUniqueViolation } from '../../../core/database/pg-error.util';
import { authorizationService } from '../../../core/authorization/authorization.service';
import type { ActionCode } from '../../../core/authorization/permission.types';
import { ConflictError, ForbiddenError, NotFoundError, ValidationError } from '../../../core/exceptions/app-error';
import { checkIndianTaxId, normalizeIndianTaxId } from '../../../core/validators/indian-tax-id.validator';
import type { CommonMaster } from '../../platform/models/common-master.model';
import type { PlatformSettingsService } from '../../platform/services/platform-settings.service';
import type { CustomerListItem, CustomerListQuery, CustomerListResult, CustomerStatus, CustomerSummaryCounts } from '../models/customer.model';
import { PostgresCustomerBankAccountRepository, customerBankAccountRepository } from '../repositories/implementations/postgres-customer-bank-account.repository';
import { PostgresCustomerAddressRepository, customerAddressRepository } from '../repositories/implementations/postgres-customer-address.repository';
import { PostgresCustomerContactRepository, customerContactRepository } from '../repositories/implementations/postgres-customer-contact.repository';
import { PostgresCustomerRepository } from '../repositories/implementations/postgres-customer.repository';
import { PostgresCustomerTaxRegistrationRepository, customerTaxRegistrationRepository } from '../repositories/implementations/postgres-customer-tax-registration.repository';
import type { AccessibleBranch, CustomerRepository } from '../repositories/interfaces/customer.repository';
import type {
  BankAccountView,
  CreateCustomerInput,
  CreateCustomerTaxRegistrationInput,
  CustomerAddressView,
  CustomerContactView,
  CustomerEditDetail,
  CustomerTaxRegistrationView,
  CustomerViewDetail,
  UpdateCustomerInput,
} from '../types/customer.types';

const MASTER_TYPES = {
  CUSTOMER_TYPE: 'CUSTOMER_TYPE',
  STATE: 'STATE',
  TAX_TYPE: 'TAX_TYPE',
  PAYMENT_TERMS: 'PAYMENT_TERMS',
  ACCOUNT_TYPE: 'ACCOUNT_TYPE',
  ACCOUNT_PURPOSE: 'ACCOUNT_PURPOSE',
  CURRENCY: 'CURRENCY',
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

export class CustomerService {
  constructor(
    private readonly customerRepository: CustomerRepository,
    private readonly platformSettingsService: PlatformSettingsService,
  ) {}

  async listCustomers(userId: string, query: CustomerListQuery): Promise<CustomerListResult> {
    await this.requireAnyViewPermission(userId);
    return this.customerRepository.list(userId, query);
  }

  async getSummaryCounts(userId: string): Promise<CustomerSummaryCounts> {
    await this.requireAnyViewPermission(userId);
    return this.customerRepository.summaryCounts(userId);
  }

  async createCustomer(userId: string, input: CreateCustomerInput): Promise<{ item: CustomerListItem; warnings: string[] }> {
    const organization = await this.requireAccessibleActiveOrganization(input.organizationId, userId, 'organizationId');
    await this.requirePermission(userId, organization.id, 'CREATE');
    if (input.branchId) {
      await this.requireValidBranch(input.branchId, organization.id, 'branchId');
    }
    const warnings = await this.validateInput(input, null);

    try {
      const customerId = await withTransaction(async (db) => {
        const txCustomerRepository = new PostgresCustomerRepository(db);
        const txAddressRepository = new PostgresCustomerAddressRepository(db);
        const txContactRepository = new PostgresCustomerContactRepository(db);
        const txTaxRegistrationRepository = new PostgresCustomerTaxRegistrationRepository(db);
        const txBankAccountRepository = new PostgresCustomerBankAccountRepository(db);

        const customer = await txCustomerRepository.create(input, userId);

        for (let index = 0; index < input.addresses.length; index += 1) {
          await txAddressRepository.create(customer.id, input.addresses[index], index === 0);
        }

        for (let index = 0; index < input.contacts.length; index += 1) {
          await txContactRepository.create(customer.id, input.contacts[index], index === 0);
        }

        for (const taxRegistration of input.taxRegistrations) {
          await txTaxRegistrationRepository.create(customer.id, taxRegistration);
        }

        for (const bankAccount of input.bankAccounts) {
          await txBankAccountRepository.create(customer.id, bankAccount);
        }

        return customer.id;
      });

      const created = await this.customerRepository.findListItemById(customerId);
      if (!created) {
        throw new Error('Customer was created but could not be re-read immediately afterwards');
      }
      return { item: created, warnings };
    } catch (error) {
      this.rethrowAsConflictIfCustomerCodeTaken(error);
      throw error;
    }
  }

  async updateCustomer(customerId: string, userId: string, input: UpdateCustomerInput): Promise<{ item: CustomerListItem; warnings: string[] }> {
    const existing = await this.customerRepository.findByIdForUser(customerId, userId);
    if (!existing) {
      throw new NotFoundError('Customer not found');
    }

    const organization = await this.requireAccessibleActiveOrganization(input.organizationId, userId, 'organizationId');
    await this.requirePermission(userId, organization.id, 'EDIT');
    if (input.branchId) {
      await this.requireValidBranch(input.branchId, organization.id, 'branchId');
    }
    const warnings = await this.validateInput(input, customerId);

    const resolvedStatus: CustomerStatus = input.customerStatus ?? existing.customerStatus;
    if (resolvedStatus === 'active' && organization.organizationStatus !== 'active') {
      throw new ValidationError([{ field: 'customerStatus', message: 'The parent organization is inactive and cannot have an active customer' }]);
    }

    try {
      await withTransaction(async (db) => {
        const txCustomerRepository = new PostgresCustomerRepository(db);
        const txAddressRepository = new PostgresCustomerAddressRepository(db);
        const txContactRepository = new PostgresCustomerContactRepository(db);
        const txTaxRegistrationRepository = new PostgresCustomerTaxRegistrationRepository(db);
        const txBankAccountRepository = new PostgresCustomerBankAccountRepository(db);

        await txCustomerRepository.update(customerId, { ...input, customerStatus: resolvedStatus }, userId);

        // Replace-all semantics for the child collections, matching the arrays the form submits -
        // simplest correct behaviour, consistent with how these are created in one shot.
        await txAddressRepository.deleteAllByCustomerId(customerId);
        for (let index = 0; index < input.addresses.length; index += 1) {
          await txAddressRepository.create(customerId, input.addresses[index], index === 0);
        }

        await txContactRepository.deleteAllByCustomerId(customerId);
        for (let index = 0; index < input.contacts.length; index += 1) {
          await txContactRepository.create(customerId, input.contacts[index], index === 0);
        }

        await txTaxRegistrationRepository.deleteAllByCustomerId(customerId);
        for (const taxRegistration of input.taxRegistrations) {
          await txTaxRegistrationRepository.create(customerId, taxRegistration);
        }

        await txBankAccountRepository.deleteAllByCustomerId(customerId);
        for (const bankAccount of input.bankAccounts) {
          await txBankAccountRepository.create(customerId, bankAccount);
        }
      });
    } catch (error) {
      this.rethrowAsConflictIfCustomerCodeTaken(error);
      throw error;
    }

    const updated = await this.customerRepository.findListItemById(customerId);
    if (!updated) {
      throw new Error('Customer was updated but could not be re-read immediately afterwards');
    }
    return { item: updated, warnings };
  }

  async updateCustomerStatus(customerId: string, userId: string, status: CustomerStatus): Promise<CustomerListItem> {
    const existing = await this.customerRepository.findByIdForUser(customerId, userId);
    if (!existing) {
      throw new NotFoundError('Customer not found');
    }

    const organization = await this.requireAccessibleOrganization(existing.organizationId, userId);
    await this.requirePermission(userId, organization.id, 'STATUS_TOGGLE');
    if (status === 'active' && organization.organizationStatus !== 'active') {
      throw new ValidationError([{ field: 'customerStatus', message: 'The parent organization is inactive and cannot have an active customer' }]);
    }

    await this.customerRepository.updateStatus(customerId, status, userId);
    const updated = await this.customerRepository.findListItemById(customerId);
    if (!updated) {
      throw new Error('Customer status was updated but could not be re-read immediately afterwards');
    }
    return updated;
  }

  async getCustomerForEdit(customerId: string, userId: string): Promise<CustomerEditDetail | null> {
    const customer = await this.customerRepository.findByIdForUser(customerId, userId);
    if (!customer) return null;
    await this.requirePermission(userId, customer.organizationId, 'VIEW');

    const [addresses, contacts, taxRegistrations, bankAccounts] = await Promise.all([
      customerAddressRepository.findAllByCustomerId(customer.id),
      customerContactRepository.findAllByCustomerId(customer.id),
      customerTaxRegistrationRepository.findAllByCustomerId(customer.id),
      customerBankAccountRepository.findAllByCustomerId(customer.id),
    ]);
    const accountsWithNumbers = await Promise.all(
      bankAccounts.map(async (account) => {
        const full = await customerBankAccountRepository.findFullNumberByIdForUser(account.id, userId);
        return { account, accountNumber: full?.accountNumber ?? '' };
      }),
    );

    return {
      id: customer.id,
      organizationId: customer.organizationId,
      branchId: customer.branchId ?? undefined,
      customerTypeId: customer.customerTypeId,
      entityNatureId: customer.entityNatureId ?? undefined,
      customerName: customer.customerName,
      displayName: customer.displayName ?? undefined,
      customerCode: customer.customerCode,
      businessDescription: customer.businessDescription ?? undefined,
      website: customer.website ?? undefined,
      addresses: addresses.map((address) => ({
        addressLine1: address.addressLine1,
        addressLine2: address.addressLine2 ?? undefined,
        countryCode: address.countryCode,
        stateId: address.stateId,
        district: address.district ?? undefined,
        city: address.city,
        postalCode: address.postalCode ?? undefined,
      })),
      contacts: contacts.map((contact) => ({
        contactPerson: contact.contactPerson,
        designation: contact.designation ?? undefined,
        mobileNumber: contact.mobileNumber ?? undefined,
        alternateMobileNumber: contact.alternateMobileNumber ?? undefined,
        email: contact.email ?? undefined,
        landlineNumber: contact.landlineNumber ?? undefined,
      })),
      taxRegistrations: taxRegistrations.map((tax) => ({
        taxTypeId: tax.taxTypeId,
        registrationNumber: tax.registrationNumber ?? undefined,
        effectiveDate: tax.effectiveDate ?? undefined,
        expiryDate: tax.expiryDate ?? undefined,
      })),
      paymentTermsId: customer.paymentTermsId ?? undefined,
      creditPeriodDays: customer.creditPeriodDays ?? undefined,
      creditLimit: customer.creditLimit ? Number(customer.creditLimit) : undefined,
      currencyCode: customer.currencyCode ?? undefined,
      remarks: customer.remarks ?? undefined,
      customerStatus: customer.customerStatus,
      bankAccounts: accountsWithNumbers.map(({ account, accountNumber }) => ({
        id: account.id,
        bankName: account.bankName,
        bankBranchName: account.bankBranchName,
        accountHolderName: account.accountHolderName,
        accountNumber,
        accountTypeId: account.accountTypeId,
        ifscCode: account.ifscCode ?? undefined,
        swiftCode: account.swiftCode ?? undefined,
        micrCode: account.micrCode ?? undefined,
        bankAddress: account.bankAddress ?? undefined,
        countryCode: account.countryCode,
        currencyCode: account.currencyCode,
        accountPurposeId: account.accountPurposeId,
        isPrimaryAccount: account.isPrimaryAccount,
        accountStatus: account.accountStatus,
        remarks: account.remarks ?? undefined,
      })),
    };
  }

  async getCustomerForView(customerId: string, userId: string): Promise<CustomerViewDetail | null> {
    const customer = await this.customerRepository.findByIdForUser(customerId, userId);
    if (!customer) return null;

    const organization = await this.requireAccessibleOrganization(customer.organizationId, userId);
    await this.requirePermission(userId, organization.id, 'VIEW');
    const branch = customer.branchId ? await this.customerRepository.findBranchById(customer.branchId) : null;

    const [customerTypeName, entityNatureName, paymentTermsName, addresses, contacts, taxRegistrations, bankAccounts] = await Promise.all([
      this.resolveMasterName(customer.customerTypeId, MASTER_TYPES.CUSTOMER_TYPE),
      customer.entityNatureId ? this.resolveMasterName(customer.entityNatureId, MASTER_TYPES.ENTITY_NATURE) : Promise.resolve(null),
      customer.paymentTermsId ? this.resolveMasterName(customer.paymentTermsId, MASTER_TYPES.PAYMENT_TERMS) : Promise.resolve(null),
      customerAddressRepository.findAllByCustomerId(customer.id),
      customerContactRepository.findAllByCustomerId(customer.id),
      customerTaxRegistrationRepository.findAllByCustomerId(customer.id),
      customerBankAccountRepository.findAllByCustomerId(customer.id),
    ]);

    const addressViews: CustomerAddressView[] = await Promise.all(
      addresses.map(async (address) => ({
        addressLine1: address.addressLine1,
        addressLine2: address.addressLine2,
        countryName: await this.resolveCountryName(address.countryCode),
        stateName: await this.resolveMasterName(address.stateId, MASTER_TYPES.STATE),
        district: address.district,
        city: address.city,
        postalCode: address.postalCode,
        isPrimary: address.isPrimary,
      })),
    );

    const contactViews: CustomerContactView[] = contacts.map((contact) => ({
      contactPerson: contact.contactPerson,
      designation: contact.designation,
      mobileNumber: contact.mobileNumber,
      alternateMobileNumber: contact.alternateMobileNumber,
      email: contact.email,
      landlineNumber: contact.landlineNumber,
      isPrimary: contact.isPrimary,
    }));

    const taxRegistrationViews: CustomerTaxRegistrationView[] = await Promise.all(
      taxRegistrations.map(async (tax) => ({
        taxTypeName: await this.resolveMasterName(tax.taxTypeId, MASTER_TYPES.TAX_TYPE),
        registrationNumber: tax.registrationNumber,
        effectiveDate: tax.effectiveDate,
        expiryDate: tax.expiryDate,
      })),
    );

    const bankAccountViews: BankAccountView[] = bankAccounts.map((account) => ({
      id: account.id,
      bankName: account.bankName,
      bankBranchName: account.bankBranchName,
      accountHolderName: account.accountHolderName,
      maskedAccountNumber: account.maskedAccountNumber,
      accountTypeName: account.accountTypeName,
      ifscCode: account.ifscCode,
      swiftCode: account.swiftCode,
      micrCode: account.micrCode,
      countryName: account.countryName,
      currencyCode: account.currencyCode,
      accountPurposeName: account.accountPurposeName,
      isPrimaryAccount: account.isPrimaryAccount,
      accountStatus: account.accountStatus,
    }));

    return {
      id: customer.id,
      organizationName: organization.organizationName,
      organizationCode: organization.organizationCode,
      branchName: branch ? branch.branchName : null,
      customerTypeName,
      entityNatureName,
      customerName: customer.customerName,
      customerCode: customer.customerCode,
      displayName: customer.displayName,
      businessDescription: customer.businessDescription,
      website: customer.website,
      addresses: addressViews,
      contacts: contactViews,
      taxRegistrations: taxRegistrationViews,
      paymentTermsName,
      creditPeriodDays: customer.creditPeriodDays,
      creditLimit: customer.creditLimit,
      currencyCode: customer.currencyCode,
      customerStatus: customer.customerStatus,
      remarks: customer.remarks,
      bankAccounts: bankAccountViews,
      createdAt: customer.createdAt,
      updatedAt: customer.updatedAt,
    };
  }

  private async requirePermission(userId: string, organizationId: string, action: ActionCode): Promise<void> {
    if (!(await authorizationService.hasPermission(userId, organizationId, 'CUSTOMER', action))) {
      throw new ForbiddenError();
    }
  }

  private async requireAnyViewPermission(userId: string): Promise<void> {
    if (!(await authorizationService.hasAnyPermission(userId, 'CUSTOMER', 'VIEW'))) {
      throw new ForbiddenError();
    }
  }

  private async requireAccessibleOrganization(organizationId: string, userId: string) {
    const organization = await this.customerRepository.findAccessibleOrganizationForUser(organizationId, userId);
    if (!organization) {
      throw new NotFoundError('Organization not found or not accessible');
    }
    return organization;
  }

  private async requireAccessibleActiveOrganization(organizationId: string, userId: string, field: string) {
    const organization = await this.requireAccessibleOrganization(organizationId, userId);
    if (organization.organizationStatus !== 'active') {
      throw new ValidationError([{ field, message: 'The selected organization is inactive and cannot accept new customers' }]);
    }
    return organization;
  }

  private async requireValidBranch(branchId: string, organizationId: string, field: string): Promise<AccessibleBranch> {
    const branch = await this.customerRepository.findBranchById(branchId);
    if (!branch || branch.organizationId !== organizationId) {
      throw new ValidationError([{ field, message: 'Selected branch does not belong to the selected organization' }]);
    }
    if (branch.branchStatus !== 'active') {
      throw new ValidationError([{ field, message: 'Selected branch is inactive' }]);
    }
    return branch;
  }

  private rethrowAsConflictIfCustomerCodeTaken(error: unknown): void {
    if (isUniqueViolation(error) && error.constraint === 'uq_customers_org_code') {
      throw new ConflictError('Customer Code already exists under the selected organization', [
        { field: 'customerCode', message: 'Customer Code already exists under the selected organization' },
      ]);
    }
  }

  private async resolveMasterName(id: string, masterType: string): Promise<string> {
    try {
      const master = await this.platformSettingsService.requireMasterById(id, masterType, 'id');
      return master.masterName;
    } catch {
      return id;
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

  /** Returns non-blocking warnings (currently just a PAN-holder-category vs Nature-of-Entity
   * mismatch) discovered while validating - anything that should stop the save throws instead. */
  private async validateInput(input: CreateCustomerInput, excludeCustomerId: string | null): Promise<string[]> {
    await this.platformSettingsService.requireMasterById(input.customerTypeId, MASTER_TYPES.CUSTOMER_TYPE, 'customerTypeId');

    let entityNature: CommonMaster | null = null;
    if (input.entityNatureId) {
      entityNature = await this.platformSettingsService.requireMasterById(input.entityNatureId, MASTER_TYPES.ENTITY_NATURE, 'entityNatureId');
    }

    if (input.addresses.length === 0) {
      throw new ValidationError([{ field: 'addresses', message: 'At least one address is required' }]);
    }
    for (let index = 0; index < input.addresses.length; index += 1) {
      const address = input.addresses[index];
      await this.platformSettingsService.requireCountry(address.countryCode, `addresses.${index}.countryCode`);

      const state = await this.platformSettingsService.requireMasterById(address.stateId, MASTER_TYPES.STATE, `addresses.${index}.stateId`);
      if (state.countryCode !== address.countryCode) {
        throw new ValidationError([{ field: `addresses.${index}.stateId`, message: 'Selected state does not belong to the selected country' }]);
      }
    }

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
        { siblingPan, gstStateCodes, organizationId: input.organizationId, excludeCustomerId },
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

    if (input.paymentTermsId) {
      await this.platformSettingsService.requireMasterById(input.paymentTermsId, MASTER_TYPES.PAYMENT_TERMS, 'paymentTermsId');
    }

    if (input.currencyCode) {
      await this.platformSettingsService.requireMasterByCode(MASTER_TYPES.CURRENCY, input.currencyCode, 'currencyCode');
    }

    const seenPrimaryKeys = new Set<string>();
    for (let index = 0; index < input.bankAccounts.length; index += 1) {
      const bankAccount = input.bankAccounts[index];
      await this.platformSettingsService.requireMasterById(bankAccount.accountTypeId, MASTER_TYPES.ACCOUNT_TYPE, `bankAccounts.${index}.accountTypeId`);
      await this.platformSettingsService.requireMasterById(bankAccount.accountPurposeId, MASTER_TYPES.ACCOUNT_PURPOSE, `bankAccounts.${index}.accountPurposeId`);
      await this.platformSettingsService.requireCountry(bankAccount.countryCode, `bankAccounts.${index}.countryCode`);
      await this.platformSettingsService.requireMasterByCode(MASTER_TYPES.CURRENCY, bankAccount.currencyCode, `bankAccounts.${index}.currencyCode`);

      if (bankAccount.isPrimaryAccount) {
        const key = `${bankAccount.currencyCode}:${bankAccount.accountPurposeId}`;
        if (seenPrimaryKeys.has(key)) {
          throw new ValidationError([
            { field: `bankAccounts.${index}.isPrimaryAccount`, message: 'Only one primary account is allowed per currency and account purpose' },
          ]);
        }
        seenPrimaryKeys.add(key);
      }
    }

    return warnings;
  }

  /** Returns the PAN holder-category code when this entry is a structurally valid IN-PAN
   * registration, for the caller to cross-check against the declared Nature of Entity - null in
   * every other case. */
  private async validateTaxRegistration(
    taxType: CommonMaster,
    taxRegistration: CreateCustomerTaxRegistrationInput,
    index: number,
    context: { siblingPan: string | null; gstStateCodes: ReadonlySet<string>; organizationId: string; excludeCustomerId: string | null },
  ): Promise<string | null> {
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

    if (taxType.masterCode === 'IN-PAN') {
      const duplicateCustomerId = await customerTaxRegistrationRepository.findDuplicateRegistrationNumberInOrganization(
        context.organizationId,
        taxType.id,
        value,
        context.excludeCustomerId,
      );
      if (duplicateCustomerId) {
        throw new ValidationError([{ field, message: `${label} is already registered for another customer in this organization` }]);
      }
    }

    return panHolderCategoryCode;
  }
}
