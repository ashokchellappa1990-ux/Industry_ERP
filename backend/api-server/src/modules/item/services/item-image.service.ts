import { promises as fs } from 'node:fs';
import path from 'node:path';
import { detectImageType } from '../../../core/utilities/file-signature.util';
import { ValidationError } from '../../../core/exceptions/app-error';
import type { ItemRepository } from '../repositories/interfaces/item.repository';

export const MAX_ITEM_IMAGE_SIZE_BYTES = 5 * 1024 * 1024;

// backend/api-server/uploads - local disk storage, not committed (see .gitignore). Same approach
// as organizations' logo storage (see organization-logo.service.ts) - no cloud/object storage
// dependency added for this milestone.
const UPLOAD_ROOT = path.join(__dirname, '..', '..', '..', '..', 'uploads', 'items');

export interface ItemImageFile {
  path: string;
  mimeType: string;
}

export class ItemImageService {
  constructor(private readonly itemRepository: ItemRepository) {}

  async uploadImage(itemId: string, buffer: Buffer): Promise<void> {
    if (buffer.length > MAX_ITEM_IMAGE_SIZE_BYTES) {
      throw new ValidationError([{ field: 'image', message: 'Image must be at most 5 MB' }]);
    }

    const detected = detectImageType(buffer);
    if (!detected) {
      throw new ValidationError([{ field: 'image', message: 'Image must be a PNG, JPG/JPEG or WEBP image' }]);
    }

    const itemDir = path.join(UPLOAD_ROOT, itemId);
    await fs.mkdir(itemDir, { recursive: true });

    const fileName = `image.${detected.extension}`;
    await fs.writeFile(path.join(itemDir, fileName), buffer);

    await this.itemRepository.updateImageMeta(itemId, fileName, detected.mimeType, buffer.length);
  }

  async getImage(itemId: string): Promise<ItemImageFile | null> {
    const item = await this.itemRepository.findById(itemId);
    if (!item || !item.imageFileName || !item.imageMimeType) {
      return null;
    }

    return {
      path: path.join(UPLOAD_ROOT, itemId, item.imageFileName),
      mimeType: item.imageMimeType,
    };
  }
}
