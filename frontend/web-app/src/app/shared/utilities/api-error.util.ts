import type { HttpErrorResponse } from '@angular/common/http';
import type { ApiErrorResponse, ApiFieldError } from '../models/api-response.model';

export interface ApiErrorDetails {
  message: string;
  fieldErrors: ApiFieldError[];
}

export function extractApiError(error: HttpErrorResponse): ApiErrorDetails {
  const body = error.error as Partial<ApiErrorResponse> | undefined;

  if (body?.message) {
    return { message: body.message, fieldErrors: body.errors ?? [] };
  }

  if (error.status === 0) {
    return { message: 'Unable to reach the server. Please check your connection and try again.', fieldErrors: [] };
  }

  return { message: 'Something went wrong. Please try again.', fieldErrors: [] };
}
