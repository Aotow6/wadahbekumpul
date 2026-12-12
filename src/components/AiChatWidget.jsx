import React, { useEffect, useRef, useState } from 'react';
import { AlertTriangle, Coffee, Maximize2, Minimize2, RotateCcw, Send, X } from 'lucide-react';
import { api } from '../utils/api';

// Asisten admin: tombol melayang di pojok kanan bawah, panel chat terbuka di sisi kanan.
// Hanya untuk halaman admin (POST /ai/chat di backend wajib admin). Pasang sekali di layout admin.

const ENGINES = [
  { value: 'gemini', label: 'Gemini' },
  { value: 'local', label: 'Lokal' },
];
const DAY_OPTIONS = [30, 90, 180];
const SUGGESTIONS = [
  'Menu apa yang paling banyak terjual?',
  'Berapa omzet bulan ini?',
  'Berapa transaksi selesai?',
  'Kapan omzet tertinggi bulan ini?',
];
const MIN_LENGTH = 2;
const MAX_LENGTH = 500;

const prettify = (text) => String(text).replace(/_/g, ' ');
const sourceLabel = (meta) => {
  if (meta.source === 'fallback') return 'Jawaban cadangan';
  if (meta.engine === 'local' || meta.source === 'lokal') return 'Model lokal';
  return 'Gemini';
};

function BotMessage({ message }) {
  const { meta } = message;
  const showIntent = meta.intent && meta.intent !== 'lainnya';
  const showRoute = meta.rute && meta.rute !== 'lainnya';
  return (
    <div className="max-w-[90%]">
      <div className="whitespace-pre-wrap break-words rounded-2xl rounded-bl-sm border-2 border-brand-maroon bg-white px-3 py-2 text-sm text-brand-maroon">
        {message.text}
      </div>
      <div className="mt-1.5 flex flex-wrap items-center gap-1.5 pl-1 text-[10px] font-bold text-gray-500">
        <span className="rounded-full bg-[#EBDCA4] px-2 py-0.5 text-brand-maroon">{sourceLabel(meta)}</span>
        {showIntent && (
          <span title={meta.alasan || undefined} className="rounded-full border border-gray-300 px-2 py-0.5">
            {prettify(meta.intent)}{typeof meta.confidence === 'number' ? ` · ${Math.round(meta.confidence * 100)}%` : ''}
          </span>
        )}
        {showRoute && <span>Teruskan ke: {prettify(meta.rute)}</span>}
      </div>
      {meta.warning && (
        <p className="mt-1.5 flex items-start gap-1.5 rounded-xl bg-[#FDF8E8] px-2.5 py-1.5 text-[11px] font-medium text-brand-maroon">
          <AlertTriangle size={12} className="mt-0.5 shrink-0 text-brand-orange" /> {meta.warning}
        </p>
      )}
    </div>
  );
}

