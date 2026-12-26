import { Injectable } from '@angular/core';
import QRCode from 'qrcode';
import type { WeighmentTokenData } from '../../shared/models/weighment-token.model';

function formatDate(isoDateTime: string): string {
  const date = new Date(isoDateTime);
  return new Intl.DateTimeFormat('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }).format(date).replace(/ /g, '-');
}

function formatDateTime(isoDateTime: string): string {
  const date = new Date(isoDateTime);
  const datePart = new Intl.DateTimeFormat('en-GB', { day: '2-digit', month: '2-digit', year: 'numeric' }).format(date);
  const timePart = new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit', hour12: true }).format(date).toLowerCase();
  return `${datePart} ${timePart}`;
}

function formatWeight(value: number | null): string {
  return value === null ? '—' : `${value.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} Kg`;
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char] ?? char);
}

/** Renders the First/Second Weighment printable token in a dedicated popup window and triggers the
 * browser's native print dialog there (the user can also "Save as PDF" from that same dialog) -
 * a standalone window keeps this slip's print output free of the app's own sidebar/header chrome,
 * which @media print rules on the main window would otherwise still need to suppress. */
@Injectable({ providedIn: 'root' })
export class WeighmentTokenPrintService {
  async printToken(data: WeighmentTokenData): Promise<void> {
    const qrDataUrl = await QRCode.toDataURL(data.tokenNo, { width: 160, margin: 1 });

    const printWindow = window.open('', '_blank', 'width=420,height=720');
    if (!printWindow) return;

    printWindow.document.write(this.buildHtml(data, qrDataUrl));
    printWindow.document.close();
    printWindow.focus();
    printWindow.onload = () => printWindow.print();
  }

  private buildHtml(data: WeighmentTokenData, qrDataUrl: string): string {
    const rows: [string, string][] = [
      ['Token No', data.tokenNo],
      ['RefNo', data.refNo ?? '—'],
      ['Date', formatDate(data.entryDateTime)],
      ['In Time', formatDateTime(data.entryDateTime)],
      [data.partyLabel, data.partyName ?? '—'],
      ['Vehicle', data.vehicleNo],
      ['Empty', formatWeight(data.emptyWeight)],
      ['Payment', '—'],
      ['Load', formatWeight(data.loadWeight)],
      ['Net Weight', formatWeight(data.netWeight)],
    ];

    const rowsHtml = rows
      .map(([label, value]) => `<div class="row"><span class="label">${escapeHtml(label)}</span><span class="colon">:</span><span class="value">${escapeHtml(value)}</span></div>`)
      .join('');

    return `<!doctype html>
<html>
<head>
<meta charset="utf-8" />
<title>${escapeHtml(data.tokenNo)}</title>
<style>
  body { font-family: 'Courier New', Courier, monospace; margin: 0; padding: 16px; color: #111; }
  .token { width: 320px; margin: 0 auto; border: 1px dashed #333; padding: 16px; box-sizing: border-box; }
  .org-name { text-align: center; font-weight: 700; font-size: 1.1rem; text-transform: lowercase; }
  .divider { border: none; border-top: 1px solid #333; margin: 10px 0; }
  .title { text-align: center; font-weight: 700; letter-spacing: 0.1em; }
  .qr { display: flex; justify-content: center; margin: 10px 0; }
  .qr img { width: 140px; height: 140px; }
  .item-name { text-align: center; font-weight: 700; margin-bottom: 8px; }
  .row { display: flex; font-size: 0.875rem; padding: 1px 0; }
  .label { width: 90px; flex-shrink: 0; }
  .colon { width: 10px; flex-shrink: 0; }
  .value { flex: 1; }
  .notice { font-size: 0.75rem; text-align: center; margin: 4px 0; }
  .footer-token { text-align: center; font-weight: 700; margin-top: 8px; }
  @media print {
    body { padding: 0; }
  }
</style>
</head>
<body>
  <div class="token">
    <div class="org-name">${escapeHtml(data.organizationName)}</div>
    <hr class="divider" />
    <div class="title">TOKEN</div>
    <hr class="divider" />
    <div class="qr"><img src="${qrDataUrl}" alt="QR code" /></div>
    ${data.itemName ? `<div class="item-name">${escapeHtml(data.itemName.toUpperCase())}</div>` : ''}
    ${rowsHtml}
    <hr class="divider" />
    <div class="notice">Please ensure to load the mentioned product in the token.</div>
    <div class="notice">Please maintain below 20KM speed with in crusher limit</div>
    <div class="notice">Do not rash drive. For any assistance please contact sales office</div>
    <hr class="divider" />
    <div class="footer-token">${escapeHtml(data.tokenNo)}</div>
  </div>
</body>
</html>`;
  }
}
