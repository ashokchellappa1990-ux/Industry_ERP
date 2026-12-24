import { promises as fs } from 'node:fs';
import path from 'node:path';
import { authorizationService } from '../../../core/authorization/authorization.service';
import { detectImageType } from '../../../core/utilities/file-signature.util';
import { ForbiddenError, NotFoundError, ValidationError } from '../../../core/exceptions/app-error';
import type { OrganizationRepository } from '../repositories/interfaces/organization.repository';

export const MAX_LOGO_SIZE_BYTES = 5 * 1024 * 1024;

// backend/api-server/uploads - local disk storage, not committed (see .gitignore). Chosen over
// object storage for this milestone to avoid adding a cloud dependency; organization creation and
// logo storage otherwise have no coupling, so swapping this for S3-compatible storage later only
// touches this one service.
const UPLOAD_ROOT = path.join(__dirname, '..', '..', '..', '..', 'uploads', 'organizations');

export interface LogoFile {
  path: string;
  mimeType: string;
}

export class OrganizationLogoService {
  constructor(private readonly organizationRepository: OrganizationRepository) {}

  async uploadLogo(userId: string, buffer: Buffer): Promise<void> {
    const meta = await this.organizationRepository.findLogoMetaByUserId(userId);
    if (!meta) {
      throw new NotFoundError('No organization has been set up for your account yet');
    }
    if (!(await authorizationService.hasPermission(userId, meta.organizationId, 'ORGANIZATION', 'EDIT'))) {
      throw new ForbiddenError();
    }

    if (buffer.length > MAX_LOGO_SIZE_BYTES) {
      throw new ValidationError([{ field: 'logo', message: 'Logo must be at most 5 MB' }]);
    }

    const detected = detectImageType(buffer);
    if (!detected) {
      throw new ValidationError([{ field: 'logo', message: 'Logo must be a PNG, JPG/JPEG or WEBP image' }]);
    }

    const organizationDir = path.join(UPLOAD_ROOT, meta.organizationId);
    await fs.mkdir(organizationDir, { recursive: true });

    const fileName = `logo.${detected.extension}`;
    await fs.writeFile(path.join(organizationDir, fileName), buffer);

    await this.organizationRepository.updateLogo(meta.organizationId, fileName, detected.mimeType, buffer.length);
  }

  async getLogo(userId: string): Promise<LogoFile> {
    const meta = await this.organizationRepository.findLogoMetaByUserId(userId);
    if (!meta || !meta.logoFileName || !meta.logoMimeType) {
      throw new NotFoundError('No logo has been uploaded for your organization yet');
    }
    if (!(await authorizationService.hasPermission(userId, meta.organizationId, 'ORGANIZATION', 'VIEW'))) {
      throw new ForbiddenError();
    }

    return {
      path: path.join(UPLOAD_ROOT, meta.organizationId, meta.logoFileName),
      mimeType: meta.logoMimeType,
    };
  }
}
