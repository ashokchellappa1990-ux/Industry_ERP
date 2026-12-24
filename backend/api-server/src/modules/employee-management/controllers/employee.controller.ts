import type { Request, Response } from 'express';
import { sendSuccess } from '../../../core/utilities/api-response';
import { asyncHandler } from '../../../core/utilities/async-handler';
import { employeeManagementService } from '../employee-management.container';
import type {
  CreateEmployeeRequestBody,
  EmployeeListRequestQuery,
  EmployeeOptionsRequestQuery,
  UpdateEmployeeRequestBody,
  UpdateEmployeeStatusRequestBody,
} from '../validators/employee.validators';

export const listEmployees = asyncHandler(async (req: Request, res: Response) => {
  const userId = req.session.userId as string;
  const query = req.query as unknown as EmployeeListRequestQuery;

  const result = await employeeManagementService.listEmployees(userId, {
    filters: {
      search: query.search,
      organizationId: query.organizationId,
      branchId: query.branchId,
      departmentId: query.departmentId,
      employeeStatus: query.employeeStatus,
      dateOfJoiningFrom: query.dateOfJoiningFrom,
      dateOfJoiningTo: query.dateOfJoiningTo,
    },
    sortColumn: query.sortColumn,
    sortDirection: query.sortDirection,
    page: query.page,
    pageSize: query.pageSize,
  });

  sendSuccess(res, result, 'Employees retrieved successfully');
});

export const getSummaryCounts = asyncHandler(async (req: Request, res: Response) => {
  const userId = req.session.userId as string;

  const summary = await employeeManagementService.getSummaryCounts(userId);

  sendSuccess(res, { summary }, 'Employee summary retrieved successfully');
});

export const listEmployeeOptions = asyncHandler(async (req: Request, res: Response) => {
  const userId = req.session.userId as string;
  const query = req.query as unknown as EmployeeOptionsRequestQuery;

  const employees = await employeeManagementService.listEmployeeOptions(query.organizationId, userId, query.excludeEmployeeId);

  sendSuccess(res, { employees }, 'Reporting manager options retrieved successfully');
});

export const createEmployee = asyncHandler(async (req: Request, res: Response) => {
  const userId = req.session.userId as string;
  const body = req.body as CreateEmployeeRequestBody;

  const employee = await employeeManagementService.createEmployee(userId, body);

  sendSuccess(res, { employee }, 'Employee created successfully', 201);
});

export const updateEmployee = asyncHandler(async (req: Request, res: Response) => {
  const userId = req.session.userId as string;
  const body = req.body as UpdateEmployeeRequestBody;

  const employee = await employeeManagementService.updateEmployee(req.params.employeeId, userId, body);

  sendSuccess(res, { employee }, 'Employee updated successfully');
});

export const updateEmployeeStatus = asyncHandler(async (req: Request, res: Response) => {
  const userId = req.session.userId as string;
  const body = req.body as UpdateEmployeeStatusRequestBody;

  const employee = await employeeManagementService.updateEmployeeStatus(req.params.employeeId, userId, body.employeeStatus);

  sendSuccess(res, { employee }, 'Employee status updated successfully');
});

export const getEmployeeForEdit = asyncHandler(async (req: Request, res: Response) => {
  const userId = req.session.userId as string;

  const employee = await employeeManagementService.getEmployeeForEdit(req.params.employeeId, userId);

  sendSuccess(res, { employee }, employee ? 'Employee retrieved successfully' : 'Employee not found', employee ? 200 : 404);
});

export const getEmployeeForView = asyncHandler(async (req: Request, res: Response) => {
  const userId = req.session.userId as string;

  const employee = await employeeManagementService.getEmployeeForView(req.params.employeeId, userId);

  sendSuccess(res, { employee }, employee ? 'Employee retrieved successfully' : 'Employee not found', employee ? 200 : 404);
});
