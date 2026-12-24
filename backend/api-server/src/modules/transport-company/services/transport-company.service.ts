import { isUniqueViolation } from '../../../core/database/pg-error.util';
import { authorizationService } from '../../../core/authorization/authorization.service';
import type { ActionCode } from '../../../core/authorization/permission.types';
import { ConflictError, ForbiddenError, NotFoundError, ValidationError } from '../../../core/exceptions/app-error';
import type { PlatformSettingsService } from '../../platform/services/platform-settings.service';
import { supplierAddressRepository } from '../../supplier/repositories/implementations/postgres-supplier-address.repository';
import { supplierContactRepository } from '../../supplier/repositories/implementations/postgres-supplier-contact.repository';
import { supplierTaxRegistrationRepository } from '../../supplier/repositories/implementations/postgres-supplier-tax-registration.repository';
import type { SupplierService } from '../../supplier/services/supplier.service';
import type { CreateSupplierTaxRegistrationInput, SupplierAddressView, SupplierContactView } from '../../supplier/types/supplier.types';
import type {
  TransportCompanyListItem,
  TransportCompanyListQuery,
  TransportCompanyListResult,
  TransportCompanyStatus,
  TransportCompanySummaryCounts,
} from '../models/transport-company.model';
import type { AccessibleBranch, TransportCompanyRepository } from '../repositories/interfaces/transport-company.repository';
import type {
  CreateTransportCompanyInput,
  TransportCompanyEditDetail,
  TransportCompanyViewDetail,
  UpdateTransportCompanyInput,
} from '../types/transport-company.types';

const MASTER_TYPES = {
  SUPPLIER_TYPE: 'SUPPLIER_TYPE',
  TAX_TYPE: 'TAX_TYPE',
  STATE: 'STATE',
} as const;

// Every transport company is also a supplier - these are the two fixed common_masters codes
// (already seeded, see migrations 035/036) resolved dynamically rather than hardcoding their ids.
const TRANSPORT_SUPPLIER_TYPE_CODE = 'TRANSPORT';
const GST_TAX_TYPE_CODE = 'IN-GST';

export class TransportCompanyService {
  constructor(
    private readonly transportCompanyRepository: TransportCompanyRepository,
    private readonly supplierService: SupplierService,
    private readonly platformSettingsService: PlatformSettingsService,
  ) {}

  async listTransportCompanies(userId: string, query: TransportCompanyListQuery): Promise<TransportCompanyListResult> {
    await this.requireAnyViewPermission(userId);
    return this.transportCompanyRepository.list(userId, query);
  }

  async getSummaryCounts(userId: string): Promise<TransportCompanySummaryCounts> {
    await this.requireAnyViewPermission(userId);
    return this.transportCompanyRepository.summaryCounts(userId);
  }

  async createTransportCompany(userId: string, input: CreateTransportCompanyInput): Promise<TransportCompanyListItem> {
    const organization = await this.requireAccessibleActiveOrganization(input.organizationId, userId, 'organizationId');
    await this.requirePermission(userId, organization.id, 'CREATE');
    if (input.branchId) {
      await this.requireValidBranch(input.branchId, organization.id, 'branchId');
    }

    const supplierTypeId = await this.resolveTransportSupplierTypeId();
    const taxRegistrations = await this.buildGstTaxRegistrations(input.gstin);

    // Auto-creates the linked supplier row (supplier_type_id = TRANSPORT) that actually owns the
    // address/contact/GSTIN data, via the Supplier module's own service/transaction - not a
    // shared cross-module transaction (per AGENTS.md's "call the owning module's service, not its
    // repository" rule). This leaves a small window where the supplier row is created but the
    // transport_companies insert below fails (e.g. a duplicate transportCompanyCode), orphaning
    // that supplier row with no automatic rollback - Supplier has no delete, only status-toggle,
    // consistent with this project's "no delete" convention everywhere else.
    let supplierId: string;
    try {
      const { item } = await this.supplierService.createSupplier(userId, {
        organizationId: input.organizationId,
        branchId: input.branchId,
        supplierTypeId,
        supplierName: input.transportCompanyName,
        supplierCode: input.transportCompanyCode,
        addresses: input.addresses,
        contacts: input.contacts,
        taxRegistrations,
        bankAccounts: [],
        remarks: input.remarks,
      });
      supplierId = item.id;
    } catch (error) {
      this.remapAndThrowSupplierError(error);
    }

    try {
      const transportCompany = await this.transportCompanyRepository.create(input, supplierId, userId);
      const created = await this.transportCompanyRepository.findListItemById(transportCompany.id);
      if (!created) {
        throw new Error('Transport company was created but could not be re-read immediately afterwards');
      }
      return created;
    } catch (error) {
      this.rethrowAsConflict(error);
      throw error;
    }
  }

