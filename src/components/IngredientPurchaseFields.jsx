import React from 'react';
import IngredientAutocomplete from './IngredientAutocomplete';

const units = [
  { value: 'gram', label: 'gram (g)' },
  { value: 'ml', label: 'mililiter (ml)' },
  { value: 'pcs', label: 'pcs' },
];

export default function IngredientPurchaseFields({
  name,
  onNameChange,
  onSelectIngredient,
  selectedIngredient,
  packageCount,
  onPackageCountChange,
  packSize,
  onPackSizeChange,
  unit,
  onUnitChange,
}) {
  return (
    <section className="mb-6 rounded-2xl border-2 border-brand-maroon bg-[#FDF8E8] p-4">
      <h3 className="mb-3 text-sm font-bold text-brand-maroon">Detail bahan yang dibeli</h3>
      <label htmlFor="expense-purchase-name" className="mb-2 block text-[10px] font-bold uppercase tracking-wide text-gray-500 md:text-xs">
        Nama bahan / kemasan
      </label>
      <IngredientAutocomplete
        id="expense-purchase-name"
        value={name}
        onChange={onNameChange}
        onSelect={onSelectIngredient}
        selectedIngredient={selectedIngredient}
        placeholder="Cari atau masukkan nama bahan"
        className="w-full rounded-xl border-2 border-brand-maroon bg-white px-4 py-2.5 text-sm"
      />
      <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
        <label className="text-[10px] font-bold uppercase tracking-wide text-gray-500 md:text-xs">
          Jumlah kemasan
          <input
            type="number"
            min="1"
            step="1"
            value={packageCount}
            onChange={(event) => onPackageCountChange(event.target.value)}
            className="mt-2 w-full rounded-xl border-2 border-brand-maroon bg-white px-3 py-2.5 text-sm font-mono"
          />
        </label>
        <label className="text-[10px] font-bold uppercase tracking-wide text-gray-500 md:text-xs">
          Isi per kemasan
          <input
            type="number"
            min="0.001"
            step="any"
            value={packSize}
            disabled={Boolean(selectedIngredient)}
            onChange={(event) => onPackSizeChange(event.target.value)}
            placeholder="1000"
            className="mt-2 w-full rounded-xl border-2 border-brand-maroon bg-white px-3 py-2.5 text-sm font-mono disabled:bg-gray-100 disabled:text-gray-500"
          />
        </label>
        <label className="text-[10px] font-bold uppercase tracking-wide text-gray-500 md:text-xs">
          Satuan
          <select
            value={unit}
            disabled={Boolean(selectedIngredient)}
            onChange={(event) => onUnitChange(event.target.value)}
            className="mt-2 w-full rounded-xl border-2 border-brand-maroon bg-white px-3 py-2.5 text-sm disabled:bg-gray-100"
          >
            {units.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
          </select>
        </label>
      </div>
      <p className="mt-3 text-xs text-gray-600">
        Pilih rekomendasi untuk memakai nama dan satuan bahan yang sudah ada. Harga per kemasan dihitung dari nominal pengeluaran ÷ jumlah kemasan.
      </p>
    </section>
  );
}
