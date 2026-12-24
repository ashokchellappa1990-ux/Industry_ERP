import type { SupplierTaxRegistration } from '../../models/supplier-tax-registration.model';
import type { CreateSupplierTaxRegistrationInput } from '../../types/supplier.types';

export interface SupplierTaxRegistrationRepository {
  create(supplierId: string, input: CreateSupplierTaxRegistrationInput): Promise<SupplierTaxRegistration>;
  findAllBySupplierId(supplierId: string): Promise<SupplierTaxRegistration[]>;
  deleteAllBySupplierId(supplierId: string): Promise<void>;
  /** Returns the id of another supplier in the same organization already using this exact
   * registration number for this tax type, or null if there is no conflict. */
  findDuplicateRegistrationNumberInOrganization(
    organizationId: string,
    taxTypeId: string,
    registrationNumber: string,
    excludeSupplierId: string | null,
  ): Promise<string | null>;
}
