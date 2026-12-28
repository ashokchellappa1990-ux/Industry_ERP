import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom, map } from 'rxjs';
import { environment } from '../../../environments/environment';
import type { ApiSuccessResponse } from '../../shared/models/api-response.model';
import type { PurchaseInvoicePreview, PurchaseInvoiceSummary } from '../../shared/models/purchase-invoice.model';

interface PurchaseInvoiceResponseData {
  purchaseInvoice: PurchaseInvoiceSummary | null;
}

interface PurchaseInvoicePreviewResponseData {
  preview: PurchaseInvoicePreview;
}

@Injectable({ providedIn: 'root' })
export class PurchaseInvoiceService {
  private readonly http = inject(HttpClient);

  getByGrnId(organizationId: string, grnId: string) {
    return this.http
      .get<ApiSuccessResponse<PurchaseInvoiceResponseData>>(`${environment.apiBaseUrl}/purchase-invoices/by-grn/${grnId}`, { params: { organizationId } })
      .pipe(map((response) => response.data.purchaseInvoice));
  }

  async preview(organizationId: string, grnId: string): Promise<PurchaseInvoicePreview> {
    const response = await firstValueFrom(
      this.http.get<ApiSuccessResponse<PurchaseInvoicePreviewResponseData>>(`${environment.apiBaseUrl}/purchase-invoices/preview`, {
        params: { organizationId, grnId },
      }),
    );
    return response.data.preview;
  }

  async post(organizationId: string, grnId: string): Promise<PurchaseInvoiceSummary> {
    const response = await firstValueFrom(
      this.http.post<ApiSuccessResponse<PurchaseInvoiceResponseData>>(`${environment.apiBaseUrl}/purchase-invoices`, { organizationId, grnId }),
    );
    if (!response.data.purchaseInvoice) throw new Error('Purchase invoice was posted but not returned');
    return response.data.purchaseInvoice;
  }

  async cancel(purchaseInvoiceId: string, remarks?: string): Promise<PurchaseInvoiceSummary> {
    const response = await firstValueFrom(
      this.http.post<ApiSuccessResponse<PurchaseInvoiceResponseData>>(`${environment.apiBaseUrl}/purchase-invoices/${purchaseInvoiceId}/cancel`, { remarks }),
    );
    if (!response.data.purchaseInvoice) throw new Error('Purchase invoice was cancelled but not returned');
    return response.data.purchaseInvoice;
  }
}
