import React from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';

// --- LAYOUT ---
import AdminLayout from './components/AdminLayout';
import StaffLayout from './components/StaffLayout';

// --- HALAMAN UMUM ---
import Login from './pages/Login';

// --- HALAMAN STAFF ---
import StaffBeranda from './pages/staff/StaffBeranda';
import StaffKasir from './pages/staff/StaffKasir';
import StaffRiwayat from './pages/staff/StaffRiwayat';
import StaffSewa from './pages/staff/StaffSewa';
import StaffPengeluaran from './pages/staff/StaffPengeluaran';
import StaffPanduan from './pages/staff/StaffPanduan';
import ExpenseHistory from './pages/ExpenseHistory';
import Inventory from './pages/Inventory';

// --- HALAMAN ADMIN ---
import AdminBeranda from './pages/admin/AdminBeranda';
import AdminDaftarMenu from './pages/admin/AdminDaftarMenu';
import AdminTambahMenu from './pages/admin/AdminTambahMenu';
import AdminDaftarBahan from './pages/admin/AdminDaftarBahan';
import AdminKasirAkhir from './pages/admin/AdminKasirAkhir';
import AdminRiwayatKasirAkhir from './pages/admin/AdminRiwayatKasirAkhir';
import AdminLaporan from './pages/admin/AdminLaporan';
import AdminKelolaStaff from './pages/admin/AdminKelolaStaff';
import AdminKasir from './pages/admin/AdminKasir';
import AdminRiwayat from './pages/admin/AdminRiwayat';
import AdminSewa from './pages/admin/AdminSewa';
import AdminPengeluaran from './pages/admin/AdminPengeluaran';
import AdminPanduan from './pages/admin/AdminPanduan';
import AdminTarifPlayBox from './pages/admin/AdminTarifPlayBox';
import AdminRiwayatPlayBox from './pages/admin/AdminRiwayatPlayBox';

import { getToken, getUser } from './utils/api';

function RequireAuth({ role, children }) {
  const user = getUser();
  if (!getToken() || !user || user.role !== role) return <Navigate to="/" replace />;
  return children;
}

export default function App() {
  return (
    <Routes>
      {/* 1. Halaman Login / Pilih Peran */}
      <Route path="/" element={<Login />} />

      {/* 2. RUTE ADMIN */}
      <Route path="/admin" element={<RequireAuth role="admin"><AdminLayout /></RequireAuth>}>
        <Route index element={<AdminBeranda />} />
        <Route path="kasir" element={<AdminKasir />} />
        <Route path="riwayat" element={<AdminRiwayat />} />
        <Route path="riwayat-playbox" element={<AdminRiwayatPlayBox />} />
        <Route path="sewa" element={<AdminSewa />} />
        <Route path="pengeluaran" element={<AdminPengeluaran />} />
        <Route path="riwayat-pengeluaran" element={<ExpenseHistory />} />
        <Route path="stok-bahan" element={<Inventory />} />
        
        {/* Halaman yang udah selesai */}
        <Route path="daftar-menu" element={<AdminDaftarMenu />} />
        <Route path="daftar-bahan" element={<AdminDaftarBahan />} />
        <Route path="tambah-menu" element={<AdminTambahMenu />} />
        <Route path="kasir-akhir" element={<AdminKasirAkhir />} />
        <Route path="riwayat-kasir-akhir" element={<AdminRiwayatKasirAkhir />} />
        <Route path="tarif-playbox" element={<AdminTarifPlayBox />} />
        <Route path="laporan" element={<AdminLaporan />} />
        <Route path="kelola-staff" element={<AdminKelolaStaff />} />
        
        <Route path="panduan" element={<AdminPanduan />} />
      </Route>

      {/* 3. RUTE STAFF */}
      <Route path="/staff" element={<RequireAuth role="staff"><StaffLayout /></RequireAuth>}>
        <Route index element={<StaffBeranda />} />
        <Route path="kasir" element={<StaffKasir />} />
        <Route path="riwayat" element={<StaffRiwayat />} />
        <Route path="sewa" element={<StaffSewa />} />
        <Route path="pengeluaran" element={<StaffPengeluaran />} />
        <Route path="riwayat-pengeluaran" element={<ExpenseHistory />} />
        <Route path="stok-bahan" element={<Inventory />} />
        <Route path="panduan" element={<StaffPanduan />} />
      </Route>
      
      {/* 4. Redirect jika URL tidak ditemukan */}
      <Route path="*" element={<Navigate to="/" />} />
    </Routes>
  );
}