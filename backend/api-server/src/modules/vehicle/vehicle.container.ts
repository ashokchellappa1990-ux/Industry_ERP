import { platformSettingsService } from '../platform/platform.container';
import { vehicleRepository } from './repositories/implementations/postgres-vehicle.repository';
import { VehicleService } from './services/vehicle.service';

export const vehicleService = new VehicleService(vehicleRepository, platformSettingsService);
