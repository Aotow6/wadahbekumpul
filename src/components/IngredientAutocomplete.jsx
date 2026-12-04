import React, { useEffect, useState } from 'react';
import { api } from '../utils/api';

export default function IngredientAutocomplete({
  id,
  value,
  onChange,
  onSelect,
  selectedIngredient,
  placeholder,
  className,
}) {
  const [result, setResult] = useState({ query: '', suggestions: [], error: '' });
  const query = value.trim();
  const suggestions = result.query === query ? result.suggestions : [];
  const error = result.query === query ? result.error : '';

  useEffect(() => {
    const searchQuery = value.trim();
    if (searchQuery.length < 2 || selectedIngredient) return undefined;

    let active = true;
    const timer = setTimeout(() => {
      api(`/ingredients/suggestions?q=${encodeURIComponent(searchQuery)}`)
        .then((items) => {
          if (active) setResult({ query: searchQuery, suggestions: items, error: '' });
        })
        .catch((err) => {
          if (active) setResult({ query: searchQuery, suggestions: [], error: err.message });
        });
    }, 200);

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [value, selectedIngredient]);

  return (
    <div className="relative">
      <input
        id={id}
        autoComplete="off"
        value={value}
        onChange={(event) => {
          onChange(event.target.value);
          onSelect(null);
        }}
        placeholder={placeholder}
        className={className}
      />
      {suggestions.length > 0 && !selectedIngredient && (
        <ul className="absolute z-20 mt-1 max-h-52 w-full overflow-y-auto rounded-xl border-2 border-brand-maroon bg-white shadow-lg">
          {suggestions.map((item) => (
            <li key={item.id}>
              <button
                type="button"
                onClick={() => {
                  onChange(item.name);
                  onSelect(item);
                }}
                className="flex w-full items-center justify-between gap-3 border-b border-gray-100 px-3 py-2.5 text-left last:border-0 hover:bg-[#FDF8E8]"
              >
                <span className="text-sm font-bold text-brand-maroon">{item.name}</span>
                <span className="shrink-0 text-xs text-gray-500">
                  {item.pack_size ? `${Number(item.pack_size).toLocaleString('id-ID')} ${item.unit} / kemasan` : item.unit}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {error && !selectedIngredient && <p role="alert" className="mt-1 text-xs text-red-700">Rekomendasi bahan gagal dimuat: {error}</p>}
      {!error && result.query === query && query.length >= 2 && !selectedIngredient && suggestions.length === 0 && (
        <p className="mt-1 text-xs text-gray-500">Tidak ada nama yang cocok; bahan baru akan ditambahkan ke daftar.</p>
      )}
    </div>
  );
}
