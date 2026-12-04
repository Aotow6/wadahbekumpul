import React, { useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { 
  Home, ShoppingCart, History, Gamepad2, Wallet, 
  BookOpen, Coffee, LogOut, Menu, X, Package
} from 'lucide-react';
import { getUser, logout } from '../utils/api';

export default function StaffLayout() {
  const navigate = useNavigate();
  const user = getUser();
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);

  const menus = [
    { section: 'UTAMA', items: [
      { to: '/staff', icon: <Home size={18}/>, label: 'Beranda', end: true },
      { to: '/staff/kasir', icon: <ShoppingCart size={18}/>, label: 'Kasir' },
      { to: '/staff/riwayat', icon: <History size={18}/>, label: 'Riwayat Saya' },
      { to: '/staff/sewa', icon: <Gamepad2 size={18}/>, label: 'Sewa PlayBox' },
      { to: '/staff/pengeluaran', icon: <Wallet size={18}/>, label: 'Pengeluaran' },
      { to: '/staff/riwayat-pengeluaran', icon: <History size={18}/>, label: 'Riwayat Pengeluaran' },
      { to: '/staff/stok-bahan', icon: <Package size={18}/>, label: 'Stok Bahan' },
    ]},
    { section: 'BANTUAN', items: [
      { to: '/staff/panduan', icon: <BookOpen size={18}/>, label: 'Panduan' },
    ]}
  ];

  return (
    <div className="flex h-screen bg-brand-cream overflow-hidden relative">
      
      {/* OVERLAY GELAP */}
      {isSidebarOpen && (
        <div 
          className="fixed inset-0 bg-black/50 z-40 xl:hidden"
          onClick={() => setIsSidebarOpen(false)}
        ></div>
      )}

      {/* SIDEBAR STAFF */}
      <div className={`fixed inset-y-0 left-0 z-50 w-64 bg-brand-maroon flex flex-col justify-between h-full py-6 px-4 shrink-0 transition-transform duration-300 ease-in-out xl:static xl:translate-x-0 ${
        isSidebarOpen ? 'translate-x-0' : '-translate-x-full'
      }`}>
        
        <div className="flex-1 overflow-y-auto custom-scrollbar pr-1">
          <div className="flex items-center justify-between px-2 mb-8 text-white">
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 bg-brand-orange rounded-lg flex items-center justify-center">
                <Coffee size={18} />
              </div>
              <h1 className="font-bold text-lg leading-tight font-display">Wadah<br/>Berkumpul</h1>
            </div>
            {/* Tombol Close (X) di HP */}
            <button onClick={() => setIsSidebarOpen(false)} className="xl:hidden text-gray-400 hover:text-white">
              <X size={24} />
            </button>
          </div>

          <nav className="space-y-6">
            {menus.map((group, i) => (
              <div key={i}>
                <p className="text-xs font-bold text-gray-400 mb-2 px-2">{group.section}</p>
                <div className="space-y-1">
                  {group.items.map((item, j) => (
                    <NavLink
                      key={j}
                      to={item.to}
                      end={item.end}
                      onClick={() => setIsSidebarOpen(false)}
                      className={({ isActive }) => 
                        `flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm transition-colors ${isActive ? 'bg-brand-orange text-white font-bold' : 'text-gray-300 hover:bg-white/10'}`
                      }
                    >
                      {item.icon}
                      {item.label}
                    </NavLink>
                  ))}
                </div>
              </div>
            ))}
          </nav>
        </div>

        <div className="mt-4 pt-4 border-t border-white/10 shrink-0">
          <div className="flex items-center justify-between bg-white/5 rounded-xl p-3 border border-white/10">
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 bg-brand-orange rounded-full flex items-center justify-center text-white font-bold text-sm">{user?.name?.charAt(0).toUpperCase()}</div>
              <div>
                <p className="text-white text-sm font-bold">{user?.name}</p>
                <p className="text-gray-400 text-xs">Staff</p>
              </div>
            </div>
            <button onClick={async () => { await logout(); navigate('/'); }} className="text-gray-400 hover:text-white">
              <LogOut size={16} />
            </button>
          </div>
        </div>
      </div>

      {/* AREA KONTEN UTAMA */}
      <div className="flex-1 flex flex-col h-full overflow-hidden w-full">
        
        {/* HEADER KHUSUS HP (Hamburger Menu) */}
        <header className="xl:hidden bg-white border-b-2 border-brand-maroon px-4 py-3 flex items-center justify-between sticky top-0 z-30">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 bg-brand-orange rounded-lg flex items-center justify-center text-white">
              <Coffee size={18} />
            </div>
            <span className="font-bold text-brand-maroon font-display text-lg">Wadah Berkumpul</span>
          </div>
          <button onClick={() => setIsSidebarOpen(true)} className="text-brand-maroon p-1">
            <Menu size={28} />
          </button>
        </header>

        <div className="flex-1 overflow-y-auto">
          <Outlet />
        </div>
      </div>

    </div>
  );
}