  async updateTransportCompany(transportCompanyId: string, userId: string, input: UpdateTransportCompanyInput): Promise<TransportCompanyListItem> {
    const existing = await this.transportCompanyRepository.findByIdForUser(transportCompanyId, userId);
    if (!existing) {
      throw new NotFoundError('Transport company not found');
    }

    const organization = await this.requireAccessibleActiveOrganization(input.organizationId, userId, 'organizationId');
    await this.requirePermission(userId, organization.id, 'EDIT');
    if (input.branchId) {
      await this.requireValidBranch(input.branchId, organization.id, 'branchId');
    }

    const resolvedStatus: TransportCompanyStatus = input.transportCompanyStatus ?? existing.transportCompanyStatus;
    if (resolvedStatus === 'active' && organization.organizationStatus !== 'active') {
      throw new ValidationError([
        { field: 'transportCompanyStatus', message: 'The parent organization is inactive and cannot have an active transport company' },
      ]);
    }

    const supplierTypeId = await this.resolveTransportSupplierTypeId();
    const taxRegistrations = await this.buildGstTaxRegistrations(input.gstin);

    try {
      await this.supplierService.updateSupplier(existing.supplierId, userId, {
        organizationId: input.organizationId,
        branchId: input.branchId,
        supplierTypeId,
        supplierName: input.transportCompanyName,
        supplierCode: input.transportCompanyCode,
        addresses: input.addresses,
        contacts: input.contacts,
        taxRegistrations,
        bankAccounts: [],
        remarks: input.remarks,
        supplierStatus: resolvedStatus,
      });
    } catch (error) {
      this.remapAndThrowSupplierError(error);
    }

    try {
      await this.transportCompanyRepository.update(transportCompanyId, { ...input, transportCompanyStatus: resolvedStatus }, userId);
    } catch (error) {
      this.rethrowAsConflict(error);
      throw error;
    }

    const updated = await this.transportCompanyRepository.findListItemById(transportCompanyId);
    if (!updated) {
      throw new Error('Transport company was updated but could not be re-read immediately afterwards');
    }
    return updated;
  }

  async updateTransportCompanyStatus(transportCompanyId: string, userId: string, status: TransportCompanyStatus): Promise<TransportCompanyListItem> {
    const existing = await this.transportCompanyRepository.findByIdForUser(transportCompanyId, userId);
    if (!existing) {
      throw new NotFoundError('Transport company not found');
    }

    const organization = await this.requireAccessibleOrganization(existing.organizationId, userId);
    await this.requirePermission(userId, organization.id, 'STATUS_TOGGLE');
    if (status === 'active' && organization.organizationStatus !== 'active') {
      throw new ValidationError([
        { field: 'transportCompanyStatus', message: 'The parent organization is inactive and cannot have an active transport company' },
      ]);
    }

    // Keeps the linked supplier's own status in lock-step - "transport company is also the
    // supplier", so a deactivated transport company shouldn't leave an active supplier behind it.
    await this.supplierService.updateSupplierStatus(existing.supplierId, userId, status);
    await this.transportCompanyRepository.updateStatus(transportCompanyId, status, userId);

    const updated = await this.transportCompanyRepository.findListItemById(transportCompanyId);
    if (!updated) {
      throw new Error('Transport company status was updated but could not be re-read immediately afterwards');
    }
    return updated;
  }

