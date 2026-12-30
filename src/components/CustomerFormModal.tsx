import React, {useEffect, useRef, useState} from 'react';
import {createPortal} from 'react-dom';
import {MapPin, X} from 'lucide-react';
import {ContactPickerButton} from './ContactPickerButton';
import {useAppData} from '../context/AppDataContext';
import {useLanguage} from '../i18n/LanguageContext';
import type {Customer, CustomerRole, PageKey} from '../types/business';

interface CustomerFormModalProps {
  open: boolean;
  editing?: Customer | null;
  folderKey?: PageKey;
  onClose: () => void;
  onSaved?: (customer: Customer) => void;
}

export const CustomerFormModal: React.FC<CustomerFormModalProps> = ({
  open,
  editing,
  folderKey,
  onClose,
  onSaved,
}) => {
  const {dir, tr} = useLanguage();
  const {saveCustomer} = useAppData();
  const [name, setName] = useState('');
  const [address, setAddress] = useState('');
  const [phone, setPhone] = useState('');
  const [notes, setNotes] = useState('');
  const [role, setRole] = useState<CustomerRole>(folderKey === 'labour' ? 'worker' : 'customer');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const addressRef = useRef<HTMLInputElement>(null);
  const phoneRef = useRef<HTMLInputElement>(null);
  const notesRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    setName(editing?.name ?? '');
    setAddress(editing?.address ?? '');
    setPhone(editing?.phone ?? '');
    setNotes(editing?.notes ?? '');
    setRole(editing?.role ?? (folderKey === 'labour' ? 'worker' : 'customer'));
    setError('');
  }, [open, editing, folderKey]);

  if (!open || typeof document === 'undefined') return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (!name.trim()) {
      setError(tr('کسٹمر کا نام لکھیں۔', 'Please enter customer name.'));
      return;
    }
    setSaving(true);
    setError('');
    try {
      const saved = await saveCustomer({
        id: editing?.id,
        name: name.trim(),
        address: address.trim(),
        phone: phone.trim(),
        notes: notes.trim(),
        role,
        folderKey,
      });
      onSaved?.(saved);
      onClose();
    } catch {
      setError(tr('محفوظ کرنے میں خرابی ہوئی۔ دوبارہ کوشش کریں۔', 'Could not save. Please try again.'));
    } finally {
      setSaving(false);
    }
  };

  return createPortal(
    <div
      dir={dir}
      className="no-print fixed inset-0 z-[95] flex items-end sm:items-center justify-center bg-black/55 backdrop-blur-xs sm:p-4 overflow-y-auto animate-fade-in"
    >
      <div
        className="w-full sm:max-w-md max-h-[92dvh] flex flex-col rounded-t-3xl sm:rounded-2xl bg-white shadow-2xl border border-[#0B192C]/10 overflow-hidden"
        role="dialog"
        aria-modal="true"
      >
        <div className="w-10 h-1.5 bg-[#0B192C]/15 rounded-full mx-auto mt-2.5 sm:hidden shrink-0" />
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-[#0B192C]/10 bg-[#0B192C] text-white shrink-0">
          <h3 className="text-base font-bold">
            {editing
              ? tr('کسٹمر میں ترمیم', 'Edit Customer')
              : tr('نیا کسٹمر شامل کریں', 'Add New Customer')}
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-white/80 hover:bg-white/10 cursor-pointer"
            aria-label={tr('بند کریں', 'Close')}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 pb-7 space-y-3.5 overflow-y-auto">
          {!editing && (
            <ContactPickerButton
              variant="full"
              onPick={(c) => {
                if (c.name) setName(c.name);
                if (c.phone) setPhone(c.phone);
                setError('');
              }}
            />
          )}

          {error && (
            <div className="rounded-xl bg-red-50 border border-red-200 px-3 py-2 text-xs text-red-800">
              {error}
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-[#0B192C] mb-1">
              {tr('کسٹمر کا نام', 'Customer Name')} <span className="text-red-600">*</span>
            </label>
            <input
              type="text"
              enterKeyHint="next"
              value={name}
              onChange={(e) => setName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  addressRef.current?.focus();
                }
              }}
              placeholder={tr('مثلاً: محمد احمد', 'e.g. Muhammad Ahmad')}
              autoFocus
              className="w-full h-[44px] rounded-xl border border-[#0B192C]/20 bg-[#F2EFE9]/35 px-3 text-sm text-[#0B192C] placeholder:text-[#0B192C]/40 focus:border-[#1B3B6F] focus:bg-white"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#0B192C] mb-1.5">
              {tr('حیثیت / قسم منتخب کریں', 'Select Role / Type')}
            </label>
            <div className="grid grid-cols-3 gap-1.5">
              {(
                [
                  {k: 'customer', label: tr('کسٹمر', 'Customer')},
                  {k: 'worker', label: tr('مزدور', 'Worker')},
                  {k: 'contractor', label: tr('ٹھیکے دار', 'Contractor')},
                ] as const
              ).map((opt) => (
                <button
                  key={opt.k}
                  type="button"
                  onClick={() => setRole(opt.k)}
                  className={`h-[38px] rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                    role === opt.k
                      ? opt.k === 'contractor'
                        ? 'bg-[#C9A962] text-[#0B192C] border-[#C9A962] shadow-xs'
                        : opt.k === 'worker'
                        ? 'bg-[#0B192C] text-[#E5CF97] border-[#0B192C] shadow-xs'
                        : 'bg-[#1B3B6F] text-white border-[#1B3B6F] shadow-xs'
                      : 'bg-[#F2EFE9]/40 text-[#0B192C]/75 border-[#0B192C]/15 hover:bg-[#F2EFE9]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="text-xs font-semibold text-[#0B192C] mb-1 inline-flex items-center gap-1">
              <MapPin className="w-3.5 h-3.5 text-[#8B6D2E]" />
              <span>{tr('گاؤں / جگہ کا نام (اختیاری)', 'Village / Address (Optional)')}</span>
            </label>
            <input
              ref={addressRef}
              type="text"
              enterKeyHint="next"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  phoneRef.current?.focus();
                }
              }}
              placeholder={tr('مثلاً: چک نمبر 45، محلہ یا شہر', 'e.g. Street, Village, or City')}
              className="w-full h-[44px] rounded-xl border border-[#0B192C]/20 bg-[#F2EFE9]/35 px-3 text-sm text-[#0B192C] placeholder:text-[#0B192C]/40 focus:border-[#1B3B6F] focus:bg-white"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#0B192C] mb-1">
              {tr('موبائل نمبر', 'Phone Number')}{' '}
              <span className="text-[#0B192C]/50 font-normal">
                {tr('(اختیاری — خالی بھی چھوڑ سکتے ہیں)', '(Optional)')}
              </span>
            </label>
            <input
              ref={phoneRef}
              type="tel"
              inputMode="numeric"
              pattern="[0-9]*"
              enterKeyHint="next"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  notesRef.current?.focus();
                }
              }}
              placeholder="0300-1234567"
              dir="ltr"
              className="w-full h-[44px] rounded-xl border border-[#0B192C]/20 bg-[#F2EFE9]/35 px-3 text-sm text-right font-num text-[#0B192C] placeholder:text-[#0B192C]/40 focus:border-[#1B3B6F] focus:bg-white"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#0B192C] mb-1">
              {tr('نوٹ (اختیاری)', 'Note (Optional)')}
            </label>
            <input
              ref={notesRef}
              type="text"
              enterKeyHint="done"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder={tr('مختصر نوٹ', 'Short note')}
              className="w-full h-[42px] rounded-xl border border-[#0B192C]/15 bg-[#F2EFE9]/25 px-3 text-sm text-[#0B192C] placeholder:text-[#0B192C]/40"
            />
          </div>

          <div className="flex items-center gap-2.5 pt-1">
            <button
              type="submit"
              disabled={saving}
              className="flex-1 h-[44px] rounded-xl bg-[#1B3B6F] hover:bg-[#0B192C] text-white font-bold text-sm transition-colors cursor-pointer disabled:opacity-60"
            >
              {saving ? tr('محفوظ ہو رہا ہے...', 'Saving...') : tr('محفوظ کریں', 'Save')}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="h-[44px] rounded-xl border border-[#0B192C]/15 bg-[#F2EFE9] px-4 text-sm font-semibold text-[#0B192C] hover:bg-[#F2EFE9]/70 cursor-pointer"
            >
              {tr('منسوخ', 'Cancel')}
            </button>
          </div>
        </form>
      </div>
    </div>,
    document.body
  );
};
