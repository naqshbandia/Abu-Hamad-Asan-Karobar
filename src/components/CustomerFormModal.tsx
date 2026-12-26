import React, {useEffect, useState} from 'react';
import {createPortal} from 'react-dom';
import {MapPin, X} from 'lucide-react';
import {ContactPickerButton} from './ContactPickerButton';
import {useAppData} from '../context/AppDataContext';
import type {Customer, PageKey} from '../types/business';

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
  const {saveCustomer} = useAppData();
  const [name, setName] = useState('');
  const [address, setAddress] = useState('');
  const [phone, setPhone] = useState('');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    setName(editing?.name ?? '');
    setAddress(editing?.address ?? '');
    setPhone(editing?.phone ?? '');
    setNotes(editing?.notes ?? '');
    setError('');
  }, [open, editing]);

  if (!open || typeof document === 'undefined') return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (!name.trim()) {
      setError('کسٹمر کا نام لکھیں۔');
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
        folderKey,
      });
      onSaved?.(saved);
      onClose();
    } catch {
      setError('محفوظ کرنے میں خرابی ہوئی۔ دوبارہ کوشش کریں۔');
    } finally {
      setSaving(false);
    }
  };

  return createPortal(
    <div
      dir="rtl"
      className="no-print fixed inset-0 z-[95] flex items-end sm:items-center justify-center bg-black/55 backdrop-blur-xs sm:p-4 animate-fade-in"
    >
      <div
        className="w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl bg-white shadow-2xl border border-[#092D26]/10 overflow-hidden"
        role="dialog"
        aria-modal="true"
      >
        <div className="w-10 h-1.5 bg-[#092D26]/15 rounded-full mx-auto mt-2.5 sm:hidden" />
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-[#092D26]/10 bg-[#092D26] text-white">
          <h3 className="text-base font-bold">
            {editing ? 'کسٹمر میں ترمیم' : 'نیا کسٹمر شامل کریں'}
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-white/80 hover:bg-white/10 cursor-pointer"
            aria-label="بند کریں"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-3.5">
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
            <label className="block text-xs font-semibold text-[#092D26] mb-1">
              کسٹمر کا نام <span className="text-red-600">*</span>
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="مثلاً: محمد احمد"
              autoFocus
              className="w-full h-[42px] rounded-xl border border-[#092D26]/20 bg-[#F8F0DF]/35 px-3 text-sm text-[#092D26] placeholder:text-[#092D26]/40 focus:border-[#155C47] focus:bg-white"
            />
          </div>

          <div>
            <label className="text-xs font-semibold text-[#092D26] mb-1 inline-flex items-center gap-1">
              <MapPin className="w-3.5 h-3.5 text-[#8F6E17]" />
              <span>گاؤں / جگہ کا نام (اختیاری)</span>
            </label>
            <input
              type="text"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="مثلاً: چک نمبر 45، محلہ یا شہر"
              className="w-full h-[42px] rounded-xl border border-[#092D26]/20 bg-[#F8F0DF]/35 px-3 text-sm text-[#092D26] placeholder:text-[#092D26]/40 focus:border-[#155C47] focus:bg-white"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#092D26] mb-1">
              موبائل نمبر <span className="text-[#092D26]/50 font-normal">(اختیاری — خالی بھی چھوڑ سکتے ہیں)</span>
            </label>
            <input
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="0300-1234567"
              dir="ltr"
              className="w-full h-[42px] rounded-xl border border-[#092D26]/20 bg-[#F8F0DF]/35 px-3 text-sm text-right font-num text-[#092D26] placeholder:text-[#092D26]/40 focus:border-[#155C47] focus:bg-white"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#092D26] mb-1">
              نوٹ (اختیاری)
            </label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="مختصر نوٹ"
              className="w-full h-[40px] rounded-xl border border-[#092D26]/15 bg-[#F8F0DF]/25 px-3 text-sm text-[#092D26] placeholder:text-[#092D26]/40"
            />
          </div>

          <div className="flex items-center gap-2.5 pt-1">
            <button
              type="submit"
              disabled={saving}
              className="flex-1 h-[44px] rounded-xl bg-[#155C47] hover:bg-[#092D26] text-white font-bold text-sm transition-colors cursor-pointer disabled:opacity-60"
            >
              {saving ? 'محفوظ ہو رہا ہے...' : 'محفوظ کریں'}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="h-[44px] rounded-xl border border-[#092D26]/15 bg-[#F8F0DF] px-4 text-sm font-semibold text-[#092D26] hover:bg-[#F8F0DF]/70 cursor-pointer"
            >
              منسوخ
            </button>
          </div>
        </form>
      </div>
    </div>,
    document.body
  );
};