  async getTransportCompanyForEdit(transportCompanyId: string, userId: string): Promise<TransportCompanyEditDetail | null> {
    const transportCompany = await this.transportCompanyRepository.findByIdForUser(transportCompanyId, userId);
    if (!transportCompany) return null;
    await this.requirePermission(userId, transportCompany.organizationId, 'VIEW');

    const [addresses, contacts, taxRegistrations, gstTaxTypeId] = await Promise.all([
      supplierAddressRepository.findAllBySupplierId(transportCompany.supplierId),
      supplierContactRepository.findAllBySupplierId(transportCompany.supplierId),
      supplierTaxRegistrationRepository.findAllBySupplierId(transportCompany.supplierId),
      this.resolveGstTaxTypeId(),
    ]);
    const gstRegistration = taxRegistrations.find((tax) => tax.taxTypeId === gstTaxTypeId);

    return {
      id: transportCompany.id,
      organizationId: transportCompany.organizationId,
      branchId: transportCompany.branchId ?? undefined,
      transportCompanyCode: transportCompany.transportCompanyCode,
      transportCompanyName: transportCompany.transportCompanyName,
      gstin: gstRegistration?.registrationNumber ?? undefined,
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
      remarks: transportCompany.remarks ?? undefined,
      transportCompanyStatus: transportCompany.transportCompanyStatus,
    };
  }

  async getTransportCompanyForView(transportCompanyId: string, userId: string): Promise<TransportCompanyViewDetail | null> {
    const transportCompany = await this.transportCompanyRepository.findByIdForUser(transportCompanyId, userId);
    if (!transportCompany) return null;

    const organization = await this.requireAccessibleOrganization(transportCompany.organizationId, userId);
    await this.requirePermission(userId, organization.id, 'VIEW');
    const branch = transportCompany.branchId ? await this.transportCompanyRepository.findBranchById(transportCompany.branchId) : null;

    const [addresses, contacts, taxRegistrations, gstTaxTypeId] = await Promise.all([
      supplierAddressRepository.findAllBySupplierId(transportCompany.supplierId),
      supplierContactRepository.findAllBySupplierId(transportCompany.supplierId),
      supplierTaxRegistrationRepository.findAllBySupplierId(transportCompany.supplierId),
      this.resolveGstTaxTypeId(),
    ]);
    const gstRegistration = taxRegistrations.find((tax) => tax.taxTypeId === gstTaxTypeId);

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

    return {
      id: transportCompany.id,
      organizationName: organization.organizationName,
      organizationCode: organization.organizationCode,
      branchName: branch ? branch.branchName : null,
      transportCompanyCode: transportCompany.transportCompanyCode,
      transportCompanyName: transportCompany.transportCompanyName,
      gstin: gstRegistration?.registrationNumber ?? null,
      addresses: addressViews,
      contacts: contactViews,
      transportCompanyStatus: transportCompany.transportCompanyStatus,
      remarks: transportCompany.remarks,
      createdAt: transportCompany.createdAt,
      updatedAt: transportCompany.updatedAt,
    };
  }

  /** Used by Vehicle Setup's inline "+Add transport company" affordance and its Transporter picker. */
  async listActiveOptionsForOrganization(organizationId: string, userId: string): Promise<TransportCompanyListItem[]> {
    await this.requireAccessibleOrganization(organizationId, userId);
    await this.requireAnyViewPermission(userId);
    const result = await this.transportCompanyRepository.list(userId, {
      filters: { organizationId, transportCompanyStatus: 'active' },
      sortColumn: 'transportCompanyName',
      sortDirection: 'asc',
      page: 1,
      pageSize: 200,
    });
    return result.items;
  }

