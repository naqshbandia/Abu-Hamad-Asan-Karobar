import React, {useState} from 'react';
import {useLanguage} from '../i18n/LanguageContext';
import {DEFAULT_LOGO_PATH} from '../utils/format';

interface BrandLogoProps {
  customSrc?: string;
  size?: number;
  className?: string;
}

export const BrandLogo: React.FC<BrandLogoProps> = ({customSrc, size = 44, className = ''}) => {
  const {tr} = useLanguage();
  const [failed, setFailed] = useState(false);
  const src = customSrc || DEFAULT_LOGO_PATH;

  if (failed) {
    return (
      <div
        style={{
          width: size,
          height: size,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          borderRadius: '12px',
          backgroundColor: '#092D26',
          border: '1px solid #D4AF37',
          flexShrink: 0,
        }}
        className={className}
        aria-label={tr('ابوحماد آسان کاروبار', 'AbuHamad Asaan Karobar')}
      >
        <svg viewBox="0 0 64 64" width="72%" height="72%" fill="none">
          <polygon
            points="32,4 40,14 52,14 52,26 60,32 52,38 52,50 40,50 32,60 24,50 12,50 12,38 4,32 12,26 12,14 24,14"
            stroke="#D4AF37"
            strokeWidth="2.5"
            strokeLinejoin="round"
          />
          <path
            d="M21,24 C25,22 29,23 32,26 C35,23 39,22 43,24 L43,40 C39,38 35,39 32,42 C29,39 25,38 21,40 Z"
            stroke="#E4C56E"
            strokeWidth="2.5"
            strokeLinejoin="round"
          />
          <line x1="32" y1="26" x2="32" y2="42" stroke="#E4C56E" strokeWidth="2" />
        </svg>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={tr('ابوحماد آسان کاروبار لوگو', 'AbuHamad Asaan Karobar Logo')}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      style={{
        width: size,
        height: size,
        borderRadius: '12px',
        objectFit: 'contain',
        flexShrink: 0,
        border: '1px solid #D4AF37',
        backgroundColor: '#FFFFFF',
      }}
      className={className}
    />
  );
};
