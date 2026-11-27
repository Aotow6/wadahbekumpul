import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight, Coffee, KeyRound, ShieldCheck, Users, X } from 'lucide-react';
import { readStaff } from '../utils/staff';

export default function Login() {
  const navigate = useNavigate();
  const [staffList] = useState(() => readStaff()
    .filter((staff) => staff.status === 'AKTIF')
    .map((staff) => ({ ...staff, shiftLabel: `${staff.shift} · ${staff.time}` })));
  const [selectedStaff, setSelectedStaff] = useState(staffList[0]?.name || '');
  const [loginRole, setLoginRole] = useState(null);
  const [pin, setPin] = useState('');

  useEffect(() => {
    if (!loginRole) return undefined;
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') setLoginRole(null);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [loginRole]);

  const openPinDialog = (role) => {
    setPin('');
    setLoginRole(role);
  };

  const continueLogin = (event) => {
    event.preventDefault();
    if (!loginRole) return;
    if (loginRole === 'staff') sessionStorage.setItem('wadah.staffName', selectedStaff);
    navigate(loginRole === 'admin' ? '/admin' : '/staff');
    setLoginRole(null);
  };

  return (
    <main className="min-h-screen w-full bg-brand-cream lg:grid lg:h-screen lg:min-h-[600px] lg:grid-cols-[40%_60%] lg:overflow-hidden">
      <section className="relative hidden min-h-0 flex-col justify-between overflow-hidden bg-brand-maroon p-8 text-white lg:flex xl:p-12">
        <div className="relative z-10 flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-orange">
            <Coffee size={24} />
          </div>
          <h1 className="font-display text-xl font-bold leading-tight">Wadah<br />Berkumpul</h1>
        </div>

        <div className="relative z-10 max-w-xl pb-8">
          <p className="mb-4 text-xs font-bold uppercase tracking-[0.2em] text-brand-orange">Wadah Berkumpul</p>
          <h2 className="mb-4 font-display text-4xl font-extrabold leading-tight xl:text-5xl">
            Siapa yang jaga<br />hari ini?
          </h2>
          <p className="max-w-md leading-relaxed text-gray-300">
            Pilih dulu perannya. Nama kamu bakal nempel di setiap transaksi, jadi rekap akhir hari gak bingung siapa yang pegang kasir.
          </p>
        </div>

        <div className="absolute -bottom-32 -left-28 h-96 w-96 rounded-full bg-[#4B170F]" />
        <div className="absolute bottom-12 right-10 z-10 flex h-32 w-40 rotate-6 items-center justify-center rounded-2xl border-2 border-brand-maroon bg-[#EBDCA4] shadow-lg xl:right-14">
          <div className="flex flex-col items-center text-brand-maroon">
            <Coffee size={30} />
            <span className="mt-2 text-xs font-bold">WADAH KOPI</span>
          </div>
        </div>
      </section>

      <section className="flex min-h-screen items-center justify-center px-4 py-8 sm:px-8 lg:min-h-0 lg:overflow-y-auto lg:px-8 lg:py-8 xl:px-12">
        <div className="w-full max-w-4xl">
          <header className="mb-6 text-center md:text-left">
            <p className="mb-2 text-xs font-bold uppercase tracking-[0.18em] text-brand-orange">Akses kasir</p>
            <h2 className="font-display text-3xl font-extrabold text-brand-maroon">Masuk sebagai</h2>
            <p className="mt-2 text-sm text-gray-500">Pilih staff atau admin untuk melanjutkan. PIN belum diaktifkan.</p>
          </header>

          <div className="grid items-stretch gap-4 md:grid-cols-2 md:gap-5">
            <article className="flex h-full min-h-[416px] flex-col rounded-2xl border-2 border-brand-maroon bg-white p-4 shadow-[4px_4px_0px_#3E1A2B] sm:p-5">
              <div className="mb-4 flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#FDF8E8] text-brand-maroon">
                  <Users size={20} />
                </div>
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-wider text-gray-500">Staff / Kasir</p>
                  <h3 className="font-display text-lg font-bold text-brand-maroon">Pilih nama</h3>
                </div>
              </div>

              <div className="space-y-2">
                {staffList.map((staff) => (
                  <button
                    key={staff.id}
                    type="button"
                    aria-pressed={selectedStaff === staff.name}
                    onClick={() => setSelectedStaff(staff.name)}
                    className={`flex w-full items-center gap-3 rounded-xl border p-2.5 text-left transition-colors sm:p-3 ${
                      selectedStaff === staff.name
                        ? 'border-brand-orange bg-[#FFF6F4]'
                        : 'border-gray-200 hover:border-brand-orange'
                    }`}
                  >
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-brand-maroon bg-[#FDF8E8] text-sm font-bold text-brand-maroon">
                      {staff.initial}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-bold text-brand-maroon">{staff.name}</span>
                      <span className="block text-xs text-gray-500">{staff.shiftLabel}</span>
                    </span>
                    {selectedStaff === staff.name && <span className="h-2 w-2 rounded-full bg-brand-orange" />}
                  </button>
                ))}
              </div>

              <button
                type="button"
                disabled={!selectedStaff}
                onClick={() => openPinDialog('staff')}
                className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl border-2 border-brand-maroon bg-brand-orange py-3 font-bold text-white shadow-[2px_2px_0px_#3E1A2B] transition-colors hover:bg-[#df4828] disabled:cursor-not-allowed disabled:opacity-50"
              >
                Mulai shift <ArrowRight size={17} />
              </button>
            </article>

            <article className="flex h-full min-h-[416px] flex-col rounded-2xl bg-brand-maroon p-4 text-white shadow-[4px_4px_0px_#3E1A2B] sm:p-5">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/10 text-brand-orange">
                  <ShieldCheck size={21} />
                </div>
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-wider text-gray-300">Admin / Owner</p>
                  <h3 className="font-display text-lg font-bold">Akses admin</h3>
                </div>
              </div>

              <div className="flex flex-1 flex-col items-center justify-center py-8 text-center">
                <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-full border border-white/20 bg-white/10 text-brand-orange">
                  <Coffee size={29} />
                </div>
                <p className="max-w-xs text-sm leading-relaxed text-gray-200">
                  Masuk ke pengelolaan menu, staff, laporan, dan pengaturan.
                </p>
                <p className="mt-3 text-xs text-gray-400">PIN akan ditambahkan nanti.</p>
              </div>

              <button
                type="button"
                onClick={() => openPinDialog('admin')}
                className="flex w-full items-center justify-center gap-2 rounded-xl border-2 border-brand-orange bg-brand-orange py-3 font-bold text-white transition-colors hover:bg-[#df4828]"
              >
                Masuk Admin <ArrowRight size={17} />
              </button>
            </article>
          </div>
        </div>
      </section>

      {loginRole && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-brand-maroon/60 p-4 backdrop-blur-sm"
          onClick={(event) => {
            if (event.target === event.currentTarget) setLoginRole(null);
          }}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="pin-dialog-title"
            className="w-full max-w-sm rounded-3xl border-2 border-brand-maroon bg-brand-cream p-5 shadow-[6px_6px_0px_#3E1A2B] sm:p-6"
          >
            <div className="mb-5 flex items-start justify-between gap-4">
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-brand-orange">
                  {loginRole === 'admin' ? 'Admin / Owner' : `Staff · ${selectedStaff}`}
                </p>
                <h2 id="pin-dialog-title" className="mt-1 font-display text-2xl font-extrabold text-brand-maroon">Masukkan PIN</h2>
              </div>
              <button
                type="button"
                aria-label="Tutup"
                onClick={() => setLoginRole(null)}
                className="rounded-lg p-2 text-brand-maroon hover:bg-brand-maroon/10"
              >
                <X size={20} />
              </button>
            </div>

            <form onSubmit={continueLogin}>
              <label htmlFor="login-pin" className="mb-2 block text-xs font-bold uppercase tracking-wide text-gray-500">PIN (opsional)</label>
              <div className="flex items-center gap-3 rounded-xl border-2 border-brand-maroon bg-white px-4 focus-within:ring-2 focus-within:ring-brand-orange">
                <KeyRound size={18} className="shrink-0 text-brand-maroon" />
                <input
                  id="login-pin"
                  type="password"
                  inputMode="numeric"
                  autoComplete="off"
                  maxLength={4}
                  autoFocus
                  value={pin}
                  onChange={(event) => setPin(event.target.value.replace(/\D/g, '').slice(0, 4))}
                  placeholder="••••"
                  className="w-full bg-transparent py-3 font-mono text-lg tracking-[0.4em] text-brand-maroon outline-none"
                />
              </div>
              <p className="mt-2 text-xs leading-relaxed text-gray-500">PIN belum diatur. Kosongkan kolom atau isi bebas untuk melanjutkan.</p>
              <div className="mt-6 grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setLoginRole(null)}
                  className="rounded-xl border-2 border-brand-maroon bg-white py-3 font-bold text-brand-maroon"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="rounded-xl border-2 border-brand-maroon bg-brand-orange py-3 font-bold text-white shadow-[2px_2px_0px_#3E1A2B]"
                >
                  {pin ? 'Lanjutkan' : 'Lanjut aja'}
                </button>
              </div>
            </form>
          </section>
        </div>
      )}
    </main>
  );
}