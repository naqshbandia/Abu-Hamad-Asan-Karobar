import React, {useMemo, useState} from 'react';
import {createPortal} from 'react-dom';
import {Check, ChevronDown, Search, UserPlus, X} from 'lucide-react';
import {useAppData} from '../context/AppDataContext';
import {useLanguage} from '../i18n/LanguageContext';
import type {Customer} from '../types/business';
import {CustomerFormModal} from './CustomerFormModal';

interface CustomerPickerProps {
  selectedId: string;
  onSelect: (customerId: string) => void;
  label?: string;
  placeholder?: string;
}

export const CustomerPicker: React.FC<CustomerPickerProps> = ({
  selectedId,
  onSelect,
  label,
  placeholder,
}) => {
  const {tr, isEn, dir} = useLanguage();
  const resolvedLabel = label !== undefined ? label : tr('کسٹمر منتخب کریں', 'Select Customer');
  const resolvedPlaceholder =
    placeholder !== undefined ? placeholder : tr('نام یا موبائل سے تلاش کریں...', 'Search by name or phone...');
  const {customers, getCustomerById} = useAppData();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [showNewModal, setShowNewModal] = useState(false);

  const selected = selectedId ? getCustomerById(selectedId) : undefined;

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return customers.slice(0, 60);
    return customers
      .filter(
        (c) =>
          c.name.toLowerCase().includes(q) ||
          c.phone.toLowerCase().includes(q) ||
          c.code.toLowerCase().includes(q)
      )
      .slice(0, 60);
  }, [customers, query]);

  const handleCreated = (c: Customer) => {
    onSelect(c.id);
    setOpen(false);
    setQuery('');
  };

  return (
    <div className="relative">
      {resolvedLabel && <label className="block text-sm font-semibold text-[#092D26] mb-1.5">{resolvedLabel}</label>}

      <div className="flex items-stretch gap-2">
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          className={`flex-1 min-h-[46px] flex items-center justify-between gap-2 rounded-xl border border-[#092D26]/20 bg-white px-3.5 hover:border-[#155C47] transition-colors cursor-pointer ${
            isEn ? 'text-left' : 'text-right'
          }`}
        >
          <div className="min-w-0">
            {selected ? (
              <div className="flex items-center gap-2 truncate">
                <span className="font-semibold text-[#092D26] truncate">{selected.name}</span>
                {selected.phone && (
                  <span className="text-xs text-[#092D26]/60 font-num">{selected.phone}</span>
                )}
              </div>
            ) : (
              <span className="text-sm text-[#092D26]/50">{resolvedPlaceholder}</span>
            )}
          </div>
          <ChevronDown className="w-4 h-4 text-[#092D26]/60 shrink-0" />
        </button>

        <button
          type="button"
          onClick={() => setShowNewModal(true)}
          className="min-h-[46px] px-3.5 rounded-xl bg-[#155C47] text-white hover:bg-[#092D26] inline-flex items-center gap-1.5 text-sm font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer"
          title={tr('نیا کسٹمر', 'New Customer')}
        >
          <UserPlus className="w-4 h-4 shrink-0" />
          <span className="hidden sm:inline">{tr('نیا کسٹمر', 'New Customer')}</span>
        </button>
      </div>

      {open &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            dir={dir}
            className="fixed inset-0 z-[80] flex items-end sm:items-center justify-center bg-black/45 p-0 sm:p-4 animate-fade-in"
          >
          <div className="w-full sm:max-w-lg rounded-t-3xl sm:rounded-2xl bg-white shadow-2xl border border-[#092D26]/10 overflow-hidden max-h-[82dvh] flex flex-col">
            <div className="flex items-center justify-between px-4 py-3.5 bg-[#092D26] text-white">
              <h4 className="font-bold text-base">
                {tr(`مرکزی کسٹمر فہرست (${customers.length})`, `Customer Directory (${customers.length})`)}
              </h4>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="p-2 rounded-lg hover:bg-white/10 cursor-pointer"
                aria-label={tr('بند کریں', 'Close')}
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-2.5 border-b border-[#092D26]/10 bg-[#F8F0DF]/50">
              <div className="relative">
                <Search
                  className={`w-3.5 h-3.5 text-[#092D26]/50 absolute top-1/2 -translate-y-1/2 ${
                    isEn ? 'left-3' : 'right-3'
                  }`}
                />
                <input
                  type="text"
                  autoFocus
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder={tr('نام یا موبائل تلاش کریں...', 'Search name or phone...')}
                  className={`w-full h-[38px] rounded-xl border border-[#092D26]/15 bg-white text-xs sm:text-sm text-[#092D26] ${
                    isEn ? 'pl-8 pr-3' : 'pr-8 pl-3'
                  }`}
                />
              </div>
            </div>

            <div className="overflow-y-auto flex-1 divide-y divide-[#092D26]/8">
              {filtered.length === 0 ? (
                <div className="p-8 text-center">
                  <p className="text-sm text-[#092D26]/65 mb-3">
                    {tr('کوئی کسٹمر نہیں ملا۔', 'No customer found.')}
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setOpen(false);
                      setShowNewModal(true);
                    }}
                    className="inline-flex items-center gap-2 rounded-xl bg-[#155C47] text-white px-4 py-2.5 text-sm font-semibold cursor-pointer"
                  >
                    <UserPlus className="w-4 h-4" />
                    {tr('نیا کسٹمر بنائیں', 'Add New Customer')}
                  </button>
                </div>
              ) : (
                filtered.map((c) => {
                  const active = c.id === selectedId;
                  return (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => {
                        onSelect(c.id);
                        setOpen(false);
                        setQuery('');
                      }}
                      className={`w-full flex items-center justify-between gap-3 px-4 py-3 hover:bg-[#F8F0DF]/65 transition-colors cursor-pointer min-h-[54px] ${
                        isEn ? 'text-left' : 'text-right'
                      } ${active ? 'bg-[#155C47]/8' : ''}`}
                    >
                      <div className="min-w-0">
                        <div className="font-semibold text-[#092D26] truncate">{c.name}</div>
                        <div className="text-xs text-[#092D26]/60 flex items-center gap-1.5">
                          <span className="font-num">{c.code}</span>
                          {c.phone && (
                            <>
                              <span>·</span>
                              <span className="font-num">{c.phone}</span>
                            </>
                          )}
                          {c.address && (
                            <>
                              <span>·</span>
                              <span className="truncate max-w-[160px]">{c.address}</span>
                            </>
                          )}
                        </div>
                      </div>
                      {active && <Check className="w-5 h-5 text-[#155C47] shrink-0" />}
                    </button>
                  );
                })
              )}
            </div>
          </div>
        </div>,
          document.body
        )}

      <CustomerFormModal
        open={showNewModal}
        onClose={() => setShowNewModal(false)}
        onSaved={handleCreated}
      />
    </div>
  );
};
