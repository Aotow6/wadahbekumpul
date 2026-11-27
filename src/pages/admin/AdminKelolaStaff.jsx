import React, { useMemo, useState } from 'react';
import { Calendar, Pencil, Plus, Trash2 } from 'lucide-react';
import Modal from '../../components/Modal';
import { formatDate, getTodayDate } from '../../utils/dates';
import { readStaff, saveStaff } from '../../utils/staff';

const shifts = ['Pagi', 'Sore', 'Cadangan'];
const shiftTimes = { Pagi: '09.00–16.00', Sore: '15.00–22.00', Cadangan: 'bila dibutuhkan' };
const filters = ['Semua', 'Aktif', 'Nonaktif'];

export default function AdminKelolaStaff() {
  const [activeFilter, setActiveFilter] = useState('Semua');
  const [activeShift, setActiveShift] = useState('Pagi');
  const [staffData, setStaffData] = useState(readStaff);
  const [newStaffName, setNewStaffName] = useState('');
  const [formError, setFormError] = useState('');
  const [editingStaff, setEditingStaff] = useState(null);
  const [deletingStaff, setDeletingStaff] = useState(null);
  const [form, setForm] = useState({ name: '', shift: 'Pagi', status: 'AKTIF' });

  const filteredStaff = useMemo(() => staffData.filter((staff) =>
    activeFilter === 'Semua' || staff.status === activeFilter.toUpperCase()
  ), [activeFilter, staffData]);
  const activeCount = staffData.filter((staff) => staff.status === 'AKTIF').length;

  const editStaff = (staff) => {
    setEditingStaff(staff);
    setForm({ name: staff.name, shift: staff.shift, status: staff.status });
    setFormError('');
  };

  const saveEdit = (event) => {
    event.preventDefault();
    const name = form.name.trim();
    if (staffData.some((staff) => staff.id !== editingStaff.id && staff.name.toLowerCase() === name.toLowerCase())) {
      setFormError('Nama staff sudah terdaftar.');
      return;
    }
    const updatedStaff = {
      ...editingStaff,
      name,
      shift: form.shift,
      time: shiftTimes[form.shift],
      status: form.status,
      initial: name.charAt(0).toUpperCase(),
    };
    const nextStaff = staffData.map((staff) => staff.id === editingStaff.id ? updatedStaff : staff);
    saveStaff(nextStaff);
    setStaffData(nextStaff);
    setEditingStaff(null);
    setFormError('');
  };

  const addStaff = (event) => {
    event.preventDefault();
    const name = newStaffName.trim();
    if (staffData.some((staff) => staff.name.toLowerCase() === name.toLowerCase())) {
      setFormError('Nama staff sudah terdaftar.');
      return;
    }
    const nextId = staffData.reduce((maxId, staff) => Math.max(maxId, staff.id), 0) + 1;
    const nextStaff = [...staffData, {
      id: nextId,
      name,
      role: 'Staff / kasir',
      shift: activeShift,
      time: shiftTimes[activeShift],
      tx: 0,
      status: 'AKTIF',
      initial: name.charAt(0).toUpperCase(),
    }];
    saveStaff(nextStaff);
    setStaffData(nextStaff);
    setNewStaffName('');
    setFormError('');
  };

  const deleteStaff = () => {
    const nextStaff = staffData.filter((staff) => staff.id !== deletingStaff.id);
    saveStaff(nextStaff);
    setStaffData(nextStaff);
    setDeletingStaff(null);
  };

  return (
    <div className="p-4 md:p-8 max-w-7xl mx-auto">
      <header className="mb-6 flex flex-col justify-between gap-4 md:flex-row md:items-center">
        <div>
          <h1 className="font-display text-3xl font-extrabold text-brand-maroon">Kelola staff</h1>
          <p className="mt-1 text-gray-500">Tambah, ubah, atau hapus staff. Daftar aktif muncul di layar Pilih Peran.</p>
        </div>
        <div className="hidden items-center gap-2 rounded-xl border-2 border-brand-maroon bg-white px-4 py-2.5 md:flex">
          <Calendar size={16} className="text-brand-maroon" /><span className="text-sm font-bold text-brand-maroon">{formatDate(getTodayDate())}</span>
        </div>
      </header>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        <section className="xl:col-span-2">
          <div className="rounded-3xl border-2 border-brand-maroon bg-white p-4 shadow-[4px_4px_0px_#3E1A2B] md:p-6">
            <div className="mb-6 flex flex-col justify-between gap-4 md:flex-row md:items-center">
              <div><h2 className="font-display text-xl font-bold text-brand-maroon">Daftar staff</h2><p className="mt-1 text-xs font-medium text-gray-500">{staffData.length} orang terdaftar, {activeCount} aktif.</p></div>
              <div className="flex gap-2">
                {filters.map((filter) => (
                  <button key={filter} type="button" onClick={() => setActiveFilter(filter)} className={`rounded-full border-2 border-brand-maroon px-4 py-1.5 text-xs font-bold ${activeFilter === filter ? 'bg-brand-maroon text-white' : 'bg-white text-brand-maroon hover:bg-gray-50'}`}>{filter}</button>
                ))}
              </div>
            </div>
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
                          <div><p className="text-sm font-bold text-brand-maroon">{staff.name}</p><p className="text-[10px] font-medium text-gray-500">{staff.role}</p></div>
                        </div>
                      </td>
                      <td className="py-4"><p className="text-sm font-bold text-brand-maroon">{staff.shift}</p><p className="mt-0.5 font-mono text-[10px] text-gray-500">{staff.time}</p></td>
                      <td className="py-4 font-mono text-sm font-medium text-brand-maroon">{staff.tx}</td>
                      <td className="py-4 text-center"><span className={`inline-flex items-center gap-1.5 rounded-full border-2 px-3 py-1.5 text-[9px] font-bold ${staff.status === 'AKTIF' ? 'border-brand-maroon bg-white text-brand-maroon' : 'border-brand-orange bg-[#FCEAE8] text-brand-orange'}`}><span className={`h-1.5 w-1.5 rounded-full ${staff.status === 'AKTIF' ? 'bg-brand-maroon' : 'bg-brand-orange'}`} />{staff.status}</span></td>
                      <td className="py-4 pr-2">
                        <div className="flex justify-end gap-2">
                          <button type="button" onClick={() => editStaff(staff)} aria-label={`Edit ${staff.name}`} title="Edit staff" className="rounded-lg p-2 text-gray-500 hover:bg-[#FCEAE8] hover:text-brand-orange"><Pencil size={16} /></button>
                          <button type="button" onClick={() => setDeletingStaff(staff)} aria-label={`Hapus ${staff.name}`} title="Hapus staff" className="rounded-lg p-2 text-gray-500 hover:bg-red-50 hover:text-red-600"><Trash2 size={16} /></button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {!filteredStaff.length && <p className="py-8 text-center text-sm text-gray-500">Tidak ada staff pada filter ini.</p>}
            </div>
            <p className="mt-4 pl-2 text-[10px] italic text-gray-400">Menghapus staff tidak menghapus transaksi lama yang sudah tercatat atas namanya.</p>
          </div>
        </section>

        <aside className="space-y-6 xl:col-span-1">
          <form onSubmit={addStaff} className="rounded-3xl border-2 border-brand-maroon bg-white p-6 shadow-[4px_4px_0px_#3E1A2B]">
            <h3 className="mb-4 font-display text-lg font-bold text-brand-maroon">Tambah staff</h3>
            <label className="mb-4 block text-[10px] font-bold uppercase tracking-wide text-gray-500">Nama staff
              <input required value={newStaffName} onChange={(event) => setNewStaffName(event.target.value)} placeholder="Contoh: Salsa" className="mt-2 w-full rounded-xl border-2 border-brand-maroon px-4 py-2.5 text-sm font-normal normal-case text-brand-maroon outline-none focus:ring-2 focus:ring-brand-orange" />
            </label>
            <p className="mb-2 text-[10px] font-bold uppercase tracking-wide text-gray-500">Shift</p>
            <div className="mb-5 flex flex-wrap gap-2">
              {shifts.map((shift) => (
                <button key={shift} type="button" onClick={() => setActiveShift(shift)} className={`rounded-full border-2 border-brand-maroon px-4 py-1.5 text-xs font-bold ${activeShift === shift ? 'bg-brand-maroon text-white' : 'bg-white text-brand-maroon'}`}>{shift}</button>
              ))}
            </div>
            {formError && !editingStaff && <p role="alert" className="mb-3 text-xs font-bold text-red-600">{formError}</p>}
            <button type="submit" className="flex w-full items-center justify-center gap-2 rounded-xl border-2 border-brand-maroon bg-brand-orange py-3 text-sm font-bold text-white shadow-[2px_2px_0px_#3E1A2B]"><Plus size={16} /> Simpan staff</button>
          </form>

          <div className="rounded-3xl bg-brand-maroon p-6 text-white shadow-[4px_4px_0px_#3E1A2B]">
            <h4 className="mb-2 text-[10px] font-bold uppercase tracking-wider text-gray-300">Tampil di pilih peran</h4>
            <p className="mb-5 text-xs font-medium leading-relaxed text-gray-200">Staff aktif akan muncul sebagai pilihan nama di layar awal.</p>
            <div className="flex gap-3">
              {staffData.filter((staff) => staff.status === 'AKTIF').slice(0, 6).map((staff) => (
                <span key={staff.id} title={staff.name} className="flex h-8 w-8 items-center justify-center rounded-full border-2 border-brand-maroon bg-[#EBDCA4] text-xs font-bold text-brand-maroon">{staff.initial}</span>
              ))}
            </div>
          </div>
        </aside>
      </div>

      {editingStaff && (
        <Modal title="Edit staff" description="Perubahan langsung tersimpan pada pilihan staff." onClose={() => { setEditingStaff(null); setFormError(''); }}>
          <form onSubmit={saveEdit} className="space-y-4">
            <label className="block text-xs font-bold uppercase tracking-wide text-gray-500">Nama staff
              <input required value={form.name} onChange={(event) => { setForm({ ...form, name: event.target.value }); setFormError(''); }} className="mt-2 w-full rounded-xl border-2 border-brand-maroon bg-white px-3 py-2.5 text-sm font-medium normal-case text-brand-maroon outline-none focus:ring-2 focus:ring-brand-orange" />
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
            {formError && <p role="alert" className="text-xs font-bold text-red-600">{formError}</p>}
            <div className="flex justify-end gap-3 pt-2">
              <button type="button" onClick={() => { setEditingStaff(null); setFormError(''); }} className="rounded-xl border-2 border-brand-maroon bg-white px-4 py-2.5 text-sm font-bold text-brand-maroon">Batal</button>
              <button type="submit" className="rounded-xl border-2 border-brand-maroon bg-brand-orange px-4 py-2.5 text-sm font-bold text-white">Simpan perubahan</button>
            </div>
          </form>
        </Modal>
      )}

      {deletingStaff && (
        <Modal title="Hapus staff?" description={`${deletingStaff.name} akan dihapus dari daftar staff.`} onClose={() => setDeletingStaff(null)}>
          <div className="flex justify-end gap-3">
            <button type="button" onClick={() => setDeletingStaff(null)} className="rounded-xl border-2 border-brand-maroon bg-white px-4 py-2.5 text-sm font-bold text-brand-maroon">Batal</button>
            <button type="button" onClick={deleteStaff} className="rounded-xl border-2 border-red-700 bg-red-600 px-4 py-2.5 text-sm font-bold text-white">Hapus staff</button>
          </div>
        </Modal>
      )}
    </div>
  );
}
