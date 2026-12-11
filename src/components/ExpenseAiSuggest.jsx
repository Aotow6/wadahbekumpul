import React, { useRef, useState } from 'react';
import { Sparkles } from 'lucide-react';
import { api } from '../utils/api';

// Tombol "Sarankan kategori". Saran hanya usulan: pengguna tetap memutuskan,
// dan form tetap bisa dipakai manual kalau layanan AI gagal atau kuotanya habis.
export default function ExpenseAiSuggest({ description, onApply }) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState(null);
  const requestId = useRef(0);

  const ready = description.trim().length >= 3;

  const suggest = async () => {
    if (loading || !ready) return;
    const current = ++requestId.current;
    setLoading(true);
    setError('');
    setResult(null);
    try {
      const data = await api('/ai/expenses/classify', {
        method: 'POST',
        body: { description: description.trim() },
      });
      if (current !== requestId.current) return;
      setResult(data);
      onApply(data);
    } catch (err) {
      if (current !== requestId.current) return;
      setError(err.message || 'Saran AI sedang tidak tersedia.');
    } finally {
      if (current === requestId.current) setLoading(false);
    }
  };

  return (
    <div className="mt-3">
      <button
        type="button"
        onClick={suggest}
        disabled={loading || !ready}
        className="inline-flex items-center gap-1.5 rounded-full border-2 border-brand-maroon bg-[#EBDCA4] px-3 py-1.5 text-xs font-bold text-brand-maroon hover:bg-[#e3d28f] disabled:cursor-not-allowed disabled:opacity-50"
      >
        <Sparkles size={13} className={loading ? 'animate-pulse' : ''} />
        {loading ? 'AI sedang membaca…' : 'Sarankan kategori dengan AI'}
      </button>

      {result && !error && (
        <p role="status" className="mt-2 text-xs leading-relaxed text-brand-maroon">
          <span className="font-bold">Disarankan: {result.category}</span>
          {typeof result.category_confidence === 'number' && ` (keyakinan ${Math.round(result.category_confidence * 100)}%)`}
          {result.reason ? `. ${result.reason}` : ''}
          {!result.category_id && ' Kategori ini tidak ada di daftar, pilih manual.'}
          <span className="block text-[10px] font-medium text-gray-500">Hanya saran. Kamu bisa mengubah kategori dan isian lainnya sebelum menyimpan.</span>
        </p>
      )}
      {error && (
        <p role="alert" className="mt-2 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-medium text-amber-800">
          {error} Kamu tetap bisa memilih kategori secara manual.
        </p>
      )}
    </div>
  );
}
