import React from 'react';
import { Printer, X } from 'lucide-react';

const money = (value) => `Rp${Number(value).toLocaleString('id-ID')}`;

export default function TransactionReceipt({ receipt, onClose }) {
  return (
    <div className="receipt-modal fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-brand-maroon/60 p-4">
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="receipt-title"
        className="receipt-print relative my-auto w-full max-w-sm rounded-2xl bg-white p-4 text-gray-900 shadow-xl sm:p-6"
      >
        <div className="receipt-actions mb-3 flex justify-end gap-2">
          <button
            type="button"
            onClick={() => window.print()}
            aria-label="Cetak nota"
            className="rounded-lg bg-brand-maroon p-2 text-white hover:bg-brand-orange"
          >
            <Printer size={18} />
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup nota"
            className="rounded-lg border border-gray-300 p-2 text-gray-600 hover:bg-gray-100"
          >
            <X size={18} />
          </button>
        </div>

        <header className="border-b border-dashed border-gray-400 pb-4 text-center">
          <h2 id="receipt-title" className="font-display text-xl font-extrabold tracking-wide">WADAH BEKUMPUL</h2>
          <p className="mt-1 text-xs text-gray-600">Bukti pembayaran</p>
          {receipt.status === 'Dibatalkan' && (
            <p className="mt-2 text-xs font-extrabold text-red-700">TRANSAKSI DIBATALKAN</p>
          )}
        </header>
        <dl className="space-y-1 border-b border-dashed border-gray-400 py-3 text-xs">
          <div className="flex justify-between gap-3"><dt>No. transaksi</dt><dd className="text-right font-bold">{receipt.code}</dd></div>
          <div className="flex justify-between gap-3"><dt>Tanggal</dt><dd className="text-right">{new Date(receipt.occurredAt).toLocaleString('id-ID')}</dd></div>
          <div className="flex justify-between gap-3"><dt>Kasir</dt><dd className="text-right">{receipt.staff}</dd></div>
          <div className="flex justify-between gap-3"><dt>Pembayaran</dt><dd className="text-right">{receipt.paymentMethod}</dd></div>
        </dl>
        <div className="space-y-3 border-b border-dashed border-gray-400 py-3">
          {receipt.items.map((item, index) => (
            <div key={`${item.name}-${index}`} className="text-xs">
              <div className="flex justify-between gap-3">
                <span className="font-semibold">{item.qty} × {item.name}</span>
                <span className="shrink-0">{money(item.total)}</span>
              </div>
              {item.modifiers.length > 0 && (
                <p className="mt-1 pl-3 text-gray-600">
                  {item.modifiers.map((modifier) => `${modifier.label}${modifier.quantity > 1 ? ` ×${modifier.quantity}` : ''}`).join(', ')}
                </p>
              )}
              <p className="mt-1 pl-3 text-gray-500">{money(item.unitPrice)} / item</p>
            </div>
          ))}
        </div>
        <div className="flex justify-between gap-3 py-3 text-sm font-extrabold">
          <span>TOTAL</span><span>{money(receipt.total)}</span>
        </div>
        <footer className="border-t border-dashed border-gray-400 pt-3 text-center text-xs">
          Terima kasih, pesanan Anda!
        </footer>
      </section>
    </div>
  );
}
