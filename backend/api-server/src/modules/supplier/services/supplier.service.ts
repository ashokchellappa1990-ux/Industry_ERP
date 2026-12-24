import { withTransaction } from '../../../core/database/transaction/transaction-manager';
import { isUniqueViolation } from '../../../core/database/pg-error.util';
import { authorizationService } from '../../../core/authorization/authorization.service';
import type { ActionCode } from '../../../core/authorization/permission.types';
import { ConflictError, ForbiddenError, NotFoundError, ValidationError } from '../../../core/exceptions/app-error';
import { checkIndianTaxId, normalizeIndianTaxId } from '../../../core/validators/indian-tax-id.validator';
import type { CommonMaster } from '../../platform/models/common-master.model';
import type { PlatformSettingsService } from '../../platform/services/platform-settings.service';
import type { SupplierListItem, SupplierListQuery, SupplierListResult, SupplierStatus, SupplierSummaryCounts } from '../models/supplier.model';
import { PostgresSupplierBankAccountRepository, supplierBankAccountRepository } from '../repositories/implementations/postgres-supplier-bank-account.repository';
import { PostgresSupplierAddressRepository, supplierAddressRepository } from '../repositories/implementations/postgres-supplier-address.repository';
import { PostgresSupplierContactRepository, supplierContactRepository } from '../repositories/implementations/postgres-supplier-contact.repository';
import { PostgresSupplierRepository } from '../repositories/implementations/postgres-supplier.repository';
import { PostgresSupplierTaxRegistrationRepository, supplierTaxRegistrationRepository } from '../repositories/implementations/postgres-supplier-tax-registration.repository';
import type { AccessibleBranch, SupplierRepository } from '../repositories/interfaces/supplier.repository';
import type {
  BankAccountView,
  CreateSupplierInput,
  CreateSupplierTaxRegistrationInput,
  SupplierAddressView,
  SupplierContactView,
  SupplierEditDetail,
  SupplierTaxRegistrationView,
  SupplierViewDetail,
  UpdateSupplierInput,
} from '../types/supplier.types';

