import React, {useRef, useState} from 'react';
import {createPortal} from 'react-dom';
import {ArrowRight, Download, MessageCircle} from 'lucide-react';
import {useAppData} from '../context/AppDataContext';
import {useLanguage} from '../i18n/LanguageContext';
import {formatDisplayDate, getUrduWeekday, todayISO} from '../utils/format';
import {
  buildA4PdfFromCanvas,
  captureElementToCanvasWithLinks,
  downloadBlobReliably,
  sanitizeUnicodeFileName,
} from '../utils/pdfExport';
import {BrandLogo} from './BrandLogo';

export interface ReceiptDualTable {
  title: string;
  headerBg?: string;
  headerTextColor?: string;
  borderColor?: string;
  totalBg?: string;
  totalTextColor?: string;
  summaryBg?: string;
  summaryBorderColor?: string;
  headers: string[];
  rows: string[][];
  emptyText?: string;
  editedRowIndices?: number[];
  totalRow?: string[];
  summaryLines?: Array<{label: string; value: string; bold?: boolean}>;
}

export interface ReceiptMetricBox {
  label: string;
  value: string;
  tone?: 'default' | 'gold' | 'sapphire' | 'red';
}

export interface ReceiptPreviewData {
  title: string;
  subtitle?: string;
  badgeText?: string;
  noticeText?: string;
  billNumber?: string;
  dateLabel?: string;
  timeLabel?: string;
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
  dualTables?: [ReceiptDualTable, ReceiptDualTable];
  metricBoxes?: ReceiptMetricBox[];
  lastColTone?: 'ledger' | 'labour';
  tableHeaders?: string[];
  tableRows?: string[][];
  footerTotalLabel?: string;
  footerTotalValue?: string;
  notes?: string;
  thankYouTitle?: string;
  thankYouBullets?: string[];
  promoBanner?: boolean;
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
    const {canvas, links} = await captureElementToCanvasWithLinks(sheetRef.current, {
      scale: 2,
      windowWidth: 820,
      forceWidth: 780,
    });
    const {blob} = buildA4PdfFromCanvas(canvas, links);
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
      const msg = tr(
        'PDF بنانے میں مسئلہ پیش آیا۔ دوبارہ کوشش کریں۔',
        'Could not create PDF. Please try again.'
      );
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
  const noticeText =
    data.noticeText ??
    settings.receiptFooterNote ??
    tr(
      'تمام کاروباری لین دین، مزدوری اور وصولی کا مکمل اور مصدقہ کمپیوٹرائزڈ ریکارڈ۔',
      'Complete verified computerized record of business accounts, wages, and payments.'
    );
  const showPromoBanner = data.promoBanner !== false;