export default function AiChatWidget() {
  const [open, setOpen] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState('');
  const [engine, setEngine] = useState('gemini');
  const [days, setDays] = useState(180);
  const [sending, setSending] = useState(false);

  const idRef = useRef(0);
  const inputRef = useRef(null);
  const endRef = useRef(null);

  const push = (message) => setMessages((list) => [...list, { ...message, id: (idRef.current += 1) }]);

  useEffect(() => {
    if (open) inputRef.current?.focus();
  }, [open]);

  useEffect(() => {
    endRef.current?.scrollIntoView?.({ block: 'end' });
  }, [messages, sending, open]);

  const ask = async (question, askDays, askEngine) => {
    setSending(true);
    try {
      // Jawaban Gemini bisa memakan puluhan detik, jadi beri batas waktu yang longgar
      const data = await api('/ai/chat', {
        method: 'POST',
        body: { question, days: askDays, engine: askEngine },
        timeout: 60000,
      });
      // engine dari pilihan pengguna dipakai bila layanan tidak mengirimkannya
      push({ role: 'bot', text: data?.answer || 'Asisten tidak mengirim jawaban.', meta: { engine: askEngine, ...(data || {}) } });
    } catch (err) {
      push({
        role: 'error',
        text: err.message || 'Tidak bisa menghubungi asisten.',
        retry: { question, days: askDays, engine: askEngine },
      });
    } finally {
      setSending(false);
    }
  };

  const submit = (text = input) => {
    const question = text.trim();
    if (sending || question.length < MIN_LENGTH) return;
    push({ role: 'user', text: question });
    setInput('');
    ask(question, days, engine);
  };

  const retry = (message) => {
    if (sending) return;
    setMessages((list) => list.filter((item) => item.id !== message.id));
    ask(message.retry.question, message.retry.days, message.retry.engine);
  };

  const resetChat = () => {
    if (sending) return;
    setMessages([]);
    setInput('');
    inputRef.current?.focus();
  };

  const handleKeyDown = (event) => {
    if (event.key === 'Escape') {
      setOpen(false);
      return;
    }
    if (event.target === inputRef.current && event.key === 'Enter' && !event.shiftKey && !event.nativeEvent?.isComposing) {
      event.preventDefault();
      submit();
    }
  };

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label="Buka asisten AI"
        title="Tanya asisten"
        className="fixed bottom-5 right-5 z-50 flex h-14 w-14 items-center justify-center rounded-full border-2 border-brand-maroon bg-brand-orange text-white shadow-[3px_3px_0px_#3E1A2B] transition-transform hover:scale-105"
      >
        <Coffee size={24} />
      </button>
    );
  }

  const size = expanded
    ? 'h-[calc(100vh_-_2rem)] w-[min(760px,calc(100vw_-_2rem))]'
    : 'h-[min(600px,calc(100vh_-_2rem))] w-[min(400px,calc(100vw_-_2rem))]';
  const tooShort = input.trim().length < MIN_LENGTH;

  return (
    <section
      role="dialog"
      aria-label="Asisten AI"
      onKeyDown={handleKeyDown}
      className={`fixed bottom-4 right-4 z-50 flex flex-col overflow-hidden rounded-3xl border-2 border-brand-maroon bg-[#FFFDF7] shadow-[6px_6px_0px_#3E1A2B] ${size}`}
    >
      <header className="flex items-center justify-between gap-2 border-b-2 border-brand-maroon bg-brand-maroon px-4 py-3 text-white">
        <div className="flex items-center gap-2">
          <span className="flex h-8 w-8 items-center justify-center rounded-full bg-brand-orange"><Coffee size={16} /></span>
          <div>
            <h2 className="font-display text-sm font-bold leading-tight">Asisten Wadah</h2>
            <p className="text-[10px] text-gray-300">Tanya soal penjualan dan menu</p>
          </div>
        </div>
        <div className="flex items-center gap-1">
          <button type="button" onClick={resetChat} disabled={sending || messages.length === 0} aria-label="Percakapan baru" title="Percakapan baru" className="rounded-lg p-1.5 hover:bg-white/10 disabled:opacity-40"><RotateCcw size={16} /></button>
          <button type="button" onClick={() => setExpanded((value) => !value)} aria-label={expanded ? 'Perkecil panel' : 'Perbesar panel'} title={expanded ? 'Perkecil' : 'Perbesar'} className="rounded-lg p-1.5 hover:bg-white/10">{expanded ? <Minimize2 size={16} /> : <Maximize2 size={16} />}</button>
          <button type="button" onClick={() => setOpen(false)} aria-label="Tutup asisten AI" title="Tutup" className="rounded-lg p-1.5 hover:bg-white/10"><X size={16} /></button>
        </div>
      </header>

      <div role="log" aria-live="polite" className="flex-1 space-y-3 overflow-y-auto px-4 py-4">
        <div className="max-w-[90%] rounded-2xl rounded-bl-sm border-2 border-brand-maroon bg-white px-3 py-2 text-sm text-brand-maroon">
          Halo! Saya asisten Wadah Berkumpul. Tanyakan soal penjualan, omzet, atau menu. Jawaban dihitung dari data kafe, maksimal 180 hari terakhir.
        </div>

        {messages.length === 0 && (
          <div className="flex flex-wrap gap-2">
            {SUGGESTIONS.map((text) => (
              <button key={text} type="button" onClick={() => submit(text)} disabled={sending} className="rounded-full border-2 border-brand-maroon bg-white px-3 py-1.5 text-left text-xs font-bold text-brand-maroon hover:bg-[#FCEAE8] disabled:opacity-50">{text}</button>
            ))}
          </div>
        )}

        {messages.map((message) => {
          if (message.role === 'user') {
            return <div key={message.id} className="ml-auto max-w-[85%] whitespace-pre-wrap break-words rounded-2xl rounded-br-sm bg-brand-maroon px-3 py-2 text-sm text-white">{message.text}</div>;
          }
          if (message.role === 'error') {
            return (
              <div key={message.id} role="alert" className="max-w-[90%] rounded-2xl rounded-bl-sm border-2 border-red-300 bg-red-50 px-3 py-2 text-sm text-red-700">
                <p>{message.text}</p>
                <button type="button" onClick={() => retry(message)} disabled={sending} className="mt-2 rounded-lg border-2 border-red-300 bg-white px-3 py-1 text-xs font-bold text-red-700 hover:bg-red-100 disabled:opacity-50">Coba lagi</button>
              </div>
            );
          }
          return <BotMessage key={message.id} message={message} />;
        })}

        {sending && (
          <div role="status" className="flex max-w-[90%] items-center gap-2 text-xs font-bold text-gray-500">
            <span className="flex gap-1" aria-hidden="true">
              <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-brand-orange" />
              <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-brand-orange [animation-delay:150ms]" />
              <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-brand-orange [animation-delay:300ms]" />
            </span>
            Sedang menjawab…
          </div>
        )}
        <div ref={endRef} />
      </div>

      <footer className="border-t-2 border-brand-maroon bg-white p-3">
        <div className="rounded-2xl border-2 border-brand-maroon p-2 focus-within:ring-2 focus-within:ring-brand-orange">
          <textarea
            ref={inputRef}
            aria-label="Pertanyaan untuk asisten"
            rows={2}
            maxLength={MAX_LENGTH}
            value={input}
            onChange={(event) => setInput(event.target.value)}
            placeholder="Tanyakan apa saja soal data kafe…"
            className="w-full resize-none bg-transparent px-1 text-sm text-brand-maroon outline-none placeholder:text-gray-400"
          />
          <div className="mt-1 flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <select aria-label="Mesin AI" value={engine} onChange={(event) => setEngine(event.target.value)} className="rounded-full border-2 border-brand-maroon bg-white px-2 py-1 text-[11px] font-bold text-brand-maroon outline-none">
                {ENGINES.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
              </select>
              <select aria-label="Rentang data" value={days} onChange={(event) => setDays(Number(event.target.value))} className="rounded-full border-2 border-brand-maroon bg-white px-2 py-1 text-[11px] font-bold text-brand-maroon outline-none">
                {DAY_OPTIONS.map((value) => <option key={value} value={value}>{value} hari</option>)}
              </select>
            </div>
            <button type="button" onClick={() => submit()} disabled={sending || tooShort} aria-label="Kirim pertanyaan" className="flex h-8 w-8 items-center justify-center rounded-full border-2 border-brand-maroon bg-brand-orange text-white disabled:opacity-40"><Send size={14} /></button>
          </div>
        </div>
        <p className="mt-2 text-center text-[10px] leading-snug text-gray-500">AI dapat membuat kesalahan. Periksa kembali angka penting di halaman Laporan.</p>
      </footer>
    </section>
  );
}