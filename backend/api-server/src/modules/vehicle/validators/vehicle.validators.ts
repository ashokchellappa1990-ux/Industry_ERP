import { z } from 'zod';

const idField = (label: string) =>
  z
    .string({ required_error: `${label} is required` })
    .regex(/^\d+$/, `A valid ${label} selection is required`);

const optionalIdField = (label: string) => idField(label).optional();

const optionalText = (label: string, max: number) => z.string().trim().max(max, `${label} must be at most ${max} characters long`).optional();

const optionalDateField = (label: string) => z.string().regex(/^\d{4}-\d{2}-\d{2}$/, `A valid ${label} is required`).optional();

const OWNER_TYPES = ['Own', 'Hired', 'Transporter', 'Supplier', 'Contract', 'Customer'] as const;

export const createVehicleSchema = z.object({
  organizationId: idField('organization'),
  branchId: idField('branch').optional(),
  // Defaults to 'Customer', not 'Own' - most vehicles entering via Gate Entry belong to the
  // customer/supplier sending or receiving the load, not the business's own fleet.
  ownerType: z.enum(OWNER_TYPES).default('Customer'),
  vehicleNo: z
    .string({ required_error: 'Vehicle No is required' })
    .trim()
    .toUpperCase()
    .min(1, 'Vehicle No is required')
    .max(40, 'Vehicle No must be at most 40 characters long'),
  vehicleTypeId: optionalIdField('vehicle type'),
  vehicleCategory: optionalText('Vehicle Category', 100),
  make: optionalText('Make', 100),
  model: optionalText('Model', 100),
  manufacturingYear: z.coerce.number().int().min(1950, 'Manufacturing Year must be 1950 or later').max(2100, 'Manufacturing Year must be 2100 or earlier').optional(),
  registrationDate: optionalDateField('registration date'),
  capacity: z.coerce.number().min(0, 'Capacity cannot be negative').default(0),
  capacityUnit: optionalText('Capacity Unit', 20),
  numberOfAxles: z.coerce.number().int().min(0, 'Number of Axles cannot be negative').optional(),
  bodyTypeId: optionalIdField('body type'),
  fuelTypeId: optionalIdField('fuel type'),
  engineNumber: optionalText('Engine Number', 50),
  chassisNumber: optionalText('Chassis Number', 50),
  colour: optionalText('Colour', 50),
  transportCompanyId: optionalIdField('transport company'),
  contractReference: optionalText('Contract Reference', 100),
  effectiveFrom: optionalDateField('effective from date'),
  effectiveTo: optionalDateField('effective to date'),
  rfidTagNo: optionalText('RFID Tag No', 50),
  gpsDeviceId: optionalText('GPS Device ID', 50),
  fastagId: optionalText('Fastag ID', 50),
  registrationNo: optionalText('Registration No', 50),
  registrationValidUpto: optionalDateField('registration valid upto date'),
  insuranceNo: optionalText('Insurance No', 50),
  insuranceValidUpto: optionalDateField('insurance valid upto date'),
  fitnessNo: optionalText('Fitness No', 50),
  fitnessValidUpto: optionalDateField('fitness valid upto date'),
  pollutionNo: optionalText('Pollution No', 50),
  pollutionValidUpto: optionalDateField('pollution valid upto date'),
  permitNo: optionalText('Permit No', 50),
  permitValidUpto: optionalDateField('permit valid upto date'),
  remarks: optionalText('Remarks', 500),
}).superRefine((data, ctx) => {
  if (data.effectiveTo && data.effectiveFrom && data.effectiveTo < data.effectiveFrom) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['effectiveTo'], message: 'Effective to date must be on or after the effective from date' });
  }
});

export type CreateVehicleRequestBody = z.infer<typeof createVehicleSchema>;

// Same shape as creation - editing a vehicle resubmits the whole form. vehicleStatus is edit-only
// (optional, so an omitted status leaves it unchanged) - a brand new vehicle is always active.
export const updateVehicleSchema = createVehicleSchema.and(z.object({ vehicleStatus: z.enum(['active', 'inactive']).optional() }));

export type UpdateVehicleRequestBody = z.infer<typeof updateVehicleSchema>;

export const updateVehicleStatusSchema = z.object({
  vehicleStatus: z.enum(['active', 'inactive'], { required_error: 'vehicleStatus is required' }),
});

export type UpdateVehicleStatusRequestBody = z.infer<typeof updateVehicleStatusSchema>;

export const vehicleListQuerySchema = z.object({
  search: z.string().trim().max(150).optional(),
  organizationId: z.string().regex(/^\d+$/).optional(),
  branchId: z.string().regex(/^\d+$/).optional(),
  ownerType: z.enum(OWNER_TYPES).optional(),
  transportCompanyId: z.string().regex(/^\d+$/).optional(),
  vehicleStatus: z.enum(['active', 'inactive']).optional(),
  createdAtFrom: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'A valid from date is required').optional(),
  createdAtTo: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'A valid to date is required').optional(),
  sortColumn: z.enum(['vehicleNo', 'organizationName', 'ownerType', 'capacity', 'vehicleStatus', 'createdAt']).default('createdAt'),
  sortDirection: z.enum(['asc', 'desc']).default('desc'),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});

export type VehicleListRequestQuery = z.infer<typeof vehicleListQuerySchema>;

export const vehicleIdParamSchema = z.object({
  vehicleId: z.string().regex(/^\d+$/, 'A valid vehicle id is required'),
});
