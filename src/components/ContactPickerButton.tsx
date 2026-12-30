import React, {useMemo, useRef, useState} from 'react';
import {createPortal} from 'react-dom';
import {Check, Contact, Phone, Search, ShieldCheck, Upload, X} from 'lucide-react';
import {useLanguage} from '../i18n/LanguageContext';

export interface PickedContact {
  name: string;
  phone: string;
}

interface ContactsNavigator extends Navigator {
  contacts?: {
    select: (
      properties: Array<'name' | 'tel'>,
      options?: {multiple?: boolean}
    ) => Promise<Array<{name?: string[]; tel?: string[]}>>;
  };
}

function decodeQuotedPrintableUtf8(input: string): string {
  const bytes: number[] = [];
  for (let i = 0; i < input.length; i++) {
    if (input[i] === '=' && i + 2 < input.length) {
      const hex = input.slice(i + 1, i + 3);
      if (/^[0-9A-Fa-f]{2}$/.test(hex)) {
        bytes.push(parseInt(hex, 16));
        i += 2;
        continue;
      }
    }
    bytes.push(input.charCodeAt(i) & 0xff);
  }
  try {
    return new TextDecoder('utf-8').decode(new Uint8Array(bytes));
  } catch {
    return input;
  }
}

/** Parse Android / iOS vCard (.vcf) files including UTF-8 & Quoted-Printable Urdu names */
function parseVCardContacts(rawText: string): PickedContact[] {
  // Unfold soft line breaks (RFC 6350 + quoted-printable trailing "=")
  const unfolded = rawText
    .replace(/=\r?\n/g, '')
    .replace(/\r?\n[ \t]/g, '');

  const cards = unfolded.split(/BEGIN:VCARD/i).slice(1);
  const results: PickedContact[] = [];
  const seen = new Set<string>();

  for (const card of cards) {
    const lines = card.split(/\r?\n/);
    let fn = '';
    let nField = '';
    const phones: string[] = [];

    for (const line of lines) {
      if (/^END:VCARD/i.test(line)) break;
      const colonIdx = line.indexOf(':');
      if (colonIdx === -1) continue;
      const meta = line.slice(0, colonIdx).toUpperCase();
      let value = line.slice(colonIdx + 1).trim();
      if (!value) continue;

      if (meta.includes('ENCODING=QUOTED-PRINTABLE')) {
        value = decodeQuotedPrintableUtf8(value);
      }

      if (meta === 'FN' || meta.startsWith('FN;')) {
        if (!fn) fn = value.trim();
      } else if (meta === 'N' || meta.startsWith('N;')) {
        if (!nField) {
          const parts = value
            .split(';')
            .map((p) => p.trim())
            .filter(Boolean);
          nField = parts.reverse().join(' ').trim();
        }
      } else if (meta === 'TEL' || meta.startsWith('TEL;')) {
        const cleaned = value.replace(/[^\d+\-\s()]/g, '').trim();
        if (cleaned) phones.push(cleaned);
      }
    }

    const name = (fn || nField || phones[0] || '').trim();
    const phone = phones[0] ?? '';
    if (!name && !phone) continue;

    const dedupeKey = `${name.toLowerCase()}|${phone.replace(/\D/g, '')}`;
    if (seen.has(dedupeKey)) continue;
    seen.add(dedupeKey);

    results.push({name, phone});
  }

  return results.sort((a, b) => a.name.localeCompare(b.name, 'ur'));
}

function normalizePhone(raw: string): string {
  return raw.replace(/\s+/g, ' ').trim();
}

function canUseNativeContactPicker(): boolean {
  if (typeof navigator === 'undefined') return false;
  const nav = navigator as ContactsNavigator;
  return Boolean(nav.contacts && typeof nav.contacts.select === 'function');
}

interface ContactPickerButtonProps {
  /** Called when a single contact is picked */
  onPick: (contact: PickedContact) => void;
  /** Optional bulk handler when user selects multiple contacts to create khatas at once */
  onPickMultiple?: (contacts: PickedContact[]) => Promise<void> | void;
  /** Visual variant: full button inside modal, or compact icon button in toolbar */
  variant?: 'full' | 'compact';
  className?: string;
}

