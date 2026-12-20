'use client';
// Controlled shipping-address form with client-side validation (the backend validates again with AddressDto).
import type { Address } from './types';

export const EMPTY_ADDRESS: Address = { fullName: '', line1: '', city: '', country: 'EG', phone: '' };

export function validateAddress(a: Address): Partial<Record<keyof Address, string>> {
  const errors: Partial<Record<keyof Address, string>> = {};
  if (a.fullName.trim().length < 2) errors.fullName = 'Enter your full name';
  if (a.line1.trim().length < 3) errors.line1 = 'Enter your street address';
  if (a.city.trim().length < 2) errors.city = 'Enter your city';
  if (a.country.trim().length < 2) errors.country = 'Enter your country';
  if (!/^\+?[0-9 ()-]{7,20}$/.test(a.phone.trim())) errors.phone = 'Enter a valid phone number';
  return errors;
}

const FIELDS: Array<{ key: keyof Address; label: string; placeholder: string }> = [
  { key: 'fullName', label: 'Full name', placeholder: 'Test User' },
  { key: 'line1', label: 'Address', placeholder: '12 Nile St' },
  { key: 'city', label: 'City', placeholder: 'Cairo' },
  { key: 'country', label: 'Country', placeholder: 'EG' },
  { key: 'phone', label: 'Phone', placeholder: '+201000000000' },
];

export default function AddressForm({
  value,
  onChange,
  errors,
}: {
  value: Address;
  onChange: (a: Address) => void;
  errors: Partial<Record<keyof Address, string>>;
}) {
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      {FIELDS.map((f) => (
        <label key={f.key} className={`text-sm ${f.key === 'line1' ? 'sm:col-span-2' : ''}`}>
          <span className="font-medium">{f.label}</span>
          <input
            className={`mt-1 w-full rounded border px-3 py-2 ${errors[f.key] ? 'border-red-400' : 'border-slate-300'}`}
            value={value[f.key]}
            placeholder={f.placeholder}
            onChange={(e) => onChange({ ...value, [f.key]: e.target.value })}
          />
          {errors[f.key] && <span className="text-xs text-red-600">{errors[f.key]}</span>}
        </label>
      ))}
    </div>
  );
}
