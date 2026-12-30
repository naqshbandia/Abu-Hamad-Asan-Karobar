import React, {useRef, useState} from 'react';
import {createPortal} from 'react-dom';
import {ArrowRight, Download, MessageCircle} from 'lucide-react';
import {useAppData} from '../context/AppDataContext';
import {useLanguage} from '../i18n/LanguageContext';
import {formatDisplayDate, getUrduWeekday, todayISO} from '../utils/format';
import {
  buildA4PdfFromCanvas,
  captureElementToCanvas,
  downloadBlobReliably,
  sanitizeUnicodeFileName,
} from '../utils/pdfExport';
import {BrandLogo} from './BrandLogo';

export interface ReceiptPreviewData {
  title: string;
  subtitle?: string;
  billNumber?: string;
  dateLabel?: string;
  partyLabel?: string;
  partyName?: string;
  partyPhone?: string;
  partyAddress?: string;
  summaryRows?: Array<{
    label: string;
    value: string;
    sublabel?: string;
    highlight?: boolean;
    tone?: 'default' | 'green' | 'red';
  }>;
  lastColTone?: 'ledger' | 'labour';
  tableHeaders?: string[];
  tableRows?: string[][];
  footerTotalLabel?: string;
  footerTotalValue?: string;
  notes?: string;
  whatsappText?: string;
  showSignature?: boolean;
  fileNameBase?: string;
}

interface ReceiptPreviewModalProps {
  data: ReceiptPreviewData | null;
  onClose: () => void;
}