  private async resolveTransportSupplierTypeId(): Promise<string> {
    const master = await this.platformSettingsService.requireMasterByCode(MASTER_TYPES.SUPPLIER_TYPE, TRANSPORT_SUPPLIER_TYPE_CODE, 'supplierTypeId');
    return master.id;
  }

  private async resolveGstTaxTypeId(): Promise<string> {
    const master = await this.platformSettingsService.requireMasterByCode(MASTER_TYPES.TAX_TYPE, GST_TAX_TYPE_CODE, 'gstin');
    return master.id;
  }

  private async buildGstTaxRegistrations(gstin: string | undefined): Promise<CreateSupplierTaxRegistrationInput[]> {
    if (!gstin) return [];
    const taxTypeId = await this.resolveGstTaxTypeId();
    return [{ taxTypeId, registrationNumber: gstin }];
  }

  private async requirePermission(userId: string, organizationId: string, action: ActionCode): Promise<void> {
    if (!(await authorizationService.hasPermission(userId, organizationId, 'TRANSPORT_COMPANY', action))) {
      throw new ForbiddenError();
    }
  }

  private async requireAnyViewPermission(userId: string): Promise<void> {
    if (!(await authorizationService.hasAnyPermission(userId, 'TRANSPORT_COMPANY', 'VIEW'))) {
      throw new ForbiddenError();
    }
  }

  private async requireAccessibleOrganization(organizationId: string, userId: string) {
    const organization = await this.transportCompanyRepository.findAccessibleOrganizationForUser(organizationId, userId);
    if (!organization) {
      throw new NotFoundError('Organization not found or not accessible');
    }
    return organization;
  }

  private async requireAccessibleActiveOrganization(organizationId: string, userId: string, field: string) {
    const organization = await this.requireAccessibleOrganization(organizationId, userId);
    if (organization.organizationStatus !== 'active') {
      throw new ValidationError([{ field, message: 'The selected organization is inactive and cannot accept new transport companies' }]);
    }
    return organization;
  }

  private async requireValidBranch(branchId: string, organizationId: string, field: string): Promise<AccessibleBranch> {
    const branch = await this.transportCompanyRepository.findBranchById(branchId);
    if (!branch || branch.organizationId !== organizationId) {
      throw new ValidationError([{ field, message: 'Selected branch does not belong to the selected organization' }]);
    }
    if (branch.branchStatus !== 'active') {
      throw new ValidationError([{ field, message: 'Selected branch is inactive' }]);
    }
    return branch;
  }

  private rethrowAsConflict(error: unknown): void {
    if (!isUniqueViolation(error)) return;

    if (error.constraint === 'uq_transport_companies_org_code') {
      throw new ConflictError('Transport Company Code already exists under the selected organization', [
        { field: 'transportCompanyCode', message: 'Transport Company Code already exists under the selected organization' },
      ]);
    }
  }

  /** Remaps field paths from a ValidationError/ConflictError thrown inside SupplierService (e.g.
   * "supplierCode", "taxRegistrations.0.registrationNumber") back onto this form's own field names
   * ("transportCompanyCode", "gstin"), so inline errors land on the right Transport Company field. */
  private remapAndThrowSupplierError(error: unknown): never {
    if (error instanceof ConflictError) {
      throw new ConflictError(error.message, (error.errors ?? []).map((fieldError) => this.remapSupplierFieldError(fieldError)));
    }
    if (error instanceof ValidationError) {
      throw new ValidationError((error.errors ?? []).map((fieldError) => this.remapSupplierFieldError(fieldError)), error.message);
    }
    throw error;
  }

  private remapSupplierFieldError(fieldError: { field: string; message: string }): { field: string; message: string } {
    if (fieldError.field === 'supplierCode') return { field: 'transportCompanyCode', message: fieldError.message };
    if (fieldError.field === 'supplierName') return { field: 'transportCompanyName', message: fieldError.message };
    if (fieldError.field.startsWith('taxRegistrations.')) return { field: 'gstin', message: fieldError.message };
    return fieldError;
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
}
