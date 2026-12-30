import React, {useMemo} from 'react';
import {BookOpenCheck, Grid3x3, HardHat} from 'lucide-react';
import {useAppData} from '../context/AppDataContext';
import {useLanguage} from '../i18n/LanguageContext';
import type {PageKey} from '../types/business';
import {describeBalance, formatNumber, round2} from '../utils/format';

interface HomePageProps {
  onNavigate: (page: PageKey, customerId?: string) => void;
}

export const HomePage: React.FC<HomePageProps> = ({onNavigate}) => {
  const {tr, isEn} = useLanguage();
  const {customers, ledgerEntries, labourWorkers, labourEntries, chakBills, chakPayments} = useAppData();

  const stats = useMemo(() => {
    const activeCustomerIds = new Set(customers.map((c) => c.id));
    const activeWorkerIds = new Set(
      labourWorkers.filter((w) => activeCustomerIds.has(w.customerId)).map((w) => w.id)
    );

    let ledgerGross = 0;
    let ledgerRec = 0;
    for (const e of ledgerEntries) {
      if (!activeCustomerIds.has(e.customerId)) continue;
      if (e.type === 'received') ledgerRec += e.amount;
      else ledgerGross += e.amount;
    }

    let labourGross = 0;
    let labourRec = 0;
    let labourDays = 0;
    for (const l of labourEntries) {
      if (!activeWorkerIds.has(l.workerId)) continue;
      if (l.kind === 'attendance') {
        labourGross += l.amount;
        const isSpecial =
          l.entrySubtype === 'bundle' ||
          l.entrySubtype === 'opening' ||
          l.location === 'پرانا حساب' ||
          (l.description || '').startsWith('سابقہ /');
        if (!isSpecial && l.status !== 'absent') labourDays += 1;
      } else {
        labourRec += l.amount;
      }
    }

    let chakGross = 0;
    let chakCount = 0;
    for (const b of chakBills) {
      if (b.archived || !activeCustomerIds.has(b.customerId)) continue;
      chakGross += b.totalAmount;
      chakCount += 1;
    }
    let chakRec = 0;
    for (const p of chakPayments) {
      if (p.archived || !activeCustomerIds.has(p.customerId)) continue;
      chakRec += p.amount;
    }

    return {
      ledgerGross: round2(ledgerGross),
      ledgerRec: round2(ledgerRec),
      ledgerBal: round2(ledgerGross - ledgerRec),
      labourRec: round2(labourRec),
      labourBal: round2(labourGross - labourRec),
      labourDays,
      chakCount,
      chakRec: round2(chakRec),
      chakBal: round2(chakGross - chakRec),
    };
  }, [customers, ledgerEntries, labourWorkers, labourEntries, chakBills, chakPayments]);

  const folders: Array<{
    key: PageKey;
    title: string;
    subtitle: string;
    icon: React.ReactNode;
    accent: string;
    cardBg: string;
    rec: number;
    bal: number;
    balMode: 'work' | 'ledger';
    recLabel: string;
    extraLine?: string;
  }> = [
    {
      key: 'ledger',
      title: tr('عام کھاتہ', 'General Ledger'),
      subtitle: tr('لیا · دیا · باقی', 'Given · Received · Balance'),
      icon: <BookOpenCheck className="w-7 h-7" />,
      accent: 'bg-[#1B3B6F] text-white',
      cardBg: 'border-[#1B3B6F]/20 hover:border-[#C9A962]',
      rec: stats.ledgerRec,
      bal: stats.ledgerBal,
      balMode: 'ledger',
      recLabel: tr('وصول', 'Received'),
      extraLine: tr(
        `دیا / ادھار: ${formatNumber(stats.ledgerGross, 0)}`,
        `Given / Credit: ${formatNumber(stats.ledgerGross, 0)}`
      ),
    },
    {
      key: 'labour',
      title: tr('دیہاڑی کھاتہ', 'Daily Labour'),
      subtitle: tr('ٹائمنگ و مزدوری', 'Timing & Wages'),
      icon: <HardHat className="w-7 h-7" />,
      accent: 'bg-[#0B192C] text-[#E5CF97]',
      cardBg: 'border-[#0B192C]/20 hover:border-[#C9A962]',
      rec: stats.labourRec,
      bal: stats.labourBal,
      balMode: 'work',
      recLabel: tr('ادائیگی / وصول', 'Paid / Received'),
      extraLine: tr(
        `${stats.labourDays} دن محفوظ`,
        `${stats.labourDays} days saved`
      ),
    },
  ];

  return (
    <div className="space-y-3 sm:space-y-4 animate-enter">
      <div className="grid grid-cols-2 gap-3 sm:gap-5">
        {folders.map((f) => {
          const info = describeBalance(f.bal, f.balMode);
          return (
            <button
              key={f.key}
              type="button"
              onClick={() => onNavigate(f.key)}
              className={`group rounded-3xl bg-white p-3.5 sm:p-6 border shadow-sm hover:shadow-md transition-all cursor-pointer flex flex-col items-center justify-between text-center gap-2 min-h-[164px] sm:min-h-[208px] active:scale-[0.98] ${f.cardBg}`}
            >
              <div className="flex flex-col items-center gap-2">
                <div
                  className={`w-12 h-12 sm:w-16 sm:h-16 rounded-2xl flex items-center justify-center shadow-xs transition-transform group-hover:scale-105 ${f.accent}`}
                >
                  {f.icon}
                </div>
                <div>
                  <h2 className="text-sm sm:text-lg font-bold text-[#0B192C] leading-snug">
                    {f.title}
                  </h2>
                  <p className="text-[11px] sm:text-xs text-[#0B192C]/60 mt-0.5">{f.subtitle}</p>
                </div>
              </div>

              <div className="w-full pt-2 border-t border-[#0B192C]/10 space-y-0.5 text-[11px] sm:text-xs tabular-nums">
                {f.extraLine && (
                  <div className="text-[#0B192C]/65 font-medium truncate">{f.extraLine}</div>
                )}
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-0.5 px-1">
                  <span className="text-[#1B3B6F] font-semibold">
                    {f.recLabel}: {formatNumber(f.rec, 0)}
                  </span>
                  <span className={`font-bold ${info.colorClass}`}>
                    {info.tone === 'advance' ? tr('ایڈوانس', 'Advance') : info.shortLabel}: {info.formattedAbs}
                  </span>
                </div>
              </div>
            </button>
          );
        })}
      </div>

      {/* Featured Clean Full-Width Card for Chak Calculator */}
      {(() => {
        const chakInfo = describeBalance(stats.chakBal, 'work');
        return (
          <button
            type="button"
            onClick={() => onNavigate('chak')}
            className="w-full rounded-3xl bg-white p-3.5 sm:p-5 border border-[#C9A962]/45 hover:border-[#1B3B6F] shadow-sm hover:shadow-md transition-all cursor-pointer flex items-center justify-between gap-3 active:scale-[0.99]"
          >
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-2xl bg-[#0B192C] text-[#E5CF97] flex items-center justify-center shadow-xs shrink-0">
                <Grid3x3 className="w-6 h-6 sm:w-7 sm:h-7" />
              </div>
              <div className={`${isEn ? 'text-left' : 'text-right'} min-w-0`}>
                <h2 className="text-base sm:text-lg font-bold text-[#0B192C] truncate">
                  {tr('چک کیلکولیٹر (چک حساب)', 'Chak Calculator')}
                </h2>
                <p className="text-[11px] sm:text-xs text-[#0B192C]/65 truncate">
                  {tr(
                    'ناڑی · کانا · پشاوری چک (18 تا 5 فٹ خودکار کٹنگ)',
                    'Nari · Kana · Peshawari (18 to 5 ft auto cutting)'
                  )}
                </p>
              </div>
            </div>

            <div className={`${isEn ? 'text-right' : 'text-left'} text-[11px] sm:text-xs tabular-nums shrink-0 space-y-0.5`}>
              <div className="text-[#0B192C]/65 font-medium">
                {tr(`${stats.chakCount} بل`, `${stats.chakCount} bills`)}
              </div>
              <div className="text-[#1B3B6F] font-semibold">
                {tr('وصول', 'Received')}: {formatNumber(stats.chakRec, 0)}
              </div>
              <div className={`font-bold ${chakInfo.colorClass}`}>
                {chakInfo.tone === 'advance' ? tr('ایڈوانس', 'Advance') : chakInfo.shortLabel}: {chakInfo.formattedAbs}
              </div>
            </div>
          </button>
        );
      })()}
    </div>
  );
};
