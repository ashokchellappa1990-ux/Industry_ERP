import { employeeManagementRepository } from './repositories/implementations/postgres-employee.repository';
import { EmployeeManagementService } from './services/employee-management.service';

export const employeeManagementService = new EmployeeManagementService(employeeManagementRepository);
