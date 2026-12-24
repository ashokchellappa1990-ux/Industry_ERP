import { queryExecutor } from '../database/query-executor/query-executor';
import { AuthorizationQueries } from './authorization.queries';
import type { ActionCode, ModuleCode } from './permission.types';

class AuthorizationService {
  /** Does this user hold `module:action` in this specific organization? */
  async hasPermission(userId: string, organizationId: string, module: ModuleCode, action: ActionCode): Promise<boolean> {
    const result = await queryExecutor.query(AuthorizationQueries.hasPermission, [userId, organizationId, module, action]);
    return result.rows.length > 0;
  }

  /** Does this user hold `module:action` in at least one organization they belong to? Used for
   * list/summary/options endpoints, which are not scoped to a single organizationId. Correct for
   * every reachable scenario today, since no user can belong to more than one organization yet
   * (see database/migrations/019's own comment) - would need a per-row check instead if that ever
   * changes. */
  async hasAnyPermission(userId: string, module: ModuleCode, action: ActionCode): Promise<boolean> {
    const result = await queryExecutor.query(AuthorizationQueries.hasAnyPermission, [userId, module, action]);
    return result.rows.length > 0;
  }

  /** The full `"MODULE:ACTION"` permission set this user holds in this organization. */
  async getPermissions(userId: string, organizationId: string): Promise<Set<string>> {
    const result = await queryExecutor.query<{ module_code: string; action_code: string }>(AuthorizationQueries.listPermissions, [
      userId,
      organizationId,
    ]);
    return new Set(result.rows.map((row) => `${row.module_code}:${row.action_code}`));
  }
}

export const authorizationService = new AuthorizationService();
