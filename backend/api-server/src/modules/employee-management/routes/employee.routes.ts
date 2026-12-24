import { Router } from 'express';
import { requireSession } from '../../../core/middleware/require-session';
import { validateBody, validateParams, validateQuery } from '../../../core/validators/validate-request';
import * as employeeController from '../controllers/employee.controller';
import {
  createEmployeeSchema,
  employeeIdParamSchema,
  employeeListQuerySchema,
  employeeOptionsQuerySchema,
  updateEmployeeSchema,
  updateEmployeeStatusSchema,
} from '../validators/employee.validators';

const router = Router();

/**
 * @openapi
 * /employees:
 *   get:
 *     tags: [Employee]
 *     summary: List employees belonging to organizations the current user has an active membership in
 *     description: Supports search, filtering (organization, branch, department, status, date of joining range), sorting via a fixed column allowlist, and pagination.
 *     security:
 *       - cookieAuth: []
 *     responses:
 *       200:
 *         description: Employees retrieved successfully
 *       401:
 *         description: Authentication is required
 *       422:
 *         description: Request validation failed
 */
router.get('/', requireSession, validateQuery(employeeListQuerySchema), employeeController.listEmployees);

/**
 * @openapi
 * /employees/summary:
 *   get:
 *     tags: [Employee]
 *     summary: Return total/active/inactive employee counts for employees visible to the current user
 *     security:
 *       - cookieAuth: []
 *     responses:
 *       200:
 *         description: Employee summary retrieved successfully
 *       401:
 *         description: Authentication is required
 */
router.get('/summary', requireSession, employeeController.getSummaryCounts);

/**
 * @openapi
 * /employees/options:
 *   get:
 *     tags: [Employee]
 *     summary: Return active employees in an organization, for the Reporting Manager picker
 *     description: Excludes a given employee id (self, in edit mode) so an employee cannot be selected as their own reporting manager.
 *     security:
 *       - cookieAuth: []
 *     responses:
 *       200:
 *         description: Reporting manager options retrieved successfully
 *       401:
 *         description: Authentication is required
 *       404:
 *         description: Organization not found or not accessible
 *       422:
 *         description: Request validation failed
 */
router.get('/options', requireSession, validateQuery(employeeOptionsQuerySchema), employeeController.listEmployeeOptions);

/**
 * @openapi
 * /employees:
 *   post:
 *     tags: [Employee]
 *     summary: Create a new employee under an organization and branch the current user belongs to
 *     security:
 *       - cookieAuth: []
 *     responses:
 *       201:
 *         description: Employee created successfully
 *       401:
 *         description: Authentication is required
 *       404:
 *         description: Organization not found or not accessible
 *       409:
 *         description: An employee with this code already exists for this organization
 *       422:
 *         description: Request validation failed
 */
router.post('/', requireSession, validateBody(createEmployeeSchema), employeeController.createEmployee);

/**
 * @openapi
 * /employees/{employeeId}:
 *   put:
 *     tags: [Employee]
 *     summary: Update an employee
 *     security:
 *       - cookieAuth: []
 *     responses:
 *       200:
 *         description: Employee updated successfully
 *       401:
 *         description: Authentication is required
 *       404:
 *         description: Employee not found
 *       409:
 *         description: An employee with this code already exists for this organization
 *       422:
 *         description: Request validation failed
 */
router.put('/:employeeId', requireSession, validateParams(employeeIdParamSchema), validateBody(updateEmployeeSchema), employeeController.updateEmployee);

/**
 * @openapi
 * /employees/{employeeId}/status:
 *   patch:
 *     tags: [Employee]
 *     summary: Activate or deactivate an employee
 *     security:
 *       - cookieAuth: []
 *     responses:
 *       200:
 *         description: Employee status updated successfully
 *       401:
 *         description: Authentication is required
 *       404:
 *         description: Employee not found
 *       422:
 *         description: Request validation failed
 */
router.patch('/:employeeId/status', requireSession, validateParams(employeeIdParamSchema), validateBody(updateEmployeeStatusSchema), employeeController.updateEmployeeStatus);

/**
 * @openapi
 * /employees/{employeeId}/edit:
 *   get:
 *     tags: [Employee]
 *     summary: Return the full editable detail of an employee, including its address and emergency contact
 *     security:
 *       - cookieAuth: []
 *     responses:
 *       200:
 *         description: Employee retrieved successfully
 *       401:
 *         description: Authentication is required
 *       404:
 *         description: Employee not found
 */
router.get('/:employeeId/edit', requireSession, validateParams(employeeIdParamSchema), employeeController.getEmployeeForEdit);

/**
 * @openapi
 * /employees/{employeeId}/view:
 *   get:
 *     tags: [Employee]
 *     summary: Return a fully name-resolved, read-only detail of an employee
 *     security:
 *       - cookieAuth: []
 *     responses:
 *       200:
 *         description: Employee retrieved successfully
 *       401:
 *         description: Authentication is required
 *       404:
 *         description: Employee not found
 */
router.get('/:employeeId/view', requireSession, validateParams(employeeIdParamSchema), employeeController.getEmployeeForView);

export default router;
