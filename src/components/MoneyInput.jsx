import React, { useLayoutEffect, useRef } from 'react';

const formatThousands = (value) =>
  value === '' || value === null || value === undefined ? '' : Number(value).toLocaleString('id-ID');

export default function MoneyInput({ value, onChange, maxDigits = 12, className = '', ...props }) {
  const inputRef = useRef(null);
  const digitsBeforeCaret = useRef(null);

  const handleChange = (event) => {
    const raw = event.target.value;
    const caret = event.target.selectionStart ?? raw.length;
    digitsBeforeCaret.current = raw.slice(0, caret).replace(/\D/g, '').length;
    const digits = raw.replace(/\D/g, '').slice(0, maxDigits);
    onChange(digits === '' ? '' : Number(digits));
  };

  useLayoutEffect(() => {
    const input = inputRef.current;
    if (!input || digitsBeforeCaret.current === null) return;
    if (document.activeElement === input) {
      let seen = 0;
      let index = 0;
      while (index < input.value.length && seen < digitsBeforeCaret.current) {
        if (/\d/.test(input.value[index])) seen += 1;
        index += 1;
      }
      input.setSelectionRange(index, index);
    }
    digitsBeforeCaret.current = null;
  });

  return (
    <input
      {...props}
      ref={inputRef}
      type="text"
      inputMode="numeric"
      autoComplete="off"
      value={formatThousands(value)}
      onChange={handleChange}
      className={className}
    />
  );
}