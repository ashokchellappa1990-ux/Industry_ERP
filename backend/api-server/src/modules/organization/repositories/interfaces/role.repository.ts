import type { Role } from '../../models/role.model';

export interface RoleRepository {
  findByCode(roleCode: string): Promise<Role | null>;
}
