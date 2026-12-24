import type { NextFunction, Request, Response } from 'express';
import multer, { MulterError } from 'multer';
import { ValidationError } from '../../../core/exceptions/app-error';
import { MAX_ITEM_IMAGE_SIZE_BYTES } from '../services/item-image.service';

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_ITEM_IMAGE_SIZE_BYTES, files: 1 },
}).single('image');

// Wraps multer so a rejected upload (too large, wrong field, etc.) reaches the centralized error
// handler as a normal AppError/ValidationError instead of multer's own uncaught error shape.
export function itemImageUpload(req: Request, res: Response, next: NextFunction): void {
  upload(req, res, (error: unknown) => {
    if (!error) {
      next();
      return;
    }

    if (error instanceof MulterError) {
      const message = error.code === 'LIMIT_FILE_SIZE' ? 'Image must be at most 5 MB' : 'Could not process the uploaded file';
      next(new ValidationError([{ field: 'image', message }]));
      return;
    }

    next(error);
  });
}
