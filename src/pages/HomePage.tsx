import React, {useMemo} from 'react';
import {BookOpenCheck, Coins, Grid3x3, HardHat, Wallet} from 'lucide-react';
import {useAppData} from '../context/AppDataContext';
import type {PageKey} from '../types/business';
import {describeBalance, formatNumber, round2} from '../utils/format';

interface HomePageProps {
  onNavigate: (page: PageKey, customerId?: string) => void;
}

export const HomePage: React.FC<HomePageProps> = ({onNavigate}) => {
  const {ledgerEntries, pieceEntries, labourEntries, chakBills, chakPayments} = useAppData();

  const stats = useMemo(() => {
    let ledgerGross = 0;
    let ledgerRec = 0;
    for (const e of ledgerEntries) {
      if (e.type === 'received') ledgerRec += e.amount;
      else ledgerGross += e.amount;
    }

    let fiveGross = 0;
    let fiveRec = 0;
    let tenGross = 0;
    let tenRec = 0;
    for (const p of pieceEntries) {
      if (p.bucket === 'five') {
        if (p.kind === 'work') fiveGross += p.amount;
        else fiveRec += p.amount;
      } else {
        if (p.kind === 'work') tenGross += p.amount;
        else tenRec += p.amount;
      }
    }

    let labourGross = 0;
    let labourRec = 0;
    let labourDays = 0;
    for (const l of labourEntries) {
      if (l.kind === 'attendance') {
        labourGross += l.amount;
        const isOpening =
          l.location === 'پرانا حساب' || (l.description || '').startsWith('سابقہ /');
        if (!isOpening && l.status !== 'absent') labourDays += 1;
      } else {
        labourRec += l.amount;
      }
    }

    let chakGross = 0;
    for (const b of chakBills) chakGross += b.totalAmount;
    let chakRec = 0;
    for (const p of chakPayments) chakRec += p.amount;

    return {
      ledgerGross: round2(ledgerGross),
      ledgerRec: round2(ledgerRec),
      ledgerBal: round2(ledgerGross - ledgerRec),
      fiveRec: round2(fiveRec),
      fiveBal: round2(fiveGross - fiveRec),
      tenRec: round2(tenRec),
      tenBal: round2(tenGross - tenRec),
      labourRec: round2(labourRec),
      labourBal: round2(labourGross - labourRec),
      labourDays,
      chakCount: chakBills.length,
      chakRec: round2(chakRec),
      chakBal: round2(chakGross - chakRec),
    };
  }, [ledgerEntries, pieceEntries, labourEntries, chakBills, chakPayments]);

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
      title: 'عام کھاتہ',
      subtitle: 'لیا · دیا · باقی',
      icon: <BookOpenCheck className="w-7 h-7" />,
      accent: 'bg-[#155C47] text-white',
      cardBg: 'border-[#155C47]/20 hover:border-[#D4AF37]',
      rec: stats.ledgerRec,
      bal: stats.ledgerBal,
      balMode: 'ledger',
      recLabel: 'وصول',
      extraLine: `دیا / ادھار: ${formatNumber(stats.ledgerGross, 0)}`,
    },
    {
      key: 'labour',
      title: 'دیہاڑی کھاتہ',
      subtitle: 'ٹائمنگ و مزدوری',
      icon: <HardHat className="w-7 h-7" />,
      accent: 'bg-[#092D26] text-[#E4C56E]',
      cardBg: 'border-[#092D26]/20 hover:border-[#D4AF37]',
      rec: stats.labourRec,
      bal: stats.labourBal,
      balMode: 'work',
      recLabel: 'ادائیگی / وصول',
      extraLine: `${stats.labourDays} دن محفوظ`,
    },
    {
      key: 'five',
      title: '5 روپے والا',
      subtitle: '5 روپے فی عدد',
      icon: <Coins className="w-7 h-7" />,
      accent: 'bg-[#B48A1E] text-white',
      cardBg: 'border-[#D4AF37]/35 hover:border-[#155C47]',
      rec: stats.fiveRec,
      bal: stats.fiveBal,
      balMode: 'work',
      recLabel: 'وصول',
    },
    {
      key: 'ten',
      title: '10 روپے والا',
      subtitle: '10 روپے فی عدد',
      icon: <Wallet className="w-7 h-7" />,
      accent: 'bg-[#155C47] text-[#E4C56E]',
      cardBg: 'border-[#155C47]/20 hover:border-[#D4AF37]',
      rec: stats.tenRec,
      bal: stats.tenBal,
      balMode: 'work',
      recLabel: 'وصول',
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
                  <h2 className="text-sm sm:text-lg font-bold text-[#092D26] leading-snug">
                    {f.title}
                  </h2>
                  <p className="text-[11px] sm:text-xs text-[#092D26]/60 mt-0.5">{f.subtitle}</p>
                </div>
              </div>

              <div className="w-full pt-2 border-t border-[#092D26]/10 space-y-0.5 text-[11px] sm:text-xs tabular-nums">
                {f.extraLine && (
                  <div className="text-[#092D26]/65 font-medium truncate">{f.extraLine}</div>
                )}
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-0.5 px-1">
                  <span className="text-[#155C47] font-semibold">
                    {f.recLabel}: {formatNumber(f.rec, 0)}
                  </span>
                  <span className={`font-bold ${info.colorClass}`}>
                    {info.tone === 'advance' ? 'ایڈوانس' : info.shortLabel}: {info.formattedAbs}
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
            className="w-full rounded-3xl bg-white p-3.5 sm:p-5 border border-[#D4AF37]/45 hover:border-[#155C47] shadow-sm hover:shadow-md transition-all cursor-pointer flex items-center justify-between gap-3 active:scale-[0.99]"
          >
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-2xl bg-[#092D26] text-[#E4C56E] flex items-center justify-center shadow-xs shrink-0">
                <Grid3x3 className="w-6 h-6 sm:w-7 sm:h-7" />
              </div>
              <div className="text-right min-w-0">
                <h2 className="text-base sm:text-lg font-bold text-[#092D26] truncate">
                  چک کیلکولیٹر (چک حساب)
                </h2>
                <p className="text-[11px] sm:text-xs text-[#092D26]/65 truncate">
                  ناڑی · کانا · پشاوری چک (18 تا 5 فٹ خودکار کٹنگ)
                </p>
              </div>
            </div>

            <div className="text-left text-[11px] sm:text-xs tabular-nums shrink-0 space-y-0.5">
              <div className="text-[#092D26]/65 font-medium">{stats.chakCount} بل</div>
              <div className="text-[#155C47] font-semibold">
                وصول: {formatNumber(stats.chakRec, 0)}
              </div>
              <div className={`font-bold ${chakInfo.colorClass}`}>
                {chakInfo.tone === 'advance' ? 'ایڈوانس' : chakInfo.shortLabel}: {chakInfo.formattedAbs}
              </div>
            </div>
          </button>
        );
      })()}
    </div>
  );
};
