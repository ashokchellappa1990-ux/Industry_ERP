import { withTransaction } from '../../../core/database/transaction/transaction-manager';
import { isUniqueViolation } from '../../../core/database/pg-error.util';
import { authorizationService } from '../../../core/authorization/authorization.service';
import type { ActionCode } from '../../../core/authorization/permission.types';
import { ConflictError, ForbiddenError, NotFoundError, ValidationError } from '../../../core/exceptions/app-error';
import { checkIndianTaxId, normalizeIndianTaxId } from '../../../core/validators/indian-tax-id.validator';
import type { CommonMaster } from '../../platform/models/common-master.model';
import type { PlatformSettingsService } from '../../platform/services/platform-settings.service';
import type { BranchListItem, BranchListQuery, BranchListResult, BranchStatus, BranchSummaryCounts } from '../models/branch.model';
import { PostgresBranchBankAccountRepository, branchBankAccountRepository } from '../repositories/implementations/postgres-branch-bank-account.repository';
import { PostgresBranchAddressRepository, branchAddressRepository } from '../repositories/implementations/postgres-branch-address.repository';
import { PostgresBranchContactRepository, branchContactRepository } from '../repositories/implementations/postgres-branch-contact.repository';
import { PostgresBranchRepository } from '../repositories/implementations/postgres-branch.repository';
import { PostgresBranchTaxRegistrationRepository, branchTaxRegistrationRepository } from '../repositories/implementations/postgres-branch-tax-registration.repository';
import type { BranchRepository } from '../repositories/interfaces/branch.repository';
import type {
  BankAccountView,
  BranchAddressView,
  BranchContactView,
  BranchEditDetail,
  BranchTaxRegistrationView,
  BranchViewDetail,
  CreateBranchInput,
  CreateBranchTaxRegistrationInput,
  UpdateBranchInput,
} from '../types/branch.types';

