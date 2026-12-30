import React, {useMemo, useState} from 'react';
import {Edit3, Link2, MapPin, Search, Trash2, UserPlus} from 'lucide-react';
import {useAppData} from '../context/AppDataContext';
import {useLanguage} from '../i18n/LanguageContext';
import type {Customer, PageKey} from '../types/business';
import {describeBalance, formatNumber, getCustomerRoleBadgeClass, getCustomerRoleLabel} from '../utils/format';
import {CustomerFormModal} from './CustomerFormModal';

interface FolderCustomersListProps {
  folderKey: PageKey;
  title: string;
  subtitle?: string;
  /** Customers that belong to this folder (have records or folderKey tag) */
  folderCustomerIds: Set<string>;
  getRowTotals: (customerId: string) => {
    gross: number;
    received: number;
    balance: number;
    extraLabel?: string;
  };
  balanceMode?: 'work' | 'ledger';
  headerAction?: React.ReactNode;
  onSelectCustomer: (customerId: string) => void;
  onEditCustomer?: (customer: Customer) => void;
  onDeleteCustomer?: (customer: Customer) => void;
}

export const FolderCustomersList: React.FC<FolderCustomersListProps> = ({
  folderKey,
  title,
  subtitle,
  folderCustomerIds,
  getRowTotals,
  balanceMode = 'work',
  headerAction,
  onSelectCustomer,
  onEditCustomer,
  onDeleteCustomer,
}) => {
  const {tr, isEn} = useLanguage();
  const {customers, assignCustomerToFolder, notify} = useAppData();
  const [query, setQuery] = useState('');
  const [showNew, setShowNew] = useState(false);
  const [showLinkPicker, setShowLinkPicker] = useState(false);

  const folderCustomers = useMemo(() => {
    const q = query.trim().toLowerCase();
    return customers.filter((c) => {
      const inFolder = folderCustomerIds.has(c.id) || (c.folders?.includes(folderKey) ?? false);
      if (!inFolder) return false;
      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        (c.address || '').toLowerCase().includes(q) ||
        c.phone.toLowerCase().includes(q) ||
        c.code.toLowerCase().includes(q)
      );
    });
  }, [customers, folderCustomerIds, folderKey, query]);

  const otherCustomers = useMemo(
    () =>
      customers.filter(
        (c) => !folderCustomerIds.has(c.id) && !(c.folders?.includes(folderKey) ?? false)
      ),
    [customers, folderCustomerIds, folderKey]
  );

  const handleCreated = (c: Customer) => {
    onSelectCustomer(c.id);
  };

  return (
    <div className="space-y-3.5 animate-enter">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div>
          <h2 className="text-xl font-bold text-[#0B192C]">{title}</h2>
          {subtitle && <p className="text-xs text-[#0B192C]/65 mt-0.5">{subtitle}</p>}
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {headerAction}
          {otherCustomers.length > 0 && (
            <button
              type="button"
              onClick={() => setShowLinkPicker((v) => !v)}
              className="h-[38px] px-3 rounded-xl bg-white border border-[#0B192C]/15 text-[#0B192C] text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-[#F2EFE9] cursor-pointer"
            >
              <Link2 className="w-3.5 h-3.5" />
              <span>{tr('پرانا', 'Existing')}</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setShowNew(true)}
            className="h-[38px] px-3.5 rounded-xl bg-[#1B3B6F] hover:bg-[#0B192C] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <UserPlus className="w-3.5 h-3.5" />
            <span>{tr('نیا کسٹمر', 'New Customer')}</span>
          </button>
        </div>
      </div>

      {/* Optional link existing customer from another folder */}
      {showLinkPicker && otherCustomers.length > 0 && (
        <div className="rounded-2xl bg-white p-3.5 border border-[#C9A962]/50 space-y-2">
          <div className="text-xs font-bold text-[#0B192C]">
            {tr('دوسرے فولڈر کا کسٹمر اس میں شامل کریں:', 'Add a customer from another folder:')}
          </div>
          <div className="flex flex-wrap gap-2">
            {otherCustomers.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={async () => {
                  await assignCustomerToFolder(c.id, folderKey);
                  setShowLinkPicker(false);
                  notify(tr(`${c.name} کو اس فولڈر میں شامل کر دیا گیا۔`, `${c.name} added to this folder.`));
                  onSelectCustomer(c.id);
                }}
                className="px-3 py-1.5 rounded-xl bg-[#F2EFE9] hover:bg-[#C9A962]/40 text-[#0B192C] text-xs font-semibold cursor-pointer"
              >
                + {c.name}
                {c.address ? ` (${c.address})` : ''}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Search Bar (Name, Village, Phone) */}
      <div className="relative">
        <Search
          className={`w-4 h-4 text-[#0B192C]/50 absolute top-1/2 -translate-y-1/2 pointer-events-none ${
            isEn ? 'left-3' : 'right-3'
          }`}
        />
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={tr('نام، گاؤں یا نمبر تلاش کریں...', 'Search name, village, or phone...')}
          className={`w-full h-[40px] rounded-xl border border-[#0B192C]/15 bg-white text-xs sm:text-sm text-[#0B192C] ${
            isEn ? 'pl-9 pr-3' : 'pr-9 pl-3'
          }`}
        />
      </div>

      {/* Customer List */}
      {folderCustomers.length === 0 ? (
        <div className="rounded-2xl bg-white p-8 text-center border border-[#0B192C]/10">
          <p className="text-sm font-semibold text-[#0B192C]">
            {tr('اس فولڈر میں ابھی کوئی کسٹمر نہیں ہے۔', 'No customers in this folder yet.')}
          </p>
          <p className="text-xs text-[#0B192C]/60 mt-1">
            {tr(
              'صرف نام اور گاؤں لکھ کر محفوظ کریں — نمبر ضروری نہیں۔',
              'Save with just name & village — phone number is optional.'
            )}
          </p>
          <button
            type="button"
            onClick={() => setShowNew(true)}
            className="mt-4 h-[42px] px-5 rounded-xl bg-[#1B3B6F] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <UserPlus className="w-4 h-4" />
            <span>{tr('نیا کسٹمر شامل کریں', 'Add New Customer')}</span>
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
          {folderCustomers.map((c) => {
            const totals = getRowTotals(c.id);
            const info = describeBalance(totals.balance, balanceMode);
            return (
              <div
                key={c.id}
                className="rounded-2xl bg-white p-3.5 border border-[#0B192C]/10 hover:border-[#C9A962] shadow-xs transition-all flex items-center justify-between gap-2"
              >
                <button
                  type="button"
                  onClick={() => onSelectCustomer(c.id)}
                  className={`flex-1 min-w-0 ${isEn ? 'text-left' : 'text-right'} flex items-center justify-between gap-2.5 cursor-pointer active:scale-[0.99]`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-10 h-10 rounded-full bg-[#0B192C] text-[#E5CF97] font-bold text-sm flex items-center justify-center shrink-0">
                      {c.name.trim().slice(0, 1) || tr('ک', 'C')}
                    </div>
                    <div className="min-w-0">
                      <div className="font-bold text-sm text-[#0B192C] flex items-center gap-1.5 min-w-0">
                        <span className="truncate">{c.name}</span>
                        {(c.role === 'worker' || c.role === 'contractor') && (
                          <span
                            className={`shrink-0 px-1.5 py-0.5 rounded-md text-[9px] font-bold leading-none ${getCustomerRoleBadgeClass(c.role)}`}
                          >
                            {getCustomerRoleLabel(c.role)}
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-[#0B192C]/60 truncate mt-0.5 flex items-center gap-1.5 flex-wrap">
                        {c.address && (
                          <span className="inline-flex items-center gap-0.5">
                            <MapPin className="w-3 h-3 text-[#8B6D2E]" />
                            {c.address}
                          </span>
                        )}
                        {c.phone && <span className="font-num">{c.phone}</span>}
                        {totals.extraLabel && <span>· {totals.extraLabel}</span>}
                      </div>
                    </div>
                  </div>

                  <div className={`${isEn ? 'text-right' : 'text-left'} shrink-0 space-y-0.5 tabular-nums`}>
                    <div className="text-[11px] font-semibold text-[#1B3B6F]">
                      {tr('وصول', 'Received')}: {formatNumber(totals.received, 0)}
                    </div>
                    <div className={`text-xs font-bold ${info.colorClass}`}>
                      {info.shortLabel}: {info.formattedAbs}
                    </div>
                  </div>
                </button>

                {(onEditCustomer || onDeleteCustomer) && (
                  <div className="flex flex-col gap-1 shrink-0">
                    {onEditCustomer && (
                      <button
                        type="button"
                        onClick={() => onEditCustomer(c)}
                        className="w-8 h-8 rounded-lg bg-[#F2EFE9] text-[#0B192C] hover:bg-[#E5CF97]/60 flex items-center justify-center cursor-pointer transition-colors"
                        aria-label={tr(`${c.name} ترمیم`, `Edit ${c.name}`)}
                        title={tr('ترمیم', 'Edit')}
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                    )}
                    {onDeleteCustomer && (
                      <button
                        type="button"
                        onClick={() => onDeleteCustomer(c)}
                        className="w-8 h-8 rounded-lg bg-red-50 text-red-700 hover:bg-red-100 flex items-center justify-center cursor-pointer transition-colors"
                        aria-label={tr(`${c.name} حذف`, `Delete ${c.name}`)}
                        title={tr('حذف', 'Delete')}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      <CustomerFormModal
        open={showNew}
        folderKey={folderKey}
        onClose={() => setShowNew(false)}
        onSaved={handleCreated}
      />
    </div>
  );
};