export const ContactPickerButton: React.FC<ContactPickerButtonProps> = ({
  onPick,
  onPickMultiple,
  variant = 'full',
  className = '',
}) => {
  const {tr, dir, isEn} = useLanguage();
  const [stage, setStage] = useState<'closed' | 'permission' | 'list'>('closed');
  const [list, setList] = useState<PickedContact[]>([]);
  const [query, setQuery] = useState('');
  const [selectedKeys, setSelectedKeys] = useState<Set<string>>(new Set());
  const [statusMsg, setStatusMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const vcfInputRef = useRef<HTMLInputElement | null>(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return list;
    return list.filter(
      (c) => c.name.toLowerCase().includes(q) || c.phone.toLowerCase().includes(q)
    );
  }, [list, query]);

  const closeAll = () => {
    setStage('closed');
    setQuery('');
    setSelectedKeys(new Set());
    setStatusMsg('');
  };

  const handleOpenPermission = (e: React.MouseEvent) => {
    e.stopPropagation();
    setStatusMsg('');
    setStage('permission');
  };

  const handleAllow = async () => {
    setStatusMsg('');
    // Try native Android Chrome / Edge Contact Picker API directly inside user click gesture
    if (canUseNativeContactPicker()) {
      try {
        const nav = navigator as ContactsNavigator;
        const picked = await nav.contacts!.select(['name', 'tel'], {
          multiple: Boolean(onPickMultiple),
        });
        if (!picked || picked.length === 0) {
          closeAll();
          return;
        }
        const mapped: PickedContact[] = picked
          .map((item) => ({
            name: (item.name?.[0] ?? item.tel?.[0] ?? '').trim(),
            phone: normalizePhone(item.tel?.[0] ?? ''),
          }))
          .filter((c) => c.name || c.phone);

        if (mapped.length === 0) {
          setStatusMsg(tr('منتخب کنٹیکٹ میں نام یا نمبر نہیں ملا۔', 'No name or phone number found in the selected contact.'));
          return;
        }
        if (mapped.length === 1) {
          closeAll();
          onPick(mapped[0]);
          return;
        }
        // Multiple contacts selected — let user pick one or create all khatas
        setList(mapped);
        setSelectedKeys(new Set(mapped.map((c) => `${c.name}|${c.phone}`)));
        setStage('list');
        return;
      } catch (err) {
        const errName = err instanceof Error ? err.name : '';
        if (errName === 'AbortError') {
          closeAll();
          return;
        }
        // Cross-origin iframe / SecurityError / unsupported option fallback
        setStatusMsg(
          tr(
            'اس براؤزر یا پریویو ونڈو میں ڈائریکٹ کنٹیکٹس بند ہیں۔ براہِ کرم نیچے سے کنٹیکٹس فائل (.vcf) منتخب کریں، یا یہ ایپ کروم/ہوم اسکرین پر کھول کر دوبارہ الاؤ کریں۔',
            'Direct contacts access is blocked in this browser or preview window. Please select a contacts file (.vcf) below, or open the app in Chrome / Home Screen and allow again.'
          )
        );
        return;
      }
    }

    // Fallback when native Contact Picker API is unavailable (e.g. desktop / iOS Safari)
    setStatusMsg(
      tr(
        'اس ڈیوائس پر ڈائریکٹ کنٹیکٹس بٹن سپورٹ نہیں ہے۔ نیچے سے کنٹیکٹس فائل (.vcf) منتخب کریں تاکہ تمام نام اور نمبر یہاں کھل سکیں۔',
        'Direct contacts picker is not supported on this device. Select a contacts file (.vcf) below to load all names and numbers here.'
      )
    );
  };

  const handleVcfFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = parseVCardContacts(text);
      if (parsed.length === 0) {
        setStatusMsg(tr('اس فائل میں کوئی کنٹیکٹ نمبر نہیں ملا۔', 'No contact numbers found in this file.'));
        return;
      }
      setList(parsed);
      setQuery('');
      setSelectedKeys(new Set());
      setStatusMsg('');
      setStage('list');
    } catch {
      setStatusMsg(tr('کنٹیکٹس فائل پڑھنے میں مسئلہ پیش آیا۔', 'Could not read the contacts file.'));
    }
  };

  const toggleSelect = (key: string) => {
    setSelectedKeys((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const handleConfirmMultiple = async () => {
    if (!onPickMultiple || selectedKeys.size === 0) return;
    const chosen = list.filter((c) => selectedKeys.has(`${c.name}|${c.phone}`));
    if (chosen.length === 0) return;
    setBusy(true);
    try {
      await onPickMultiple(chosen);
      closeAll();
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      {variant === 'compact' ? (
        <button
          type="button"
          onClick={handleOpenPermission}
          className={`h-[38px] px-2.5 rounded-xl bg-white border border-[#155C47]/35 text-[#155C47] text-xs font-bold inline-flex items-center gap-1 hover:bg-emerald-50 cursor-pointer shrink-0 ${className}`}
          aria-label={tr('فون کنٹیکٹس سے کسٹمر منتخب کریں', 'Select customer from phone contacts')}
          title={tr('فون کنٹیکٹس سے منتخب کریں', 'Select from phone contacts')}
        >
          <Contact className="w-4 h-4 shrink-0" />
          <span className="hidden sm:inline">{tr('کنٹیکٹس', 'Contacts')}</span>
        </button>
      ) : (
        <button
          type="button"
          onClick={handleOpenPermission}
          className={`w-full h-[42px] rounded-xl bg-emerald-50 hover:bg-emerald-100 border border-[#155C47]/35 text-[#155C47] text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer transition-colors ${className}`}
        >
          <Contact className="w-4 h-4 shrink-0" />
          <span>{tr('فون کنٹیکٹس سے نام اور نمبر منتخب کریں', 'Pick name & phone from contacts')}</span>
        </button>
      )}

      <input
        ref={vcfInputRef}
        type="file"
        accept=".vcf,text/vcard,text/x-vcard"
        onChange={handleVcfFile}
        className="hidden"
      />

      {stage !== 'closed' &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            dir={dir}
            className="no-print fixed inset-0 z-[110] flex items-end sm:items-center justify-center bg-black/55 backdrop-blur-xs sm:p-4 animate-fade-in"
          >
            {stage === 'permission' && (
              <div
                className="w-full sm:max-w-sm rounded-t-3xl sm:rounded-2xl bg-white shadow-2xl border border-[#092D26]/10 overflow-hidden"
                role="dialog"
                aria-modal="true"
              >
                <div className="w-10 h-1.5 bg-[#092D26]/15 rounded-full mx-auto mt-2.5 sm:hidden" />
                <div className="p-5 text-center space-y-3">
                  <div className="w-14 h-14 mx-auto rounded-2xl bg-emerald-50 border border-[#155C47]/25 text-[#155C47] flex items-center justify-center">
                    <ShieldCheck className="w-7 h-7" />
                  </div>
                  <h3 className="text-base sm:text-lg font-bold text-[#092D26]">
                    {tr('کنٹیکٹس کی اجازت', 'Contacts Permission')}
                  </h3>
                  <p className="text-xs sm:text-sm text-[#092D26]/75 leading-relaxed">
                    {tr(
                      'کیا آپ اپنے موبائل کے کنٹیکٹس (نام اور نمبر) دکھانے کی اجازت دیتے ہیں تاکہ آپ اپنی مرضی کا نام اور نمبر چُن کر کھاتہ بنا سکیں؟',
                      'Allow access to your phone contacts (names & numbers) so you can quickly pick and create a customer ledger?'
                    )}
                  </p>

                  {statusMsg && (
                    <div
                      className={`rounded-xl bg-[#F8F0DF] border border-[#D4AF37]/60 px-3 py-2 text-xs text-[#092D26] leading-relaxed ${
                        isEn ? 'text-left' : 'text-right'
                      }`}
                    >
                      {statusMsg}
                    </div>
                  )}

                  <div className="space-y-2 pt-1">
                    <button
                      type="button"
                      onClick={handleAllow}
                      className="w-full h-[44px] rounded-xl bg-[#155C47] hover:bg-[#092D26] text-white font-bold text-sm inline-flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <Contact className="w-4 h-4" />
                      <span>{tr('الاؤ کریں (Allow)', 'Allow')}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => vcfInputRef.current?.click()}
                      className="w-full h-[42px] rounded-xl bg-[#F8F0DF] hover:bg-[#E4C56E]/50 border border-[#D4AF37]/60 text-[#092D26] font-bold text-xs sm:text-sm inline-flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <Upload className="w-4 h-4" />
                      <span>
                        {tr(
                          'کنٹیکٹس فائل (.vcf) سے تمام نمبر دکھائیں',
                          'Load contacts from file (.vcf)'
                        )}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={closeAll}
                      className="w-full h-[40px] rounded-xl border border-[#092D26]/15 text-[#092D26]/75 text-xs sm:text-sm font-semibold hover:bg-[#F8F0DF]/50 cursor-pointer"
                    >
                      {tr('منسوخ کریں', 'Cancel')}
                    </button>
                  </div>
                </div>
              </div>
            )}

            {stage === 'list' && (
              <div
                className="w-full sm:max-w-md max-h-[85dvh] flex flex-col rounded-t-3xl sm:rounded-2xl bg-white shadow-2xl border border-[#092D26]/10 overflow-hidden"
                role="dialog"
                aria-modal="true"
              >
                <div className="w-10 h-1.5 bg-[#092D26]/15 rounded-full mx-auto mt-2.5 sm:hidden shrink-0" />
                <div className="flex items-center justify-between px-4 py-3 bg-[#092D26] text-white shrink-0">
                  <div>
                    <h3 className="text-sm sm:text-base font-bold">
                      {tr('کنٹیکٹس منتخب کریں', 'Select Contacts')}
                    </h3>
                    <div className="text-[11px] text-[#E4C56E]">
                      {tr(`کل ${list.length} نمبر ملے`, `${list.length} contacts found`)}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={closeAll}
                    className="p-1.5 rounded-lg text-white/80 hover:bg-white/10 cursor-pointer"
                    aria-label={tr('بند کریں', 'Close')}
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                <div className="p-3 border-b border-[#092D26]/10 shrink-0">
                  <div className="relative">
                    <Search
                      className={`w-4 h-4 text-[#092D26]/45 absolute top-1/2 -translate-y-1/2 pointer-events-none ${
                        isEn ? 'left-3' : 'right-3'
                      }`}
                    />
                    <input
                      type="text"
                      value={query}
                      onChange={(e) => setQuery(e.target.value)}
                      placeholder={tr('نام یا نمبر تلاش کریں...', 'Search name or phone...')}
                      className={`w-full h-[38px] rounded-xl bg-[#F8F0DF]/45 border border-[#092D26]/20 text-xs sm:text-sm focus:outline-none focus:border-[#155C47] ${
                        isEn ? 'pl-9 pr-3' : 'pr-9 pl-3'
                      }`}
                    />
                  </div>
                </div>

                <div className="flex-1 overflow-y-auto divide-y divide-[#092D26]/8">
                  {filtered.length === 0 ? (
                    <div className="p-8 text-center text-xs sm:text-sm text-[#092D26]/60">
                      {tr('کوئی کنٹیکٹ نہیں ملا۔', 'No contact found.')}
                    </div>
                  ) : (
                    filtered.map((c) => {
                      const key = `${c.name}|${c.phone}`;
                      const checked = selectedKeys.has(key);
                      return (
                        <div
                          key={key}
                          className="flex items-center justify-between gap-2 px-3.5 py-2.5 hover:bg-[#F8F0DF]/45 transition-colors"
                        >
                          {onPickMultiple && (
                            <button
                              type="button"
                              onClick={() => toggleSelect(key)}
                              className={`w-6 h-6 rounded-lg border flex items-center justify-center shrink-0 cursor-pointer ${
                                checked
                                  ? 'bg-[#155C47] border-[#155C47] text-white'
                                  : 'bg-white border-[#092D26]/25'
                              }`}
                              aria-label={tr('منتخب کریں', 'Select')}
                            >
                              {checked && <Check className="w-3.5 h-3.5" strokeWidth={3} />}
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              closeAll();
                              onPick(c);
                            }}
                            className={`flex-1 min-w-0 flex items-center gap-2.5 cursor-pointer ${
                              isEn ? 'text-left' : 'text-right'
                            }`}
                          >
                            <div className="w-9 h-9 rounded-full bg-[#092D26] text-[#E4C56E] text-xs font-bold flex items-center justify-center shrink-0">
                              {c.name.trim().slice(0, 1) || (isEn ? 'C' : 'ک')}
                            </div>
                            <div className="min-w-0">
                              <div className="text-sm font-bold text-[#092D26] truncate">
                                {c.name || tr('بے نام', 'Unnamed')}
                              </div>
                              {c.phone && (
                                <div className="text-[11px] text-[#092D26]/60 font-num inline-flex items-center gap-1">
                                  <Phone className="w-3 h-3" />
                                  <span>{c.phone}</span>
                                </div>
                              )}
                            </div>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              closeAll();
                              onPick(c);
                            }}
                            className="px-2.5 py-1.5 rounded-lg bg-emerald-50 text-[#155C47] text-[11px] font-bold cursor-pointer shrink-0 hover:bg-emerald-100"
                          >
                            {tr('چُنیں', 'Pick')}
                          </button>
                        </div>
                      );
                    })
                  )}
                </div>

                {onPickMultiple && selectedKeys.size > 0 && (
                  <div className="p-3 border-t border-[#092D26]/10 bg-[#F8F0DF]/60 shrink-0">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={handleConfirmMultiple}
                      className="w-full h-[42px] rounded-xl bg-[#155C47] hover:bg-[#092D26] text-white font-bold text-sm cursor-pointer disabled:opacity-60"
                    >
                      {busy
                        ? tr('کھاتے بن رہے ہیں...', 'Creating ledgers...')
                        : tr(
                            `منتخب ${selectedKeys.size} کنٹیکٹس کے کھاتے بنائیں`,
                            `Create ledgers for ${selectedKeys.size} selected contacts`
                          )}
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>,
          document.body
        )}
    </>
  );
};