const MASTER_TYPES = {
  SUPPLIER_TYPE: 'SUPPLIER_TYPE',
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

export class SupplierService {
  constructor(
    private readonly supplierRepository: SupplierRepository,
    private readonly platformSettingsService: PlatformSettingsService,
  ) {}

  async listSuppliers(userId: string, query: SupplierListQuery): Promise<SupplierListResult> {
    await this.requireAnyViewPermission(userId);
    return this.supplierRepository.list(userId, query);
  }

  async getSummaryCounts(userId: string): Promise<SupplierSummaryCounts> {
    await this.requireAnyViewPermission(userId);
    return this.supplierRepository.summaryCounts(userId);
  }

  async createSupplier(userId: string, input: CreateSupplierInput): Promise<{ item: SupplierListItem; warnings: string[] }> {
    const organization = await this.requireAccessibleActiveOrganization(input.organizationId, userId, 'organizationId');
    await this.requirePermission(userId, organization.id, 'CREATE');
    if (input.branchId) {
      await this.requireValidBranch(input.branchId, organization.id, 'branchId');
    }
    const warnings = await this.validateInput(input, null);

    try {
      const supplierId = await withTransaction(async (db) => {
        const txSupplierRepository = new PostgresSupplierRepository(db);
        const txAddressRepository = new PostgresSupplierAddressRepository(db);
        const txContactRepository = new PostgresSupplierContactRepository(db);
        const txTaxRegistrationRepository = new PostgresSupplierTaxRegistrationRepository(db);
        const txBankAccountRepository = new PostgresSupplierBankAccountRepository(db);

        const supplier = await txSupplierRepository.create(input, userId);

        for (let index = 0; index < input.addresses.length; index += 1) {
          await txAddressRepository.create(supplier.id, input.addresses[index], index === 0);
        }

        for (let index = 0; index < input.contacts.length; index += 1) {
          await txContactRepository.create(supplier.id, input.contacts[index], index === 0);
        }

        for (const taxRegistration of input.taxRegistrations) {
          await txTaxRegistrationRepository.create(supplier.id, taxRegistration);
        }

        for (const bankAccount of input.bankAccounts) {
          await txBankAccountRepository.create(supplier.id, bankAccount);
        }

        return supplier.id;
      });

      const created = await this.supplierRepository.findListItemById(supplierId);
      if (!created) {
        throw new Error('Supplier was created but could not be re-read immediately afterwards');
      }
      return { item: created, warnings };
    } catch (error) {
      this.rethrowAsConflictIfSupplierCodeTaken(error);
      throw error;
    }
  }

  async updateSupplier(supplierId: string, userId: string, input: UpdateSupplierInput): Promise<{ item: SupplierListItem; warnings: string[] }> {
    const existing = await this.supplierRepository.findByIdForUser(supplierId, userId);
    if (!existing) {
      throw new NotFoundError('Supplier not found');
    }

    const organization = await this.requireAccessibleActiveOrganization(input.organizationId, userId, 'organizationId');
    await this.requirePermission(userId, organization.id, 'EDIT');
    if (input.branchId) {
      await this.requireValidBranch(input.branchId, organization.id, 'branchId');
    }
    const warnings = await this.validateInput(input, supplierId);

    const resolvedStatus: SupplierStatus = input.supplierStatus ?? existing.supplierStatus;
    if (resolvedStatus === 'active' && organization.organizationStatus !== 'active') {
      throw new ValidationError([{ field: 'supplierStatus', message: 'The parent organization is inactive and cannot have an active supplier' }]);
    }

    try {
      await withTransaction(async (db) => {
        const txSupplierRepository = new PostgresSupplierRepository(db);
        const txAddressRepository = new PostgresSupplierAddressRepository(db);
        const txContactRepository = new PostgresSupplierContactRepository(db);
        const txTaxRegistrationRepository = new PostgresSupplierTaxRegistrationRepository(db);
        const txBankAccountRepository = new PostgresSupplierBankAccountRepository(db);

        await txSupplierRepository.update(supplierId, { ...input, supplierStatus: resolvedStatus }, userId);

        // Replace-all semantics for the child collections, matching the arrays the form submits -
        // simplest correct behaviour, consistent with how these are created in one shot.
        await txAddressRepository.deleteAllBySupplierId(supplierId);
        for (let index = 0; index < input.addresses.length; index += 1) {
          await txAddressRepository.create(supplierId, input.addresses[index], index === 0);
        }

        await txContactRepository.deleteAllBySupplierId(supplierId);
        for (let index = 0; index < input.contacts.length; index += 1) {
          await txContactRepository.create(supplierId, input.contacts[index], index === 0);
        }

        await txTaxRegistrationRepository.deleteAllBySupplierId(supplierId);
        for (const taxRegistration of input.taxRegistrations) {
          await txTaxRegistrationRepository.create(supplierId, taxRegistration);
        }

        await txBankAccountRepository.deleteAllBySupplierId(supplierId);
        for (const bankAccount of input.bankAccounts) {
          await txBankAccountRepository.create(supplierId, bankAccount);
        }
      });
    } catch (error) {
      this.rethrowAsConflictIfSupplierCodeTaken(error);
      throw error;
    }

    const updated = await this.supplierRepository.findListItemById(supplierId);
    if (!updated) {
      throw new Error('Supplier was updated but could not be re-read immediately afterwards');
    }
    return { item: updated, warnings };
  }

  async updateSupplierStatus(supplierId: string, userId: string, status: SupplierStatus): Promise<SupplierListItem> {
    const existing = await this.supplierRepository.findByIdForUser(supplierId, userId);
    if (!existing) {
      throw new NotFoundError('Supplier not found');
    }

    const organization = await this.requireAccessibleOrganization(existing.organizationId, userId);
    await this.requirePermission(userId, organization.id, 'STATUS_TOGGLE');
    if (status === 'active' && organization.organizationStatus !== 'active') {
      throw new ValidationError([{ field: 'supplierStatus', message: 'The parent organization is inactive and cannot have an active supplier' }]);
    }

    await this.supplierRepository.updateStatus(supplierId, status, userId);
    const updated = await this.supplierRepository.findListItemById(supplierId);
    if (!updated) {
      throw new Error('Supplier status was updated but could not be re-read immediately afterwards');
    }
    return updated;
  }

  async getSupplierForEdit(supplierId: string, userId: string): Promise<SupplierEditDetail | null> {
    const supplier = await this.supplierRepository.findByIdForUser(supplierId, userId);
    if (!supplier) return null;
    await this.requirePermission(userId, supplier.organizationId, 'VIEW');

    const [addresses, contacts, taxRegistrations, bankAccounts] = await Promise.all([
      supplierAddressRepository.findAllBySupplierId(supplier.id),
      supplierContactRepository.findAllBySupplierId(supplier.id),
      supplierTaxRegistrationRepository.findAllBySupplierId(supplier.id),
      supplierBankAccountRepository.findAllBySupplierId(supplier.id),
    ]);
    const accountsWithNumbers = await Promise.all(
      bankAccounts.map(async (account) => {
        const full = await supplierBankAccountRepository.findFullNumberByIdForUser(account.id, userId);
        return { account, accountNumber: full?.accountNumber ?? '' };
      }),
    );

    return {
      id: supplier.id,
      organizationId: supplier.organizationId,
      branchId: supplier.branchId ?? undefined,
      supplierTypeId: supplier.supplierTypeId,
      entityNatureId: supplier.entityNatureId ?? undefined,
      supplierName: supplier.supplierName,
      displayName: supplier.displayName ?? undefined,
      supplierCode: supplier.supplierCode,
      businessDescription: supplier.businessDescription ?? undefined,
      website: supplier.website ?? undefined,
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
      paymentTermsId: supplier.paymentTermsId ?? undefined,
      creditPeriodDays: supplier.creditPeriodDays ?? undefined,
      currencyCode: supplier.currencyCode ?? undefined,
      remarks: supplier.remarks ?? undefined,
      supplierStatus: supplier.supplierStatus,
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

  async getSupplierForView(supplierId: string, userId: string): Promise<SupplierViewDetail | null> {
    const supplier = await this.supplierRepository.findByIdForUser(supplierId, userId);
    if (!supplier) return null;

    const organization = await this.requireAccessibleOrganization(supplier.organizationId, userId);
    await this.requirePermission(userId, organization.id, 'VIEW');
    const branch = supplier.branchId ? await this.supplierRepository.findBranchById(supplier.branchId) : null;

    const [supplierTypeName, entityNatureName, paymentTermsName, addresses, contacts, taxRegistrations, bankAccounts] = await Promise.all([
      this.resolveMasterName(supplier.supplierTypeId, MASTER_TYPES.SUPPLIER_TYPE),
      supplier.entityNatureId ? this.resolveMasterName(supplier.entityNatureId, MASTER_TYPES.ENTITY_NATURE) : Promise.resolve(null),
      supplier.paymentTermsId ? this.resolveMasterName(supplier.paymentTermsId, MASTER_TYPES.PAYMENT_TERMS) : Promise.resolve(null),
      supplierAddressRepository.findAllBySupplierId(supplier.id),
      supplierContactRepository.findAllBySupplierId(supplier.id),
      supplierTaxRegistrationRepository.findAllBySupplierId(supplier.id),
      supplierBankAccountRepository.findAllBySupplierId(supplier.id),
    ]);

    const addressViews: SupplierAddressView[] = await Promise.all(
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

    const contactViews: SupplierContactView[] = contacts.map((contact) => ({
      contactPerson: contact.contactPerson,
      designation: contact.designation,
      mobileNumber: contact.mobileNumber,
      alternateMobileNumber: contact.alternateMobileNumber,
      email: contact.email,
      landlineNumber: contact.landlineNumber,
      isPrimary: contact.isPrimary,
    }));

    const taxRegistrationViews: SupplierTaxRegistrationView[] = await Promise.all(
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
      id: supplier.id,
      organizationName: organization.organizationName,
      organizationCode: organization.organizationCode,
      branchName: branch ? branch.branchName : null,
      supplierTypeName,
      entityNatureName,
      supplierName: supplier.supplierName,
      supplierCode: supplier.supplierCode,
      displayName: supplier.displayName,
      businessDescription: supplier.businessDescription,
      website: supplier.website,
      addresses: addressViews,
      contacts: contactViews,
      taxRegistrations: taxRegistrationViews,
      paymentTermsName,
      creditPeriodDays: supplier.creditPeriodDays,
      currencyCode: supplier.currencyCode,
      supplierStatus: supplier.supplierStatus,
      remarks: supplier.remarks,
      bankAccounts: bankAccountViews,
      createdAt: supplier.createdAt,
      updatedAt: supplier.updatedAt,
    };
  }

  private async requirePermission(userId: string, organizationId: string, action: ActionCode): Promise<void> {
    if (!(await authorizationService.hasPermission(userId, organizationId, 'SUPPLIER', action))) {
      throw new ForbiddenError();
    }
  }

  private async requireAnyViewPermission(userId: string): Promise<void> {
    if (!(await authorizationService.hasAnyPermission(userId, 'SUPPLIER', 'VIEW'))) {
      throw new ForbiddenError();
    }
  }

  private async requireAccessibleOrganization(organizationId: string, userId: string) {
    const organization = await this.supplierRepository.findAccessibleOrganizationForUser(organizationId, userId);
    if (!organization) {
      throw new NotFoundError('Organization not found or not accessible');
    }
    return organization;
  }

  private async requireAccessibleActiveOrganization(organizationId: string, userId: string, field: string) {
    const organization = await this.requireAccessibleOrganization(organizationId, userId);
    if (organization.organizationStatus !== 'active') {
      throw new ValidationError([{ field, message: 'The selected organization is inactive and cannot accept new suppliers' }]);
    }
    return organization;
  }

  private async requireValidBranch(branchId: string, organizationId: string, field: string): Promise<AccessibleBranch> {
    const branch = await this.supplierRepository.findBranchById(branchId);
    if (!branch || branch.organizationId !== organizationId) {
      throw new ValidationError([{ field, message: 'Selected branch does not belong to the selected organization' }]);
    }
    if (branch.branchStatus !== 'active') {
      throw new ValidationError([{ field, message: 'Selected branch is inactive' }]);
    }
    return branch;
  }

  private rethrowAsConflictIfSupplierCodeTaken(error: unknown): void {
    if (isUniqueViolation(error) && error.constraint === 'uq_suppliers_org_code') {
      throw new ConflictError('Supplier Code already exists under the selected organization', [
        { field: 'supplierCode', message: 'Supplier Code already exists under the selected organization' },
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
  private async validateInput(input: CreateSupplierInput, excludeSupplierId: string | null): Promise<string[]> {
    await this.platformSettingsService.requireMasterById(input.supplierTypeId, MASTER_TYPES.SUPPLIER_TYPE, 'supplierTypeId');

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
        { siblingPan, gstStateCodes, organizationId: input.organizationId, excludeSupplierId },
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
    taxRegistration: CreateSupplierTaxRegistrationInput,
    index: number,
    context: { siblingPan: string | null; gstStateCodes: ReadonlySet<string>; organizationId: string; excludeSupplierId: string | null },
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
      const duplicateSupplierId = await supplierTaxRegistrationRepository.findDuplicateRegistrationNumberInOrganization(
        context.organizationId,
        taxType.id,
        value,
        context.excludeSupplierId,
      );
      if (duplicateSupplierId) {
        throw new ValidationError([{ field, message: `${label} is already registered for another supplier in this organization` }]);
      }
    }

    return panHolderCategoryCode;
  }
}
