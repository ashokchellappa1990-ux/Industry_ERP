import { platformSettingsService } from '../platform/platform.container';
import { storageLocationRepository } from './repositories/implementations/postgres-storage-location.repository';
import { StorageLocationService } from './services/storage-location.service';

export const storageLocationService = new StorageLocationService(storageLocationRepository, platformSettingsService);