const MASTER_TYPES = {
  BRANCH_ENTITY_TYPE: 'BRANCH_ENTITY_TYPE',
  STATE: 'STATE',
  TAX_TYPE: 'TAX_TYPE',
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

const MAX_PARENT_CHAIN_DEPTH = 20;

export class BranchService {
  constructor(
    private readonly branchRepository: BranchRepository,
    private readonly platformSettingsService: PlatformSettingsService,
  ) {}

  async listBranches(userId: string, query: BranchListQuery): Promise<BranchListResult> {
    await this.requireAnyViewPermission(userId);
    return this.branchRepository.list(userId, query);
  }

  async getSummaryCounts(userId: string): Promise<BranchSummaryCounts> {
    await this.requireAnyViewPermission(userId);
    return this.branchRepository.summaryCounts(userId);
  }

  async createBranch(userId: string, input: CreateBranchInput): Promise<{ item: BranchListItem; warnings: string[] }> {
    const organization = await this.requireAccessibleActiveOrganization(input.organizationId, userId, 'organizationId');
    await this.requirePermission(userId, organization.id, 'CREATE');
    const warnings = await this.validateInput(input, organization.id);

    try {
      const branchId = await withTransaction(async (db) => {
        const txBranchRepository = new PostgresBranchRepository(db);
        const txAddressRepository = new PostgresBranchAddressRepository(db);
        const txContactRepository = new PostgresBranchContactRepository(db);
        const txTaxRegistrationRepository = new PostgresBranchTaxRegistrationRepository(db);
        const txBankAccountRepository = new PostgresBranchBankAccountRepository(db);

        if (input.isPrimaryBranch) {
          await txBranchRepository.clearOtherPrimaryBranches(organization.id);
        }

        const branch = await txBranchRepository.create(input, userId);

        for (let index = 0; index < input.addresses.length; index += 1) {
          await txAddressRepository.create(branch.id, input.addresses[index], index === 0);
        }

        for (let index = 0; index < input.contacts.length; index += 1) {
          await txContactRepository.create(branch.id, input.contacts[index], index === 0);
        }

        for (const taxRegistration of input.taxRegistrations) {
          await txTaxRegistrationRepository.create(branch.id, taxRegistration);
        }

        for (const bankAccount of input.bankAccounts) {
          await txBankAccountRepository.create(branch.id, bankAccount);
        }

        return branch.id;
      });

      const created = await this.branchRepository.findListItemById(branchId);
      if (!created) {
        throw new Error('Branch was created but could not be re-read immediately afterwards');
      }
      return { item: created, warnings };
    } catch (error) {
      this.rethrowAsConflictIfBranchCodeTaken(error);
      throw error;
    }
  }

  async updateBranch(branchId: string, userId: string, input: UpdateBranchInput): Promise<{ item: BranchListItem; warnings: string[] }> {
    const existing = await this.branchRepository.findByIdForUser(branchId, userId);
    if (!existing) {
      throw new NotFoundError('Branch not found');
    }

    const organization = await this.requireAccessibleActiveOrganization(input.organizationId, userId, 'organizationId');
    await this.requirePermission(userId, organization.id, 'EDIT');
    const warnings = await this.validateInput(input, organization.id, branchId);

    const resolvedStatus: BranchStatus = input.branchStatus ?? existing.branchStatus;
    if (resolvedStatus === 'active' && organization.organizationStatus !== 'active') {
      throw new ValidationError([{ field: 'branchStatus', message: 'The parent organization is inactive and cannot have an active branch' }]);
    }

    try {
      await withTransaction(async (db) => {
        const txBranchRepository = new PostgresBranchRepository(db);
        const txAddressRepository = new PostgresBranchAddressRepository(db);
        const txContactRepository = new PostgresBranchContactRepository(db);
        const txTaxRegistrationRepository = new PostgresBranchTaxRegistrationRepository(db);
        const txBankAccountRepository = new PostgresBranchBankAccountRepository(db);

        if (input.isPrimaryBranch) {
          await txBranchRepository.clearOtherPrimaryBranches(organization.id, branchId);
        }

        await txBranchRepository.update(branchId, { ...input, branchStatus: resolvedStatus }, userId);

        // Replace-all semantics for the child collections, matching the arrays the form submits -
        // simplest correct behaviour, consistent with how these are created in one shot.
        await txAddressRepository.deleteAllByBranchId(branchId);
        for (let index = 0; index < input.addresses.length; index += 1) {
          await txAddressRepository.create(branchId, input.addresses[index], index === 0);
        }

        await txContactRepository.deleteAllByBranchId(branchId);
        for (let index = 0; index < input.contacts.length; index += 1) {
          await txContactRepository.create(branchId, input.contacts[index], index === 0);
        }

        await txTaxRegistrationRepository.deleteAllByBranchId(branchId);
        for (const taxRegistration of input.taxRegistrations) {
          await txTaxRegistrationRepository.create(branchId, taxRegistration);
        }

        await txBankAccountRepository.deleteAllByBranchId(branchId);
        for (const bankAccount of input.bankAccounts) {
          await txBankAccountRepository.create(branchId, bankAccount);
        }
      });
    } catch (error) {
      this.rethrowAsConflictIfBranchCodeTaken(error);
      throw error;
    }

    const updated = await this.branchRepository.findListItemById(branchId);
    if (!updated) {
      throw new Error('Branch was updated but could not be re-read immediately afterwards');
    }
    return { item: updated, warnings };
  }

  async updateBranchStatus(branchId: string, userId: string, status: BranchStatus): Promise<BranchListItem> {
    const existing = await this.branchRepository.findByIdForUser(branchId, userId);
    if (!existing) {
      throw new NotFoundError('Branch not found');
    }

    const organization = await this.requireAccessibleOrganization(existing.organizationId, userId);
    await this.requirePermission(userId, organization.id, 'STATUS_TOGGLE');
    if (status === 'active' && organization.organizationStatus !== 'active') {
      throw new ValidationError([{ field: 'branchStatus', message: 'The parent organization is inactive and cannot have an active branch' }]);
    }

    await this.branchRepository.updateStatus(branchId, status, userId);
    const updated = await this.branchRepository.findListItemById(branchId);
    if (!updated) {
      throw new Error('Branch status was updated but could not be re-read immediately afterwards');
    }
    return updated;
  }

  async getBranchForEdit(branchId: string, userId: string): Promise<BranchEditDetail | null> {
    const branch = await this.branchRepository.findByIdForUser(branchId, userId);
    if (!branch) return null;
    await this.requirePermission(userId, branch.organizationId, 'VIEW');

    const [addresses, contacts, taxRegistrations, bankAccounts] = await Promise.all([
      branchAddressRepository.findAllByBranchId(branch.id),
      branchContactRepository.findAllByBranchId(branch.id),
      branchTaxRegistrationRepository.findAllByBranchId(branch.id),
      branchBankAccountRepository.findAllByBranchId(branch.id),
    ]);
    const accountsWithNumbers = await Promise.all(
      bankAccounts.map(async (account) => {
        const full = await branchBankAccountRepository.findFullNumberByIdForUser(account.id, userId);
        return { account, accountNumber: full?.accountNumber ?? '' };
      }),
    );

    return {
      id: branch.id,
      organizationId: branch.organizationId,
      branchEntityTypeId: branch.branchEntityTypeId,
      entityNatureId: branch.entityNatureId ?? undefined,
      parentBranchId: branch.parentBranchId ?? undefined,
      branchName: branch.branchName,
      branchCode: branch.branchCode,
      displayName: branch.displayName ?? undefined,
      branchDescription: branch.branchDescription ?? undefined,
      effectiveFrom: branch.effectiveFrom,
      effectiveTo: branch.effectiveTo ?? undefined,
      addresses: addresses.map((address) => ({
        addressLine1: address.addressLine1,
        addressLine2: address.addressLine2 ?? undefined,
        countryCode: address.countryCode,
        stateId: address.stateId,
        district: address.district ?? undefined,
        city: address.city,
        postalCode: address.postalCode,
        latitude: address.latitude ?? undefined,
        longitude: address.longitude ?? undefined,
      })),
      contacts: contacts.map((contact) => ({
        contactPerson: contact.contactPerson,
        designation: contact.designation ?? undefined,
        mobileNumber: contact.mobileNumber,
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
      isPrimaryBranch: branch.isPrimaryBranch,
      remarks: branch.remarks ?? undefined,
      branchStatus: branch.branchStatus,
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

  async getBranchForView(branchId: string, userId: string): Promise<BranchViewDetail | null> {
    const branch = await this.branchRepository.findByIdForUser(branchId, userId);
    if (!branch) return null;

    const organization = await this.requireAccessibleOrganization(branch.organizationId, userId);
    await this.requirePermission(userId, organization.id, 'VIEW');

    const [branchEntityTypeName, entityNatureName, addresses, contacts, taxRegistrations, bankAccounts, parentBranch] = await Promise.all([
      this.resolveMasterName(branch.branchEntityTypeId, MASTER_TYPES.BRANCH_ENTITY_TYPE),
      branch.entityNatureId ? this.resolveMasterName(branch.entityNatureId, MASTER_TYPES.ENTITY_NATURE) : Promise.resolve(null),
      branchAddressRepository.findAllByBranchId(branch.id),
      branchContactRepository.findAllByBranchId(branch.id),
      branchTaxRegistrationRepository.findAllByBranchId(branch.id),
      branchBankAccountRepository.findAllByBranchId(branch.id),
      branch.parentBranchId ? this.branchRepository.findById(branch.parentBranchId) : Promise.resolve(null),
    ]);

    const addressViews: BranchAddressView[] = await Promise.all(
      addresses.map(async (address) => ({
        addressLine1: address.addressLine1,
        addressLine2: address.addressLine2,
        countryName: await this.resolveCountryName(address.countryCode),
        stateName: await this.resolveMasterName(address.stateId, MASTER_TYPES.STATE),
        district: address.district,
        city: address.city,
        postalCode: address.postalCode,
        latitude: address.latitude,
        longitude: address.longitude,
        isPrimary: address.isPrimary,
      })),
    );

    const contactViews: BranchContactView[] = contacts.map((contact) => ({
      contactPerson: contact.contactPerson,
      designation: contact.designation,
      mobileNumber: contact.mobileNumber,
      alternateMobileNumber: contact.alternateMobileNumber,
      email: contact.email,
      landlineNumber: contact.landlineNumber,
      isPrimary: contact.isPrimary,
    }));

    const taxRegistrationViews: BranchTaxRegistrationView[] = await Promise.all(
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
      id: branch.id,
      organizationName: organization.organizationName,
      organizationCode: organization.organizationCode,
      branchEntityTypeName,
      entityNatureName,
      parentBranchName: parentBranch ? parentBranch.branchName : null,
      branchName: branch.branchName,
      branchCode: branch.branchCode,
      displayName: branch.displayName,
      branchDescription: branch.branchDescription,
      effectiveFrom: branch.effectiveFrom,
      effectiveTo: branch.effectiveTo,
      addresses: addressViews,
      contacts: contactViews,
      taxRegistrations: taxRegistrationViews,
      isPrimaryBranch: branch.isPrimaryBranch,
      branchStatus: branch.branchStatus,
      remarks: branch.remarks,
      bankAccounts: bankAccountViews,
      createdAt: branch.createdAt,
      updatedAt: branch.updatedAt,
    };
  }

  private async requirePermission(userId: string, organizationId: string, action: ActionCode): Promise<void> {
    if (!(await authorizationService.hasPermission(userId, organizationId, 'BRANCH', action))) {
      throw new ForbiddenError();
    }
  }

  private async requireAnyViewPermission(userId: string): Promise<void> {
    if (!(await authorizationService.hasAnyPermission(userId, 'BRANCH', 'VIEW'))) {
      throw new ForbiddenError();
    }
  }

  private async requireAccessibleOrganization(organizationId: string, userId: string) {
    const organization = await this.branchRepository.findAccessibleOrganizationForUser(organizationId, userId);
    if (!organization) {
      throw new NotFoundError('Organization not found or not accessible');
    }
    return organization;
  }

  private async requireAccessibleActiveOrganization(organizationId: string, userId: string, field: string) {
    const organization = await this.requireAccessibleOrganization(organizationId, userId);
    if (organization.organizationStatus !== 'active') {
      throw new ValidationError([{ field, message: 'The selected organization is inactive and cannot accept new branches' }]);
    }
    return organization;
  }

  private rethrowAsConflictIfBranchCodeTaken(error: unknown): void {
    if (isUniqueViolation(error) && error.constraint === 'uq_branches_org_code') {
      throw new ConflictError('Branch Code already exists under the selected organization', [
        { field: 'branchCode', message: 'Branch Code already exists under the selected organization' },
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
  private async validateInput(input: CreateBranchInput, organizationId: string, currentBranchId?: string): Promise<string[]> {
    await this.platformSettingsService.requireMasterById(input.branchEntityTypeId, MASTER_TYPES.BRANCH_ENTITY_TYPE, 'branchEntityTypeId');

    let entityNature: CommonMaster | null = null;
    if (input.entityNatureId) {
      entityNature = await this.platformSettingsService.requireMasterById(input.entityNatureId, MASTER_TYPES.ENTITY_NATURE, 'entityNatureId');
    }

    if (input.parentBranchId) {
      if (input.parentBranchId === currentBranchId) {
        throw new ValidationError([{ field: 'parentBranchId', message: 'A branch cannot be its own parent' }]);
      }
      await this.validateParentBranch(input.parentBranchId, organizationId, currentBranchId);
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

    if (input.contacts.length === 0) {
      throw new ValidationError([{ field: 'contacts', message: 'At least one contact is required' }]);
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
        { siblingPan, gstStateCodes, organizationId, excludeBranchId: currentBranchId ?? null },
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

  private async validateParentBranch(parentBranchId: string, organizationId: string, currentBranchId?: string): Promise<void> {
    const parent = await this.branchRepository.findById(parentBranchId);
    if (!parent || parent.organizationId !== organizationId) {
      throw new ValidationError([{ field: 'parentBranchId', message: 'Parent branch must belong to the same organization' }]);
    }
    if (parent.branchStatus !== 'active') {
      throw new ValidationError([{ field: 'parentBranchId', message: 'Parent branch must be active' }]);
    }

    if (!currentBranchId) return;

    // Walk the parent chain to prevent a circular hierarchy.
    let ancestorId: string | null = parent.parentBranchId;
    let hops = 0;
    while (ancestorId && hops < MAX_PARENT_CHAIN_DEPTH) {
      if (ancestorId === currentBranchId) {
        throw new ValidationError([{ field: 'parentBranchId', message: 'This selection would create a circular branch hierarchy' }]);
      }
      const ancestor = await this.branchRepository.findById(ancestorId);
      ancestorId = ancestor?.parentBranchId ?? null;
      hops += 1;
    }
  }

  /** Returns the PAN holder-category code when this entry is a structurally valid IN-PAN
   * registration, for the caller to cross-check against the declared Nature of Entity - null in
   * every other case. */
  private async validateTaxRegistration(
    taxType: CommonMaster,
    taxRegistration: CreateBranchTaxRegistrationInput,
    index: number,
    context: { siblingPan: string | null; gstStateCodes: ReadonlySet<string>; organizationId: string; excludeBranchId: string | null },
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
      const duplicateBranchId = await branchTaxRegistrationRepository.findDuplicateRegistrationNumberInOrganization(
        context.organizationId,
        taxType.id,
        value,
        context.excludeBranchId,
      );
      if (duplicateBranchId) {
        throw new ValidationError([{ field, message: `${label} is already registered for another branch in this organization` }]);
      }
    }

    return panHolderCategoryCode;
  }
}