  const renderSingleDualTable = (table: ReceiptDualTable, index: number) => {
    const isGold = index === 1;
    const headerBg = table.headerBg || (isGold ? '#8B6D2E' : '#0B192C');
    const headerText = table.headerTextColor || (isGold ? '#FFFFFF' : '#E5CF97');
    const borderColor = table.borderColor || (isGold ? '#C9A962' : '#1B3B6F');
    const totalBg = table.totalBg || (isGold ? '#FBF3E0' : '#E8EFF8');
    const totalText = table.totalTextColor || (isGold ? '#6E5218' : '#0B192C');
    const summaryBg = table.summaryBg || (isGold ? '#FDF9F0' : '#F4F7FC');
    const summaryBorder = table.summaryBorderColor || (isGold ? '#DFC27D' : '#B8CBE3');
    const cols = table.headers.length;

    return (
      <div
        key={index}
        style={{
          display: 'flex',
          flexDirection: 'column',
          minWidth: 0,
          gap: '6px',
        }}
      >
        <div
          style={{
            border: `1.25px solid ${borderColor}`,
            borderRadius: '6px',
            overflow: 'hidden',
            backgroundColor: '#FFFFFF',
          }}
        >
          {/* Table Title Header — zero letter-spacing so Urdu joins cleanly in html2canvas */}
          <div
            style={{
              backgroundColor: headerBg,
              color: headerText,
              padding: '8px 8px 9px',
              fontSize: '12px',
              fontWeight: 700,
              lineHeight: 1.5,
              textAlign: 'center',
              letterSpacing: 'normal',
            }}
          >
            {table.title}
          </div>

          {/* Data Table */}
          <table
            style={{
              width: '100%',
              borderCollapse: 'collapse',
              fontSize: cols >= 5 ? '9.5px' : cols === 4 ? '9.8px' : '10.2px',
              tableLayout: 'fixed',
            }}
          >
            <colgroup>
              {cols === 3 ? (
                <>
                  <col style={{width: '27%'}} />
                  <col style={{width: '51%'}} />
                  <col style={{width: '22%'}} />
                </>
              ) : cols === 5 ? (
                <>
                  <col style={{width: '16%'}} />
                  <col style={{width: '16%'}} />
                  <col style={{width: '18%'}} />
                  <col style={{width: '26%'}} />
                  <col style={{width: '24%'}} />
                </>
              ) : null}
            </colgroup>
            <thead>
              <tr style={{backgroundColor: '#0F223D'}}>
                {table.headers.map((h, i) => (
                  <th
                    key={i}
                    style={{
                      padding: '6px 4px',
                      color: '#FFFFFF',
                      fontWeight: 700,
                      textAlign: 'center',
                      borderLeft: i > 0 ? '0.75px solid rgba(255,255,255,0.2)' : 'none',
                      wordBreak: 'break-word',
                      lineHeight: 1.45,
                      letterSpacing: 'normal',
                    }}
                  >
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {table.rows.length === 0 ? (
                <tr>
                  <td
                    colSpan={Math.max(1, cols)}
                    style={{
                      padding: '16px 6px',
                      textAlign: 'center',
                      color: '#6B7280',
                      fontSize: '10.5px',
                      lineHeight: 1.5,
                      backgroundColor: '#FAFAFA',
                    }}
                  >
                    {table.emptyText || tr('کوئی اندراج موجود نہیں', 'No entries')}
                  </td>
                </tr>
              ) : (
                table.rows.map((row, rIdx) => (
                  <tr
                    key={rIdx}
                    style={{
                      backgroundColor: rIdx % 2 === 0 ? '#FFFFFF' : '#F8FAFC',
                      borderTop: '0.75px solid #D1D5DB',
                    }}
                  >
                    {row.map((cell, cIdx) => {
                      const isAmtCol = cIdx === cols - 1;
                      const isEditedRow = Boolean(table.editedRowIndices?.includes(rIdx));
                      return (
                        <td
                          key={cIdx}
                          style={{
                            padding: '6px 4px',
                            textAlign: 'center',
                            verticalAlign: 'middle',
                            borderLeft: cIdx > 0 ? '0.75px solid #E5E7EB' : 'none',
                            backgroundColor: isEditedRow && isAmtCol ? '#FEF2F2' : 'transparent',
                            color: isEditedRow && isAmtCol
                              ? '#DC2626'
                              : isAmtCol
                              ? isGold
                                ? '#6E5218'
                                : '#0B192C'
                              : isEditedRow && cIdx === 1
                              ? '#B91C1C'
                              : '#1F2937',
                            fontWeight: isAmtCol || cIdx === 0 || isEditedRow ? 700 : 500,
                            whiteSpace: 'pre-line',
                            wordBreak: 'break-word',
                            lineHeight: 1.45,
                            letterSpacing: 'normal',
                          }}
                        >
                          {cell}
                        </td>
                      );
                    })}
                  </tr>
                ))
              )}

              {/* Total Row */}
              {table.totalRow && table.totalRow.length > 0 && (
                <tr
                  style={{
                    backgroundColor: totalBg,
                    borderTop: `1.5px solid ${borderColor}`,
                  }}
                >
                  {table.totalRow.map((val, cIdx) => (
                    <td
                      key={cIdx}
                      style={{
                        padding: '7px 4px',
                        textAlign: 'center',
                        fontWeight: 700,
                        fontSize: cols >= 5 ? '9.8px' : '10.4px',
                        lineHeight: 1.45,
                        color: totalText,
                        borderLeft: cIdx > 0 ? `0.75px solid ${summaryBorder}` : 'none',
                        wordBreak: 'break-word',
                        letterSpacing: 'normal',
                      }}
                    >
                      {val}
                    </td>
                  ))}
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Per-Table Summary Strip */}
        {table.summaryLines && table.summaryLines.length > 0 && (
          <div
            style={{
              backgroundColor: summaryBg,
              border: `1.25px solid ${summaryBorder}`,
              borderRadius: '6px',
              padding: '6px 8px',
              display: 'flex',
              flexDirection: 'column',
              gap: '3px',
            }}
          >
            {table.summaryLines.map((line, lIdx) => (
              <div
                key={lIdx}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '6px',
                  fontSize: line.bold ? '10.5px' : '9.5px',
                  fontWeight: line.bold ? 800 : 600,
                  color: line.bold ? totalText : '#374151',
                }}
              >
                <span>{line.label}</span>
                <span style={{fontWeight: 800, whiteSpace: 'nowrap'}}>{line.value}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  };

  return createPortal(
    <div
      dir={dir}
      className="fixed inset-0 z-[150] bg-[#E5E7EB] flex flex-col animate-fade-in"
    >
      {/* Top Bar: Back | Download PDF | Share PDF on WhatsApp */}
      <div className="no-print bg-[#0B192C] text-white px-3 py-2.5 flex items-center justify-between gap-2 shadow-md shrink-0 border-b border-[#C9A962]/30">
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-xl bg-white/10 hover:bg-white/20 flex items-center justify-center shrink-0 cursor-pointer"
            aria-label={tr('واپس', 'Back')}
          >
            <ArrowRight className={`w-5 h-5 ${isEn ? 'rotate-180' : ''}`} />
          </button>
          <span className="font-bold text-xs sm:text-sm truncate text-[#E5CF97]">{data.title}</span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={busy !== null}
            onClick={handleDownloadPdf}
            className="h-[38px] px-3 rounded-xl bg-[#C9A962] hover:bg-[#E5CF97] text-[#0B192C] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
          >
            <Download className="w-4 h-4" />
            <span>{busy === 'download' ? tr('تیار...', 'Wait...') : tr('ڈاؤن لوڈ', 'Download')}</span>
          </button>

          <button
            type="button"
            disabled={busy !== null}
            onClick={handleWhatsAppSharePdf}
            className="h-[38px] px-3 rounded-xl bg-[#25D366] hover:opacity-90 text-[#0B192C] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
          >
            <MessageCircle className="w-4 h-4" />
            <span>{busy === 'share' ? tr('تیار...', 'Wait...') : tr('واٹس ایپ', 'WhatsApp')}</span>
          </button>
        </div>
      </div>

      {hintMsg && (
        <div className="no-print bg-[#F2EFE9] border-b border-[#C9A962] px-4 py-2 text-xs font-semibold text-[#0B192C] text-center">
          {hintMsg}
        </div>
      )}

      {/* Scrollable Clean A4 White Statement Page */}
      <div className="flex-1 overflow-y-auto p-2.5 sm:p-6 flex justify-center items-start">
        <div
          className="print-only-sheet w-full max-w-[780px] shadow-xl"
          style={{backgroundColor: '#FFFFFF', borderRadius: '6px', overflow: 'hidden'}}
        >
          {/* Hex-only inline styles so html2canvas renders crisp pure Urdu/English PDF cleanly */}
          <div
            ref={sheetRef}
            dir={dir}
            style={{
              backgroundColor: '#FFFFFF',
              color: '#111827',
              padding: '16px',
              boxSizing: 'border-box',
              width: '100%',
              fontFamily: '"Noto Sans Arabic", system-ui, -apple-system, sans-serif',
              letterSpacing: 'normal',
              lineHeight: 1.45,
            }}
          >
            {/* Outer Midnight Sapphire Border Frame */}
            <div
              style={{
                border: '2.5px solid #0B192C',
                borderRadius: '12px',
                padding: '4px',
                backgroundColor: '#FFFFFF',
              }}
            >
              {/* Inner Champagne Gold Border Frame */}
              <div
                style={{
                  border: '1.5px solid #C9A962',
                  borderRadius: '8px',
                  padding: '10px 11px 12px',
                  backgroundColor: '#FFFFFF',
                }}
              >
                {/* Header Banner — Midnight Sapphire & Champagne Gold */}
                <div
                  style={{
                    background: 'linear-gradient(135deg, #0B192C 0%, #132E57 55%, #0D213F 100%)',
                    backgroundColor: '#0B192C',
                    borderRadius: '8px',
                    padding: '13px 16px',
                    border: '1px solid #C9A962',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '12px',
                    marginBottom: '8px',
                  }}
                >
                  <div style={{display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0}}>
                    <div
                      style={{
                        width: '44px',
                        height: '44px',
                        borderRadius: '10px',
                        backgroundColor: 'rgba(201,169,98,0.16)',
                        border: '1px solid #C9A962',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        flexShrink: 0,
                      }}
                    >
                      <BrandLogo customSrc={settings.logoDataUrl} size={32} />
                    </div>
                    <div style={{minWidth: 0}}>
                      <div
                        style={{
                          fontSize: '20px',
                          fontWeight: 800,
                          color: '#FFFFFF',
                          lineHeight: 1.25,
                        }}
                      >
                        {settings.shopName}
                      </div>
                      <div
                        style={{
                          fontSize: '10.5px',
                          fontWeight: 600,
                          color: '#E5CF97',
                          marginTop: '3px',
                        }}
                      >
                        {[
                          data.title,
                          settings.phone ? `${tr('رابطہ', 'Ph')}: ${settings.phone}` : '',
                        ]
                          .filter(Boolean)
                          .join('  •  ')}
                      </div>
                    </div>
                  </div>

                  {(data.badgeText || data.billNumber) && (
                    <div
                      style={{
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: isEn ? 'flex-end' : 'flex-start',
                        justifyContent: 'center',
                        gap: '5px',
                        flexShrink: 0,
                      }}
                    >
                      {data.badgeText && (
                        <div
                          style={{
                            backgroundColor: '#C9A962',
                            color: '#0B192C',
                            fontSize: '11px',
                            fontWeight: 700,
                            lineHeight: 1.35,
                            padding: '2px 14px 6px',
                            minWidth: '64px',
                            minHeight: '26px',
                            borderRadius: '999px',
                            display: 'inline-flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            textAlign: 'center',
                            whiteSpace: 'nowrap',
                          }}
                        >
                          {data.badgeText}
                        </div>
                      )}
                      {data.billNumber && (
                        <div
                          style={{
                            backgroundColor: 'rgba(255,255,255,0.12)',
                            border: '1px solid rgba(229,207,151,0.5)',
                            color: '#E5CF97',
                            fontSize: '10px',
                            fontWeight: 700,
                            lineHeight: 1.3,
                            padding: '2px 9px 4px',
                            borderRadius: '6px',
                            display: 'inline-flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            direction: 'ltr',
                          }}
                        >
                          #{data.billNumber}
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {/* Soft Champagne Notice Strip */}
                {noticeText && (
                  <div
                    style={{
                      backgroundColor: '#FDF8EC',
                      border: '1px solid #DFC27D',
                      borderRadius: '6px',
                      padding: '4px 12px 8px',
                      textAlign: 'center',
                      fontSize: '10.5px',
                      fontWeight: 700,
                      lineHeight: 1.4,
                      color: '#6E5218',
                      marginBottom: '8px',
                    }}
                  >
                    {noticeText}
                  </div>
                )}

                {/* Compact Customer & Date Meta Card */}
                <div
                  style={{
                    backgroundColor: '#F5F7FA',
                    border: '1px solid #D5DCE6',
                    borderRadius: '6px',
                    padding: '8px 12px',
                    marginBottom: '10px',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '4px',
                  }}
                >
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      flexWrap: 'wrap',
                      gap: '8px',
                    }}
                  >
                    <div style={{fontSize: '11.5px', color: '#0B192C', fontWeight: 700}}>
                      {data.partyName ? (
                        <>
                          <span style={{color: '#4B5563', fontWeight: 600}}>
                            {data.partyLabel || tr('کسٹمر کا نام', 'Customer')}:{' '}
                          </span>
                          <span style={{color: '#0B192C', fontWeight: 800}}>{data.partyName}</span>
                        </>
                      ) : (
                        <span>{data.title}</span>
                      )}
                    </div>
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '6px',
                        fontSize: '10.5px',
                        color: '#374151',
                        fontWeight: 700,
                      }}
                    >
                      {data.subtitle && (
                        <span
                          style={{
                            backgroundColor: '#0B192C',
                            color: '#E5CF97',
                            padding: '2px 8px',
                            borderRadius: '4px',
                            fontSize: '9.5px',
                            fontWeight: 700,
                          }}
                        >
                          {data.subtitle}
                        </span>
                      )}
                      {data.dateLabel && <span>{data.dateLabel}</span>}
                    </div>
                  </div>

                  {(data.partyPhone || data.partyAddress || data.timeLabel) && (
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        flexWrap: 'wrap',
                        gap: '8px',
                        fontSize: '10px',
                        color: '#4B5563',
                        borderTop: '0.75px dashed #CBD5E1',
                        paddingTop: '4px',
                      }}
                    >
                      <div style={{display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap'}}>
                        {data.partyPhone && (
                          <span style={{direction: 'ltr', fontWeight: 700, color: '#1F2937'}}>
                            Mob: {data.partyPhone}
                          </span>
                        )}
                        {data.partyAddress && <span>{data.partyAddress}</span>}
                      </div>
                      {data.timeLabel && <span style={{direction: 'ltr'}}>{data.timeLabel}</span>}
                    </div>
                  )}
                </div>

                {/* Summary Strip (only when no metricBoxes + no dualTables, or explicitly provided without dualTables) */}
                {!data.dualTables && data.summaryRows && data.summaryRows.length > 0 && (
                  <div
                    style={{
                      display: 'grid',
                      gridTemplateColumns: `repeat(${Math.min(data.summaryRows.length, 4)}, minmax(0, 1fr))`,
                      gap: '6px',
                      marginBottom: '12px',
                    }}
                  >
                    {data.summaryRows.map((row, idx) => {
                      const isRed = row.tone === 'red';
                      const isBlue = row.tone === 'green';
                      const boxBorder = isRed ? '#FCA5A5' : isBlue ? '#B8CBE3' : '#DFC27D';
                      const boxBg = isRed ? '#FEF2F2' : isBlue ? '#EDF2F9' : '#FDF8EC';
                      const valueColor = isRed ? '#DC2626' : isBlue ? '#1B3B6F' : '#0B192C';
                      return (
                        <div
                          key={idx}
                          style={{
                            border: `1.25px solid ${boxBorder}`,
                            backgroundColor: boxBg,
                            borderRadius: '7px',
                            padding: '7px 8px',
                            textAlign: 'center',
                          }}
                        >
                          <div style={{fontSize: '9.5px', color: '#4B5563', fontWeight: 700}}>
                            {row.label}
                          </div>
                          <div
                            style={{
                              fontSize: '13px',
                              fontWeight: 800,
                              color: valueColor,
                              marginTop: '2px',
                            }}
                          >
                            {row.value}
                          </div>
                          {row.sublabel && (
                            <div
                              style={{
                                fontSize: '9px',
                                fontWeight: 700,
                                color: valueColor,
                                marginTop: '1px',
                              }}
                            >
                              {row.sublabel}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* Side-by-Side Dual Tables (Matches Screenshot Design!) */}
                {data.dualTables && (
                  <div
                    style={{
                      display: 'grid',
                      gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1fr)',
                      gap: '8px',
                      alignItems: 'start',
                      marginBottom: '10px',
                    }}
                  >
                    {renderSingleDualTable(data.dualTables[0], 0)}
                    {renderSingleDualTable(data.dualTables[1], 1)}
                  </div>
                )}

                {/* Fallback Single Clean Table (for All-Workers / Customers / General Reports) */}
                {!data.dualTables &&
                  data.tableHeaders &&
                  data.tableRows &&
                  data.tableRows.length > 0 && (
                    <div
                      style={{
                        border: '1.25px solid #1B3B6F',
                        borderRadius: '7px',
                        overflow: 'hidden',
                        marginBottom: '10px',
                      }}
                    >
                      <table
                        style={{
                          width: '100%',
                          borderCollapse: 'collapse',
                          fontSize: colCount >= 6 ? '9.8px' : '10.5px',
                        }}
                      >
                        <thead>
                          <tr style={{backgroundColor: '#0B192C'}}>
                            {data.tableHeaders.map((h, i) => (
                              <th
                                key={i}
                                style={{
                                  padding: colCount >= 6 ? '7px 4px' : '7px 6px',
                                  textAlign:
                                    i === 0 || i === 1 ? (isEn ? 'left' : 'right') : 'center',
                                  fontWeight: 700,
                                  color: '#E5CF97',
                                  borderLeft:
                                    i > 0 ? '0.75px solid rgba(255,255,255,0.16)' : 'none',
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
                            <tr
                              key={rIdx}
                              style={{
                                backgroundColor: rIdx % 2 === 0 ? '#FFFFFF' : '#F8FAFC',
                                borderTop: '0.75px solid #E5E7EB',
                              }}
                            >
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
                                const isBlue =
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
                                      padding: colCount >= 6 ? '6px 4px' : '7px 5px',
                                      textAlign:
                                        cIdx === 0 || cIdx === 1
                                          ? isEn
                                            ? 'left'
                                            : 'right'
                                          : 'center',
                                      verticalAlign: 'top',
                                      whiteSpace: 'pre-line',
                                      lineHeight: 1.4,
                                      wordBreak: 'break-word',
                                      borderLeft: cIdx > 0 ? '0.75px solid #E5E7EB' : 'none',
                                      backgroundColor: isLastCol ? '#EDF2F9' : 'transparent',
                                      color: isLastCol
                                        ? isRed
                                          ? '#DC2626'
                                          : isBlue
                                          ? '#1B3B6F'
                                          : '#0B192C'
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

                {/* 3 Summary Metric Boxes */}
                {data.metricBoxes && data.metricBoxes.length > 0 && (
                  <div
                    style={{
                      display: 'grid',
                      gridTemplateColumns: `repeat(${data.metricBoxes.length}, minmax(0, 1fr))`,
                      gap: '8px',
                      marginBottom: '10px',
                    }}
                  >
                    {data.metricBoxes.map((box, bIdx) => {
                      const tone = box.tone || (bIdx === 2 ? 'gold' : bIdx === 1 ? 'sapphire' : 'default');
                      const border =
                        tone === 'gold'
                          ? '#C9A962'
                          : tone === 'sapphire'
                          ? '#1B3B6F'
                          : tone === 'red'
                          ? '#DC2626'
                          : '#94A3B8';
                      const bg =
                        tone === 'gold'
                          ? '#FDF8EC'
                          : tone === 'sapphire'
                          ? '#EDF2F9'
                          : tone === 'red'
                          ? '#FEF2F2'
                          : '#F8FAFC';
                      const text =
                        tone === 'gold'
                          ? '#6E5218'
                          : tone === 'sapphire'
                          ? '#132E57'
                          : tone === 'red'
                          ? '#B91C1C'
                          : '#0B192C';
                      return (
                        <div
                          key={bIdx}
                          style={{
                            border: `1.5px solid ${border}`,
                            backgroundColor: bg,
                            borderRadius: '7px',
                            padding: '8px 6px',
                            textAlign: 'center',
                          }}
                        >
                          <div
                            style={{
                              fontSize: '9.5px',
                              fontWeight: 700,
                              color: text,
                              marginBottom: '2px',
                            }}
                          >
                            {box.label}
                          </div>
                          <div
                            style={{
                              fontSize: '14px',
                              fontWeight: 800,
                              color: '#0B192C',
                              lineHeight: 1.2,
                            }}
                          >
                            {box.value}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* Grand Total Banner — Midnight Sapphire & Champagne Gold */}
                {data.footerTotalLabel && data.footerTotalValue && (
                  <div
                    style={{
                      background: 'linear-gradient(135deg, #0B192C 0%, #132E57 100%)',
                      backgroundColor: '#0B192C',
                      border: '2px solid #C9A962',
                      borderRadius: '8px',
                      padding: '9px 16px 13px',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: '12px',
                      marginBottom: '10px',
                    }}
                  >
                    <span style={{fontSize: '13px', fontWeight: 700, lineHeight: 1.4, color: '#E5CF97'}}>
                      {data.footerTotalLabel}
                    </span>
                    <span style={{fontSize: '18px', fontWeight: 800, lineHeight: 1.35, color: '#FFFFFF', whiteSpace: 'nowrap'}}>
                      {data.footerTotalValue}
                    </span>
                  </div>
                )}

                {/* Notes (if any) */}
                {data.notes && (
                  <div
                    style={{
                      marginBottom: '10px',
                      padding: '8px 10px',
                      borderRadius: '6px',
                      backgroundColor: '#F8FAFC',
                      border: '1px solid #CBD5E1',
                      fontSize: '10.5px',
                      color: '#374151',
                    }}
                  >
                    <strong style={{color: '#0B192C'}}>{tr('نوٹ', 'Note')}: </strong>
                    {data.notes}
                  </div>
                )}

                {/* Divider Label */}
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '8px',
                    margin: '8px 0',
                    fontSize: '9px',
                    color: '#64748B',
                    fontWeight: 700,
                  }}
                >
                  <div style={{flex: 1, height: '0.75px', borderBottom: '1px dashed #CBD5E1'}} />
                  <span>
                    {tr(
                      'مصدقہ کمپیوٹرائزڈ رسید  •  اعتماد اور معیار کی ضمانت',
                      'Verified Computerized Receipt  •  Trusted Quality'
                    )}
                  </span>
                  <div style={{flex: 1, height: '0.75px', borderBottom: '1px dashed #CBD5E1'}} />
                </div>

                {/* Thank-You & Signature Footer */}
                <div
                  style={{
                    border: '1px solid #CBD5E1',
                    borderRadius: '7px',
                    backgroundColor: '#FAFAFA',
                    padding: '9px 12px',
                    display: 'flex',
                    alignItems: 'flex-end',
                    justifyContent: 'space-between',
                    gap: '14px',
                  }}
                >
                  <div style={{fontSize: '9.5px', color: '#374151', lineHeight: 1.55}}>
                    <div
                      style={{
                        fontSize: '11px',
                        fontWeight: 800,
                        color: '#0B192C',
                        marginBottom: '2px',
                      }}
                    >
                      {data.thankYouTitle ||
                        tr('ہمارے ساتھ کاروبار کرنے کا تہہ دل سے شکریہ!', 'Thank you for doing business with us!')}
                    </div>
                    {(
                      data.thankYouBullets || [
                        tr(
                          'براہ کرم حساب، رقم اور تاریخ موقع پر تسلی سے چیک فرما لیں۔',
                          'Please verify all amounts, entries, and dates carefully.'
                        ),
                        tr(
                          `یہ کمپیوٹرائزڈ اسٹیٹمنٹ ${todayStr} کو جاری کی گئی ہے۔`,
                          `Computerized statement issued on ${todayStr}.`
                        ),
                      ]
                    ).map((bullet, idx) => (
                      <div key={idx}>• {bullet}</div>
                    ))}
                  </div>

                  <div
                    style={{
                      border: '1px solid #94A3B8',
                      borderRadius: '6px',
                      backgroundColor: '#FFFFFF',
                      padding: '24px 14px 10px',
                      minWidth: '148px',
                      textAlign: 'center',
                      flexShrink: 0,
                    }}
                  >
                    <div
                      style={{
                        borderTop: '1px solid #475569',
                        paddingTop: '4px',
                        fontSize: '9.5px',
                        fontWeight: 700,
                        lineHeight: 1.4,
                        color: '#0B192C',
                      }}
                    >
                      {tr('دستخط و مہر پروپرائٹر', 'Signature & Stamp')}
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* AbuHamad Graphics Promotional Footer Bar with Clickable PDF WhatsApp Link */}
            {showPromoBanner && (() => {
              const promoWaUrl = `https://wa.me/923329106002?text=${encodeURIComponent(
                isEn
                  ? 'Assalam-o-Alaikum! I saw your invoice app (AbuHamad Asaan Karobar) and want a custom app for my business.'
                  : 'السلام علیکم! میں نے آپ کا بل/اسٹیٹمنٹ سسٹم (ابوحماد آسان کاروبار) دیکھا، مجھے اپنے کاروبار کے لیے ایسی ایپ بنوانی ہے۔'
              )}`;
              return (
                <div
                  style={{
                    marginTop: '8px',
                    background: 'linear-gradient(135deg, #0B192C 0%, #132E57 100%)',
                    backgroundColor: '#0B192C',
                    border: '1.5px solid #C9A962',
                    borderRadius: '8px',
                    padding: '7px 12px 9px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '10px',
                  }}
                >
                  <div style={{display: 'flex', alignItems: 'center', gap: '8px', minWidth: 0}}>
                    <div
                      style={{
                        backgroundColor: '#C9A962',
                        color: '#0B192C',
                        fontWeight: 800,
                        fontSize: '10px',
                        lineHeight: 1,
                        padding: '5px 7px',
                        borderRadius: '5px',
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        letterSpacing: 'normal',
                        flexShrink: 0,
                      }}
                    >
                      AH
                    </div>
                    <div
                      style={{
                        fontSize: '10px',
                        fontWeight: 700,
                        color: '#E5CF97',
                        lineHeight: 1.4,
                      }}
                    >
                      {tr(
                        'ابوحماد گرافکس • اپنے کاروبار کے لیے ایسا جدید ایپ سسٹم بنوانے کے لیے واٹس ایپ پر کلک کریں',
                        'AbuHamad Graphics • Tap WhatsApp for custom business apps & digital ledgers'
                      )}
                    </div>
                  </div>

                  <a
                    href={promoWaUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    data-pdf-link={promoWaUrl}
                    style={{
                      backgroundColor: '#16A34A',
                      color: '#FFFFFF',
                      textDecoration: 'none',
                      fontSize: '10.5px',
                      fontWeight: 700,
                      lineHeight: 1.35,
                      padding: '4px 14px 7px',
                      borderRadius: '999px',
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: '6px',
                      whiteSpace: 'nowrap',
                      flexShrink: 0,
                      direction: dir,
                    }}
                  >
                    <svg
                      width="13"
                      height="13"
                      viewBox="0 0 24 24"
                      fill="#FFFFFF"
                      xmlns="http://www.w3.org/2000/svg"
                      style={{display: 'block', flexShrink: 0, marginTop: '2px'}}
                    >
                      <path d="M12.04 2C6.58 2 2.13 6.45 2.13 11.91C2.13 13.66 2.59 15.36 3.45 16.86L2.05 22L7.3 20.62C8.75 21.41 10.38 21.83 12.04 21.83C17.5 21.83 21.95 17.38 21.95 11.92C21.95 6.46 17.5 2 12.04 2ZM17.64 16.05C17.4 16.72 16.25 17.33 15.72 17.38C15.23 17.43 14.6 17.45 13.91 17.23C13.49 17.1 12.95 16.92 12.26 16.62C9.36 15.37 7.47 12.44 7.32 12.24C7.18 12.05 6.14 10.67 6.14 9.24C6.14 7.82 6.89 7.12 7.15 6.83C7.42 6.54 7.73 6.47 7.93 6.47C8.12 6.47 8.32 6.47 8.49 6.48C8.67 6.49 8.91 6.41 9.15 6.99C9.39 7.57 9.98 9.01 10.05 9.15C10.12 9.3 10.17 9.47 10.07 9.66C9.98 9.86 9.93 9.98 9.78 10.15C9.64 10.32 9.48 10.52 9.35 10.65C9.2 10.8 9.05 10.96 9.22 11.25C9.39 11.54 9.98 12.5 10.85 13.28C11.97 14.28 12.91 14.59 13.2 14.73C13.49 14.88 13.66 14.85 13.83 14.66C14 14.47 14.56 13.81 14.76 13.52C14.95 13.23 15.14 13.28 15.41 13.38C15.68 13.47 17.12 14.18 17.41 14.33C17.7 14.47 17.9 14.54 17.97 14.67C18.04 14.79 18.04 15.38 17.64 16.05Z" />
                    </svg>
                    <span>{tr('واٹس ایپ رابطہ', 'WhatsApp Contact')}</span>
                  </a>
                </div>
              );
            })()}
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
};
