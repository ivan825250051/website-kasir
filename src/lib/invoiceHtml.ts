import type { StrukDTO } from '@/models/types';
import { formatNumber } from './format';

function escapeHtml(text: string): string {
  return text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

export function buildInvoiceHtml(struk: StrukDTO): string {
  const items = struk.daftarPesanan ?? [];
  let rowsHtml = '';

  if (items.length > 0) {
    rowsHtml = items
      .map((item) => {
        const sub = Math.round(item.subtotal);
        const harga = Math.round(item.hargaSatuan);
        const isGratis = item.isGratis;
        return `<tr><td>${escapeHtml(
          item.namaMenu
        )}</td><td style='text-align:center;'>${
          item.jumlah
        }</td><td style='text-align:right;'>Rp ${formatNumber(
          isGratis ? 0 : harga
        )}</td><td style='text-align:right;font-weight:bold;'>${
          isGratis ? 'GRATIS' : `Rp ${formatNumber(sub)}`
        }</td></tr>`;
      })
      .join('');
  } else {
    rowsHtml = `<tr><td colspan='4'>${escapeHtml(
      struk.ringkasanPesanan || '-'
    )}</td></tr>`;
  }

  const totalBayar = Math.round(struk.totalHarga);
  const poinHtmlRow = struk.isMember
    ? `      <div class='poin-row'><span>Poin Member Didapat</span><span>+${formatNumber(
        struk.poinDidapat
      )} Poin</span></div>\n`
    : '';

  return `<!DOCTYPE html>
<html lang='id'>
<head>
  <meta charset='UTF-8'>
  <meta name='viewport' content='width=device-width, initial-scale=1.0'>
  <title>Struk Pembayaran - ${escapeHtml(struk.idTransaksi)}</title>
  <style>
    body { font-family: 'Segoe UI', Tahoma, sans-serif; background: #FAF6F0; color: #2C1810; display: flex; flex-direction: column; align-items: center; padding: 28px 16px; margin: 0; }
    .actions { margin-bottom: 16px; display: flex; gap: 10px; }
    .btn-print { background: #D9321F; color: #fff; border: none; padding: 10px 20px; border-radius: 8px; font-weight: bold; cursor: pointer; font-size: 14px; }
    .invoice-card { background: #fff; width: 100%; max-width: 380px; padding: 24px; border-radius: 14px; border: 1px solid #E4D6C4; box-shadow: 0 4px 20px rgba(61,22,10,0.08); box-sizing: border-box; }
    .brand { text-align: center; border-bottom: 2px dashed #DFCEB8; padding-bottom: 12px; margin-bottom: 12px; }
    .brand h2 { margin: 0; color: #D9321F; letter-spacing: 1px; }
    .brand p { margin: 4px 0 0; font-size: 12px; color: #755B4C; }
    .meta { font-size: 13px; margin-bottom: 12px; border-bottom: 2px dashed #DFCEB8; padding-bottom: 10px; }
    .meta div { display: flex; justify-content: space-between; gap: 8px; margin: 4px 0; }
    table { width: 100%; border-collapse: collapse; font-size: 13px; margin-bottom: 12px; }
    th { text-align: left; border-bottom: 1px solid #E4D6C4; padding: 6px 2px; color: #5C3D2E; }
    td { padding: 6px 2px; border-bottom: 1px dashed #F2EAE0; }
    .total-box { border-top: 2px dashed #DFCEB8; padding-top: 10px; margin-top: 8px; }
    .total-row { display: flex; justify-content: space-between; font-size: 16px; font-weight: bold; color: #2C1810; }
    .poin-row { display: flex; justify-content: space-between; font-size: 12px; color: #38802E; font-weight: bold; margin-top: 4px; }
    .footer { text-align: center; font-size: 12px; color: #755B4C; margin-top: 18px; }
    @media print { body { background: #fff; padding: 0; } .actions { display: none; } .invoice-card { box-shadow: none; border: none; width: 100%; max-width: 320px; } }
  </style>
</head>
<body>
  <div class='actions'>
    <button class='btn-print' onclick='window.print()'>🖨 Cetak Struk Sekarang</button>
  </div>
  <div class='invoice-card'>
    <div class='brand'>
      <h2>ROCK PIZZA</h2>
      <p>Jl. Letjen S. Parman No. 1, Jakarta Barat<br>Telp: (021) 555-0199</p>
    </div>
    <div class='meta'>
      <div><span>ID Transaksi:</span><strong>${escapeHtml(struk.idTransaksi)}</strong></div>
      <div><span>Waktu:</span><span>${escapeHtml(struk.waktu || '-')}</span></div>
      <div><span>Pelanggan:</span><strong>${escapeHtml(struk.formattedPelanggan)}</strong></div>
    </div>
    <table>
      <thead><tr><th>Menu</th><th style='text-align:center;'>Qty</th><th style='text-align:right;'>Harga</th><th style='text-align:right;'>Subtotal</th></tr></thead>
      <tbody>${rowsHtml}</tbody>
    </table>
    <div class='total-box'>
      <div class='total-row'><span>TOTAL BAYAR</span><span>Rp ${formatNumber(totalBayar)}</span></div>
${poinHtmlRow}    </div>
    <div class='footer'>Terima kasih atas kunjungan Anda!<br>Simpan struk ini sebagai bukti transaksi yang sah.</div>
  </div>
</body>
</html>`;
}

export function openInvoiceInNewTab(struk: StrukDTO): boolean {
  const html = buildInvoiceHtml(struk);
  const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const win = window.open(url, '_blank');
  if (!win) {
    URL.revokeObjectURL(url);
    return false;
  }
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
  return true;
}

export function printReceiptHtml(struk: StrukDTO): boolean {
  const html = buildInvoiceHtml(struk);
  const win = window.open('', '_blank', 'width=440,height=660');
  if (!win) return false;
  win.document.open();
  win.document.write(html);
  win.document.close();
  win.focus();
  setTimeout(() => {
    win.print();
  }, 250);
  return true;
}
