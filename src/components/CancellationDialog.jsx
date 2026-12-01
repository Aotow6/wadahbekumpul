import React, { useState } from 'react';
import Modal from './Modal';

const money = (value) => `Rp${value.toLocaleString('id-ID')}`;

export default function CancellationDialog({
  transaction,
  cancelledBy,
  onClose,
  onConfirm,
  saving = false,
  error = '',
}) {
  const [reason, setReason] = useState('');

  const submitCancellation = (event) => {
    event.preventDefault();
    const trimmedReason = reason.trim();
    if (trimmedReason.length < 3 || saving) return;
    onConfirm(trimmedReason);
  };

  return (
    <Modal title="Batalkan transaksi" onClose={onClose} maxWidth="max-w-xl">
      <div className="mb-5 rounded-2xl border-2 border-[#D8C58B] bg-[#F6EDCF] p-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="font-bold text-brand-maroon">{transaction.code || transaction.id} · {transaction.time} · {transaction.staff}</p>
            <p className="mt-1 text-sm text-gray-600">{transaction.items}</p>
          </div>
          <p className="shrink-0 font-mono text-sm font-bold text-brand-maroon">{money(transaction.total)}</p>
        </div>
      </div>
      <form onSubmit={submitCancellation}>
        <label htmlFor="cancellation-reason" className="mb-2 block text-xs font-bold uppercase tracking-wider text-gray-500">Alasan pembatalan (wajib)</label>
        <textarea
          id="cancellation-reason"
          required
          minLength={3}
          maxLength={200}
          disabled={saving}
          rows="3"
          value={reason}
          onChange={(event) => setReason(event.target.value)}
          placeholder="Contoh: pelanggan salah pesan, minta ganti menu"
          className="w-full resize-y rounded-xl border-2 border-brand-maroon bg-white px-4 py-3 text-sm text-brand-maroon outline-none focus:ring-2 focus:ring-brand-orange"
        />
        <p className="mt-2 text-xs leading-relaxed text-gray-500">Transaksi tidak dihapus. Status, alasan, waktu, dan nama pembatal ({cancelledBy}) akan tersimpan di riwayat.</p>
        {error && <p role="alert" className="mt-3 text-sm font-bold text-red-700">{error}</p>}
        <div className="mt-6 flex flex-col-reverse justify-end gap-3 sm:flex-row sm:items-center">
          <button type="button" disabled={saving} onClick={onClose} className="rounded-xl px-4 py-3 text-sm font-bold text-brand-maroon hover:bg-brand-maroon/5 disabled:opacity-50">Kembali</button>
          <button type="submit" disabled={reason.trim().length < 3 || saving} className="rounded-xl border-2 border-brand-maroon bg-brand-orange px-5 py-3 text-sm font-bold text-white shadow-[2px_2px_0px_#3E1A2B] disabled:cursor-not-allowed disabled:opacity-50">
            {saving ? 'Membatalkan...' : 'Batalkan transaksi'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
