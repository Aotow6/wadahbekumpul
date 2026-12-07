import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Calendar, Pencil, Plus, UserCheck, UserX } from 'lucide-react';
import Modal from '../../components/Modal';
import { api } from '../../utils/api';
import { formatDate, getTodayDate } from '../../utils/dates';

const shifts = ['Pagi', 'Sore', 'Cadangan'];
const shiftTimes = { Pagi: '09.00–16.00', Sore: '15.00–22.00', Cadangan: 'bila dibutuhkan' };
const filters = ['Semua', 'Aktif', 'Nonaktif'];
const PIN_PATTERN = /^\d{4,12}$/;
const onlyDigits = (value) => value.replace(/\D/g, '').slice(0, 12);

// Bentuk data API (shift_label, is_active, tx_count) -> bentuk yang dipakai tampilan
const toView = (row) => ({
  id: row.id,
  name: row.name,
  shift: row.shift_label,
  time: row.shift_label ? shiftTimes[row.shift_label] || '' : 'Belum diatur',
  tx: row.tx_count ?? null,
  status: row.is_active ? 'AKTIF' : 'NONAKTIF',
  initial: row.name.charAt(0).toUpperCase(),
});

export default function AdminKelolaStaff() {
  const [staffData, setStaffData] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [reloadKey, setReloadKey] = useState(0);

  const [activeFilter, setActiveFilter] = useState('Semua');

  const [activeShift, setActiveShift] = useState('Pagi');
  const [newStaffName, setNewStaffName] = useState('');
  const [newPin, setNewPin] = useState('');
  const [addError, setAddError] = useState('');
  const [adding, setAdding] = useState(false);

  const [editingStaff, setEditingStaff] = useState(null);
  const [form, setForm] = useState({ name: '', shift: 'Pagi', status: 'AKTIF', pin: '' });
  const [editError, setEditError] = useState('');
  const [saving, setSaving] = useState(false);

  const [deactivatingStaff, setDeactivatingStaff] = useState(null);
  const [busyId, setBusyId] = useState(null);
  const [actionError, setActionError] = useState('');

  // Muat daftar staff dari server. reloadKey dinaikkan oleh tombol "Coba lagi".
  useEffect(() => {
    let cancelled = false;
    api('/staff/all')
      .then((data) => {
        // Akun admin tidak dikelola dari halaman ini
        if (!cancelled) setStaffData(data.filter((row) => row.role === 'staff').map(toView));
      })
      .catch((err) => {
        if (!cancelled) setLoadError(err.message);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => { cancelled = true; };
  }, [reloadKey]);

  const retryLoad = () => {
    setLoading(true);
    setLoadError('');
    setReloadKey((key) => key + 1);
  };

  const filteredStaff = useMemo(() => staffData.filter((staff) =>
    activeFilter === 'Semua' || staff.status === activeFilter.toUpperCase()
  ), [activeFilter, staffData]);
  const activeStaff = useMemo(() => staffData.filter((staff) => staff.status === 'AKTIF'), [staffData]);

  // Ganti satu baris dengan hasil dari server, jumlah transaksi lama dipertahankan
  const applyRow = (row) => {
    const next = toView(row);
    let merged = next;
    setStaffData((list) => list.map((staff) => {
      if (staff.id !== next.id) return staff;
      merged = { ...next, tx: next.tx ?? staff.tx };
      return merged;
    }));
    return merged;
  };

  const isNameTaken = (name, ignoreId = null) => staffData.some((staff) =>
    staff.id !== ignoreId
    && staff.status === 'AKTIF'
    && staff.name.toLowerCase() === name.toLowerCase()
  );

  // ---------- Tambah ----------
  const addStaff = async (event) => {
    event.preventDefault();
    if (adding) return;
    const name = newStaffName.trim();
    if (name.length < 2) {
      setAddError('Nama staff minimal 2 huruf.');
      return;
    }
    if (!PIN_PATTERN.test(newPin)) {
      setAddError('PIN harus 4 sampai 12 angka.');
      return;
    }
    if (isNameTaken(name)) {
      setAddError('Nama staff sudah terdaftar.');
      return;
    }
    setAdding(true);
    setAddError('');
    try {
      const row = await api('/staff', {
        method: 'POST',
        body: { name, role: 'staff', shift_label: activeShift, pin: newPin },
      });
      setStaffData((list) => [...list, { ...toView(row), tx: 0 }]);
      setNewStaffName('');
      setNewPin('');
    } catch (err) {
      setAddError(err.message);
    } finally {
      setAdding(false);
    }
  };

  // ---------- Edit ----------
  const openEdit = (staff) => {
    setEditingStaff(staff);
    setForm({ name: staff.name, shift: staff.shift || 'Pagi', status: staff.status, pin: '' });
    setEditError('');
  };

  const closeEdit = useCallback(() => {
    setEditingStaff(null);
    setEditError('');
  }, []);

  const saveEdit = async (event) => {
    event.preventDefault();
    if (saving || !editingStaff) return;
    const name = form.name.trim();
    if (name.length < 2) {
      setEditError('Nama staff minimal 2 huruf.');
      return;
    }
    if (form.pin && !PIN_PATTERN.test(form.pin)) {
      setEditError('PIN baru harus 4 sampai 12 angka.');
      return;
    }
    if (form.status === 'AKTIF' && isNameTaken(name, editingStaff.id)) {
      setEditError('Nama staff sudah terdaftar.');
      return;
    }

    // Kirim hanya yang berubah
    const changes = {};
    if (name !== editingStaff.name) changes.name = name;
    if (form.shift !== editingStaff.shift) changes.shift_label = form.shift;
    if (form.status !== editingStaff.status) changes.is_active = form.status === 'AKTIF';

    setSaving(true);
    setEditError('');
    try {
      if (Object.keys(changes).length > 0) {
        const row = await api(`/staff/${editingStaff.id}`, { method: 'PATCH', body: changes });
        setEditingStaff(applyRow(row));
      }
      if (form.pin) {
        await api(`/staff/${editingStaff.id}/pin`, { method: 'PUT', body: { pin: form.pin } });
      }
      closeEdit();
    } catch (err) {
      setEditError(err.message);
    } finally {
      setSaving(false);
    }
  };

  // ---------- Aktif / nonaktif (tidak ada hapus permanen) ----------
  const changeActive = async (staff, active) => {
    setBusyId(staff.id);
    setActionError('');
    try {
      const row = await api(`/staff/${staff.id}`, { method: 'PATCH', body: { is_active: active } });
      applyRow(row);
      setDeactivatingStaff(null);
    } catch (err) {
      setActionError(err.message);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="p-4 md:p-8 max-w-7xl mx-auto">
      <header className="mb-6 flex flex-col justify-between gap-4 md:flex-row md:items-center">
        <div>
          <h1 className="font-display text-3xl font-extrabold text-brand-maroon">Kelola staff</h1>
          <p className="mt-1 text-gray-500">Tambah, ubah, atau nonaktifkan staff. Daftar aktif muncul di layar Pilih Peran.</p>
        </div>
        <div className="hidden items-center gap-2 rounded-xl border-2 border-brand-maroon bg-white px-4 py-2.5 md:flex">
          <Calendar size={16} className="text-brand-maroon" /><span className="text-sm font-bold text-brand-maroon">{formatDate(getTodayDate())}</span>
        </div>
      </header>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        <section className="xl:col-span-2">
          <div className="rounded-3xl border-2 border-brand-maroon bg-white p-4 shadow-[4px_4px_0px_#3E1A2B] md:p-6">
            <div className="mb-6 flex flex-col justify-between gap-4 md:flex-row md:items-center">
              <div>
                <h2 className="font-display text-xl font-bold text-brand-maroon">Daftar staff</h2>
                <p className="mt-1 text-xs font-medium text-gray-500">
                  {loading ? 'Memuat data staff…' : `${staffData.length} orang terdaftar, ${activeStaff.length} aktif.`}
                </p>
              </div>
              <div className="flex gap-2">
                {filters.map((filter) => (
                  <button key={filter} type="button" onClick={() => setActiveFilter(filter)} className={`rounded-full border-2 border-brand-maroon px-4 py-1.5 text-xs font-bold ${activeFilter === filter ? 'bg-brand-maroon text-white' : 'bg-white text-brand-maroon hover:bg-gray-50'}`}>{filter}</button>
                ))}
              </div>
            </div>

            {actionError && !deactivatingStaff && (
              <p role="alert" className="mb-4 rounded-xl border-2 border-red-300 bg-red-50 px-4 py-2.5 text-xs font-bold text-red-700">{actionError}</p>
            )}

            <div className="overflow-x-auto">
              <table className="w-full min-w-[700px] text-left">
                <thead><tr className="border-b border-gray-200 text-[9px] font-bold uppercase tracking-wider text-gray-400">
                  <th className="w-[25%] pb-3 pl-2">Staff</th><th className="w-[20%] pb-3">Shift</th><th className="w-[15%] pb-3">Transaksi</th><th className="w-[20%] pb-3 text-center">Status</th><th className="w-[20%] pb-3 text-right pr-2">Aksi</th>
                </tr></thead>
                <tbody>
                  {filteredStaff.map((staff) => (
                    <tr key={staff.id} className="border-b border-gray-100 last:border-0 hover:bg-gray-50">
                      <td className="py-4 pl-2">
                        <div className="flex items-center gap-3">
                          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border-2 border-brand-maroon bg-white text-xs font-bold text-brand-maroon">{staff.initial}</span>
                          <div><p className="text-sm font-bold text-brand-maroon">{staff.name}</p><p className="text-[10px] font-medium text-gray-500">Staff / kasir</p></div>
                        </div>
                      </td>
                      <td className="py-4"><p className="text-sm font-bold text-brand-maroon">{staff.shift || 'Belum diatur'}</p><p className="mt-0.5 font-mono text-[10px] text-gray-500">{staff.time}</p></td>
                      <td className="py-4 font-mono text-sm font-medium text-brand-maroon">{staff.tx ?? '–'}</td>
                      <td className="py-4 text-center"><span className={`inline-flex items-center gap-1.5 rounded-full border-2 px-3 py-1.5 text-[9px] font-bold ${staff.status === 'AKTIF' ? 'border-brand-maroon bg-white text-brand-maroon' : 'border-brand-orange bg-[#FCEAE8] text-brand-orange'}`}><span className={`h-1.5 w-1.5 rounded-full ${staff.status === 'AKTIF' ? 'bg-brand-maroon' : 'bg-brand-orange'}`} />{staff.status}</span></td>
                      <td className="py-4 pr-2">
                        <div className="flex justify-end gap-2">
                          <button type="button" onClick={() => openEdit(staff)} aria-label={`Edit ${staff.name}`} title="Edit staff" className="rounded-lg p-2 text-gray-500 hover:bg-[#FCEAE8] hover:text-brand-orange"><Pencil size={16} /></button>
                          {staff.status === 'AKTIF' ? (
                            <button type="button" disabled={busyId === staff.id} onClick={() => { setActionError(''); setDeactivatingStaff(staff); }} aria-label={`Nonaktifkan ${staff.name}`} title="Nonaktifkan staff" className="rounded-lg p-2 text-gray-500 hover:bg-red-50 hover:text-red-600 disabled:opacity-50"><UserX size={16} /></button>
                          ) : (
                            <button type="button" disabled={busyId === staff.id} onClick={() => changeActive(staff, true)} aria-label={`Aktifkan ${staff.name}`} title="Aktifkan staff" className="rounded-lg p-2 text-gray-500 hover:bg-green-50 hover:text-green-700 disabled:opacity-50"><UserCheck size={16} /></button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {loading && <p className="py-8 text-center text-sm text-gray-500">Memuat data staff…</p>}
              {loadError && (
                <div role="alert" className="py-8 text-center">
                  <p className="text-sm font-bold text-red-600">{loadError}</p>
                  <button type="button" onClick={retryLoad} className="mt-3 rounded-xl border-2 border-brand-maroon bg-white px-4 py-2 text-xs font-bold text-brand-maroon hover:bg-gray-50">Coba lagi</button>
                </div>
              )}
              {!loading && !loadError && !filteredStaff.length && <p className="py-8 text-center text-sm text-gray-500">Tidak ada staff pada filter ini.</p>}
            </div>
            <p className="mt-4 pl-2 text-[10px] italic text-gray-400">Staff yang dinonaktifkan tidak muncul di layar Pilih Peran, tetapi transaksi lama atas namanya tetap tersimpan.</p>
          </div>
        </section>

        <aside className="space-y-6 xl:col-span-1">
          <form onSubmit={addStaff} className="rounded-3xl border-2 border-brand-maroon bg-white p-6 shadow-[4px_4px_0px_#3E1A2B]">
            <h3 className="mb-4 font-display text-lg font-bold text-brand-maroon">Tambah staff</h3>
            <label className="mb-4 block text-[10px] font-bold uppercase tracking-wide text-gray-500">Nama staff
              <input required value={newStaffName} onChange={(event) => { setNewStaffName(event.target.value); setAddError(''); }} placeholder="Contoh: Salsa" className="mt-2 w-full rounded-xl border-2 border-brand-maroon px-4 py-2.5 text-sm font-normal normal-case text-brand-maroon outline-none focus:ring-2 focus:ring-brand-orange" />
            </label>
            <label className="mb-4 block text-[10px] font-bold uppercase tracking-wide text-gray-500">PIN login (4–12 angka)
              <input required type="password" inputMode="numeric" autoComplete="new-password" maxLength={12} value={newPin} onChange={(event) => { setNewPin(onlyDigits(event.target.value)); setAddError(''); }} placeholder="Contoh: 1234" className="mt-2 w-full rounded-xl border-2 border-brand-maroon px-4 py-2.5 text-sm font-normal normal-case text-brand-maroon outline-none focus:ring-2 focus:ring-brand-orange" />
            </label>
            <p className="mb-2 text-[10px] font-bold uppercase tracking-wide text-gray-500">Shift</p>
            <div className="mb-5 flex flex-wrap gap-2">
              {shifts.map((shift) => (
                <button key={shift} type="button" onClick={() => setActiveShift(shift)} className={`rounded-full border-2 border-brand-maroon px-4 py-1.5 text-xs font-bold ${activeShift === shift ? 'bg-brand-maroon text-white' : 'bg-white text-brand-maroon'}`}>{shift}</button>
              ))}
            </div>
            {addError && <p role="alert" className="mb-3 text-xs font-bold text-red-600">{addError}</p>}
            <button type="submit" disabled={adding} className="flex w-full items-center justify-center gap-2 rounded-xl border-2 border-brand-maroon bg-brand-orange py-3 text-sm font-bold text-white shadow-[2px_2px_0px_#3E1A2B] disabled:opacity-60"><Plus size={16} /> {adding ? 'Menyimpan…' : 'Simpan staff'}</button>
          </form>

          <div className="rounded-3xl bg-brand-maroon p-6 text-white shadow-[4px_4px_0px_#3E1A2B]">
            <h4 className="mb-2 text-[10px] font-bold uppercase tracking-wider text-gray-300">Tampil di pilih peran</h4>
            <p className="mb-5 text-xs font-medium leading-relaxed text-gray-200">Staff aktif akan muncul sebagai pilihan nama di layar awal.</p>
            <div className="flex gap-3">
              {activeStaff.slice(0, 6).map((staff) => (
                <span key={staff.id} title={staff.name} className="flex h-8 w-8 items-center justify-center rounded-full border-2 border-brand-maroon bg-[#EBDCA4] text-xs font-bold text-brand-maroon">{staff.initial}</span>
              ))}
            </div>
          </div>
        </aside>
      </div>

      {editingStaff && (
        <Modal title="Edit staff" description="Perubahan langsung tersimpan ke server." onClose={closeEdit}>
          <form onSubmit={saveEdit} className="space-y-4">
            <label className="block text-xs font-bold uppercase tracking-wide text-gray-500">Nama staff
              <input required value={form.name} onChange={(event) => { setForm({ ...form, name: event.target.value }); setEditError(''); }} className="mt-2 w-full rounded-xl border-2 border-brand-maroon bg-white px-3 py-2.5 text-sm font-medium normal-case text-brand-maroon outline-none focus:ring-2 focus:ring-brand-orange" />
            </label>
            <label className="block text-xs font-bold uppercase tracking-wide text-gray-500">Shift
              <select value={form.shift} onChange={(event) => setForm({ ...form, shift: event.target.value })} className="mt-2 w-full rounded-xl border-2 border-brand-maroon bg-white px-3 py-2.5 text-sm text-brand-maroon outline-none focus:ring-2 focus:ring-brand-orange">
                {shifts.map((shift) => <option key={shift}>{shift}</option>)}
              </select>
            </label>
            <label className="block text-xs font-bold uppercase tracking-wide text-gray-500">Status
              <select value={form.status} onChange={(event) => setForm({ ...form, status: event.target.value })} className="mt-2 w-full rounded-xl border-2 border-brand-maroon bg-white px-3 py-2.5 text-sm text-brand-maroon outline-none focus:ring-2 focus:ring-brand-orange">
                <option value="AKTIF">Aktif</option><option value="NONAKTIF">Nonaktif</option>
              </select>
            </label>
            <label className="block text-xs font-bold uppercase tracking-wide text-gray-500">PIN baru (opsional)
              <input type="password" inputMode="numeric" autoComplete="new-password" maxLength={12} value={form.pin} onChange={(event) => { setForm({ ...form, pin: onlyDigits(event.target.value) }); setEditError(''); }} placeholder="Kosongkan jika tidak diganti" className="mt-2 w-full rounded-xl border-2 border-brand-maroon bg-white px-3 py-2.5 text-sm font-medium normal-case text-brand-maroon outline-none focus:ring-2 focus:ring-brand-orange" />
            </label>
            {editError && <p role="alert" className="text-xs font-bold text-red-600">{editError}</p>}
            <div className="flex justify-end gap-3 pt-2">
              <button type="button" onClick={closeEdit} className="rounded-xl border-2 border-brand-maroon bg-white px-4 py-2.5 text-sm font-bold text-brand-maroon">Batal</button>
              <button type="submit" disabled={saving} className="rounded-xl border-2 border-brand-maroon bg-brand-orange px-4 py-2.5 text-sm font-bold text-white disabled:opacity-60">{saving ? 'Menyimpan…' : 'Simpan perubahan'}</button>
            </div>
          </form>
        </Modal>
      )}

      {deactivatingStaff && (
        <Modal title="Nonaktifkan staff?" description={`${deactivatingStaff.name} tidak akan muncul lagi di layar Pilih Peran. Shift yang sedang berjalan ikut ditutup. Transaksi lamanya tetap tersimpan, dan staff bisa diaktifkan kembali.`} onClose={() => setDeactivatingStaff(null)}>
          {actionError && <p role="alert" className="mb-4 text-xs font-bold text-red-600">{actionError}</p>}
          <div className="flex justify-end gap-3">
            <button type="button" onClick={() => setDeactivatingStaff(null)} className="rounded-xl border-2 border-brand-maroon bg-white px-4 py-2.5 text-sm font-bold text-brand-maroon">Batal</button>
            <button type="button" disabled={busyId === deactivatingStaff.id} onClick={() => changeActive(deactivatingStaff, false)} className="rounded-xl border-2 border-red-700 bg-red-600 px-4 py-2.5 text-sm font-bold text-white disabled:opacity-60">{busyId === deactivatingStaff.id ? 'Memproses…' : 'Nonaktifkan'}</button>
          </div>
        </Modal>
      )}
    </div>
  );
}