export const ReceiptPreviewModal: React.FC<ReceiptPreviewModalProps> = ({data, onClose}) => {
  const {dir, isEn, tr} = useLanguage();
  const {settings, notify} = useAppData();
  const sheetRef = useRef<HTMLDivElement>(null);
  const [busy, setBusy] = useState<'download' | 'share' | null>(null);
  const [hintMsg, setHintMsg] = useState<string>('');

  if (!data || typeof document === 'undefined') return null;

  const todayStr = isEn
    ? `${formatDisplayDate(todayISO(), settings.dateFormat)} (${getUrduWeekday(todayISO())})`
    : `${formatDisplayDate(todayISO(), settings.dateFormat)} (بروز ${getUrduWeekday(todayISO())})`;

  const makePdfBlob = async (): Promise<{blob: Blob; fileName: string}> => {
    if (!sheetRef.current) throw new Error('Sheet not ready');
    const canvas = await captureElementToCanvas(sheetRef.current, {
      scale: 2,
      windowWidth: 820,
      forceWidth: 780,
    });
    const {blob} = buildA4PdfFromCanvas(canvas);
    const preferredBase = data.partyName?.trim()
      ? data.partyName.trim()
      : data.fileNameBase || data.title || 'abuhamad-statement';
    const safeName = sanitizeUnicodeFileName(preferredBase, 'abuhamad-statement');
    return {blob, fileName: `${safeName}.pdf`};
  };

  const handleDownloadPdf = async () => {
    setBusy('download');
    setHintMsg('');
    try {
      const {blob, fileName} = await makePdfBlob();
      downloadBlobReliably(blob, fileName);
      notify(tr('PDF فائل ڈاؤن لوڈ ہو گئی۔', 'PDF file downloaded.'));
    } catch {
      const msg = tr('PDF بنانے میں مسئلہ پیش آیا۔ دوبارہ کوشش کریں۔', 'Could not create PDF. Please try again.');
      setHintMsg(msg);
      notify(msg, 'error');
    } finally {
      setBusy(null);
    }
  };

  const handleWhatsAppSharePdf = async () => {
    setBusy('share');
    setHintMsg('');
    try {
      const {blob, fileName} = await makePdfBlob();
      const file = new File([blob], fileName, {type: 'application/pdf'});

      if (
        typeof navigator !== 'undefined' &&
        typeof navigator.share === 'function' &&
        (!navigator.canShare || navigator.canShare({files: [file]}))
      ) {
        await navigator.share({
          files: [file],
          title: data.title,
        });
        notify(tr('PDF فائل شیئر ہو گئی۔', 'PDF file shared.'));
        return;
      }

      // Browser does not support direct PDF file sharing (e.g., desktop / preview iframe)
      downloadBlobReliably(blob, fileName);
      const msg = tr(
        'PDF فائل ڈاؤن لوڈ ہو گئی ہے۔ اس براؤزر میں ڈائریکٹ PDF شیئر بند ہے، لہٰذا واٹس ایپ کھول کر یہ ڈاؤن لوڈ شدہ PDF اٹیچ کر کے بھیجیں۔',
        'PDF downloaded. Direct file sharing is unavailable in this browser, so please attach the downloaded PDF in WhatsApp.'
      );
      setHintMsg(msg);
      notify(
        tr('PDF ڈاؤن لوڈ ہو گئی ہے، واٹس ایپ میں اٹیچ کریں۔', 'PDF downloaded — attach it in WhatsApp.'),
        'info'
      );
    } catch (err) {
      const errName = err instanceof Error ? err.name : '';
      if (errName === 'AbortError') return;
      const msg = tr(
        'PDF فائل شیئر کرنے میں مسئلہ پیش آیا۔ براہِ کرم ڈاؤن لوڈ بٹن استعمال کریں۔',
        'Could not share PDF. Please use the Download button.'
      );
      setHintMsg(msg);
      notify(msg, 'error');
    } finally {
      setBusy(null);
    }
  };

  const colCount = data.tableHeaders?.length ?? 0;

  return createPortal(
    <div
      dir={dir}
      className="fixed inset-0 z-[150] bg-[#E5E7EB] flex flex-col animate-fade-in"
    >
      {/* Simple Top Bar: Back | Download PDF | Share PDF on WhatsApp */}
      <div className="no-print bg-[#092D26] text-white px-3 py-2.5 flex items-center justify-between gap-2 shadow-md shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-xl bg-white/10 hover:bg-white/20 flex items-center justify-center shrink-0 cursor-pointer"
            aria-label={tr('واپس', 'Back')}
          >
            <ArrowRight className={`w-5 h-5 ${isEn ? 'rotate-180' : ''}`} />
          </button>
          <span className="font-bold text-xs sm:text-sm truncate">{data.title}</span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={busy !== null}
            onClick={handleDownloadPdf}
            className="h-[38px] px-3 rounded-xl bg-[#D4AF37] hover:bg-[#E4C56E] text-[#092D26] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
          >
            <Download className="w-4 h-4" />
            <span>{busy === 'download' ? tr('تیار...', 'Wait...') : tr('ڈاؤن لوڈ', 'Download')}</span>
          </button>

          <button
            type="button"
            disabled={busy !== null}
            onClick={handleWhatsAppSharePdf}
            className="h-[38px] px-3 rounded-xl bg-[#25D366] hover:opacity-90 text-[#092D26] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
          >
            <MessageCircle className="w-4 h-4" />
            <span>{busy === 'share' ? tr('تیار...', 'Wait...') : tr('واٹس ایپ', 'WhatsApp')}</span>
          </button>
        </div>
      </div>

      {hintMsg && (
        <div className="no-print bg-[#F8F0DF] border-b border-[#D4AF37] px-4 py-2 text-xs font-semibold text-[#092D26] text-center">
          {hintMsg}
        </div>
      )}

      {/* Scrollable Clean A4 White Statement Page */}
      <div className="flex-1 overflow-y-auto p-2.5 sm:p-6 flex justify-center items-start">
        <div
          className="print-only-sheet w-full max-w-[780px] shadow-lg"
          style={{backgroundColor: '#FFFFFF', borderRadius: '6px', overflow: 'hidden'}}
        >
          {/* Hex-only inline styles so html2canvas renders crisp pure Urdu PDF cleanly */}
          <div
            ref={sheetRef}
            dir={dir}
            style={{
              backgroundColor: '#FFFFFF',
              color: '#111827',
              fontFamily: isEn
                ? '"Inter", system-ui, -apple-system, sans-serif'
                : '"IBM Plex Sans Arabic", "Noto Nastaliq Urdu", system-ui, sans-serif',
            }}
          >
            {/* Subtle Top Business Header Strip */}
            <div
              style={{
                backgroundColor: '#F3F4F6',
                padding: '12px 18px',
                borderBottom: '1px solid #E5E7EB',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '12px',
              }}
            >
              <div style={{display: 'flex', alignItems: 'center', gap: '10px'}}>
                <BrandLogo customSrc={settings.logoDataUrl} size={32} />
                <div style={{fontSize: '15px', fontWeight: 700, color: '#092D26'}}>
                  {settings.shopName}
                </div>
              </div>
              {settings.phone && (
                <div style={{fontSize: '11px', color: '#4B5563', direction: 'ltr'}}>
                  {settings.phone}
                </div>
              )}
            </div>

            {/* Main Body */}
            <div style={{padding: '18px 16px 16px'}}>
              {/* Statement Heading & Customer Details */}
              <div style={{marginBottom: '14px'}}>
                <div style={{fontSize: '17px', fontWeight: 700, color: '#092D26'}}>
                  {data.partyName ? `${data.partyName} — ${data.title}` : data.title}
                </div>
                <div style={{fontSize: '12px', color: '#4B5563', marginTop: '4px', lineHeight: 1.7}}>
                  {data.partyPhone && (
                    <div style={{direction: 'ltr', textAlign: isEn ? 'left' : 'right'}}>{data.partyPhone}</div>
                  )}
                  {data.partyAddress && <div>{data.partyAddress}</div>}
                  {data.billNumber && <div>{tr('بل نمبر', 'Bill #')}: {data.billNumber}</div>}
                  {data.dateLabel && <div>{data.dateLabel}</div>}
                </div>
              </div>

              {/* Clean Summary Columns with Vertical Dividers */}
              {data.summaryRows && data.summaryRows.length > 0 && (
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: `repeat(${Math.min(data.summaryRows.length, 4)}, minmax(0, 1fr))`,
                    gap: '0',
                    borderTop: '1px solid #E5E7EB',
                    borderBottom: '1px solid #E5E7EB',
                    padding: '10px 0',
                    marginBottom: '16px',
                  }}
                >
                  {data.summaryRows.map((row, idx) => {
                    const valueColor =
                      row.tone === 'red'
                        ? '#DC2626'
                        : row.tone === 'green'
                        ? '#155C47'
                        : '#111827';
                    return (
                      <div
                        key={idx}
                        style={{
                          padding: '2px 8px',
                          borderRight: idx > 0 ? '1px solid #E5E7EB' : 'none',
                        }}
                      >
                        <div style={{fontSize: '11px', color: '#4B5563', fontWeight: 600}}>
                          {row.label}
                        </div>
                        <div
                          style={{
                            fontSize: '14px',
                            fontWeight: 700,
                            color: valueColor,
                            marginTop: '3px',
                          }}
                        >
                          {row.value}
                        </div>
                        {row.highlight && row.tone && row.tone !== 'default' && (
                          <div
                            style={{
                              fontSize: '10px',
                              fontWeight: 700,
                              color: valueColor,
                              marginTop: '2px',
                            }}
                          >
                            {row.sublabel ??
                              (row.tone === 'red'
                                ? tr('لینے ہیں (آپ کے ذمہ)', 'Receivable (Due)')
                                : tr('دینے ہیں (ایڈوانس)', 'Payable (Advance)'))}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Ultra-Clean Minimalist Table */}
              {data.tableHeaders && data.tableRows && data.tableRows.length > 0 && (
                <div style={{overflowX: 'auto'}}>
                  <table
                    style={{
                      width: '100%',
                      borderCollapse: 'collapse',
                      fontSize: colCount >= 6 ? '10.5px' : '11px',
                    }}
                  >
                    <thead>
                      <tr style={{borderBottom: '1.5px solid #D1D5DB'}}>
                        {data.tableHeaders.map((h, i) => (
                          <th
                            key={i}
                            style={{
                              padding: colCount >= 6 ? '8px 4px' : '8px 6px',
                              textAlign: i === 0 || i === 1 ? (isEn ? 'left' : 'right') : 'center',
                              fontWeight: 700,
                              color: '#111827',
                              whiteSpace: 'nowrap',
                            }}
                          >
                            {h}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {data.tableRows.map((row, rIdx) => (
                        <tr key={rIdx} style={{borderBottom: '1px solid #F3F4F6'}}>
                          {row.map((cell, cIdx) => {
                            const isLastCol = cIdx === colCount - 1 && colCount >= 3;
                            const isLabourMode = data.lastColTone === 'labour';
                            const isRed =
                              typeof cell === 'string' &&
                              (isLabourMode
                                ? cell.includes('ہم نے') ||
                                  cell.includes('باقی') ||
                                  cell.includes('دینے ہیں') ||
                                  cell.includes('We Owe') ||
                                  cell.includes('Payable')
                                : cell.includes('لینے') || cell.includes('Receivable'));
                            const isGreen =
                              typeof cell === 'string' &&
                              (isLabourMode
                                ? cell.includes('ایڈوانس') ||
                                  cell.includes('ذمہ') ||
                                  cell.includes('Advance') ||
                                  cell.includes('Due to Us')
                                : cell.includes('دینے') || cell.includes('Advance'));
                            return (
                              <td
                                key={cIdx}
                                style={{
                                  padding: colCount >= 6 ? '7px 4px' : '8px 5px',
                                  textAlign: cIdx === 0 || cIdx === 1 ? (isEn ? 'left' : 'right') : 'center',
                                  verticalAlign: 'top',
                                  whiteSpace: 'pre-line',
                                  lineHeight: 1.45,
                                  wordBreak: 'break-word',
                                  backgroundColor: isLastCol ? '#F3F4F6' : 'transparent',
                                  color: isLastCol
                                    ? isRed
                                      ? '#DC2626'
                                      : isGreen
                                      ? '#155C47'
                                      : '#111827'
                                    : '#1F2937',
                                  fontWeight: isLastCol ? 700 : 400,
                                }}
                              >
                                {cell}
                              </td>
                            );
                          })}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {/* Notes (if any) */}
              {data.notes && (
                <div
                  style={{
                    marginTop: '14px',
                    padding: '10px 12px',
                    borderRadius: '8px',
                    backgroundColor: '#F9FAFB',
                    border: '1px solid #E5E7EB',
                    fontSize: '12px',
                    color: '#374151',
                  }}
                >
                  <strong style={{color: '#092D26'}}>{tr('نوٹ', 'Note')}: </strong>
                  {data.notes}
                </div>
              )}

              {/* Clear Footer Total Line */}
              {data.footerTotalLabel && data.footerTotalValue && (
                <div
                  style={{
                    marginTop: '16px',
                    padding: '12px 14px',
                    borderRadius: '10px',
                    backgroundColor: '#F8F0DF',
                    border: '1px solid #D4AF37',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '12px',
                  }}
                >
                  <span style={{fontSize: '13px', fontWeight: 700, color: '#092D26'}}>
                    {data.footerTotalLabel}
                  </span>
                  <span style={{fontSize: '16px', fontWeight: 800, color: '#092D26'}}>
                    {data.footerTotalValue}
                  </span>
                </div>
              )}

              {/* Generated Date & Page Info */}
              <div
                style={{
                  marginTop: '20px',
                  paddingTop: '10px',
                  borderTop: '1px solid #E5E7EB',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  fontSize: '11px',
                  color: '#6B7280',
                }}
              >
                <span>{tr('رپورٹ تیار ہوئی', 'Generated')}: {todayStr}</span>
                <span>{tr('صفحہ 1 از 1', 'Page 1 of 1')}</span>
              </div>
            </div>

            {/* Clean App Footer Strip */}
            <div
              style={{
                backgroundColor: '#F3F4F6',
                borderTop: '1px solid #E5E7EB',
                padding: '12px 18px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '12px',
              }}
            >
              <div style={{fontSize: '11px', color: '#4B5563'}}>
                <div style={{fontWeight: 700, color: '#092D26'}}>{settings.shopName}</div>
                {settings.receiptFooterNote && (
                  <div style={{marginTop: '2px'}}>{settings.receiptFooterNote}</div>
                )}
              </div>
              <BrandLogo customSrc={settings.logoDataUrl} size={30} />
            </div>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
};
