import React, {useEffect, useRef, useState} from 'react';
import {Mic, MicOff} from 'lucide-react';
import {useAppData} from '../context/AppDataContext';
import {useLanguage} from '../i18n/LanguageContext';

interface SpeechRecognitionEventLike {
  results: {
    [index: number]: {
      [index: number]: {
        transcript: string;
      };
    };
  };
}

interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  start: () => void;
  stop: () => void;
  onresult: ((ev: SpeechRecognitionEventLike) => void) | null;
  onerror: ((ev: {error?: string}) => void) | null;
  onend: (() => void) | null;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

const getSpeechCtor = (): SpeechRecognitionCtor | null => {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return w.SpeechRecognition || w.webkitSpeechRecognition || null;
};

interface VoiceInputButtonProps {
  onTranscript: (text: string) => void;
  className?: string;
}

export const VoiceInputButton: React.FC<VoiceInputButtonProps> = ({onTranscript, className = ''}) => {
  const {isEn, tr} = useLanguage();
  const {notify} = useAppData();
  const [listening, setListening] = useState(false);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);

  useEffect(() => {
    return () => {
      try {
        recognitionRef.current?.stop();
      } catch {
        // Ignore cleanup stop errors
      }
    };
  }, []);

  const handleToggle = () => {
    if (listening) {
      try {
        recognitionRef.current?.stop();
      } catch {
        // Ignore stop errors
      }
      setListening(false);
      return;
    }

    const Ctor = getSpeechCtor();
    if (!Ctor) {
      notify(
        tr(
          'اس براؤزر میں ڈائریکٹ وائس ٹائپنگ دستیاب نہیں۔ اپنے Gboard کی بورڈ کا مائیک بٹن دبا کر اردو بولیں۔',
          'Direct voice typing is not supported here. Please use the microphone icon on your Gboard keyboard.'
        ),
        'info'
      );
      return;
    }

    try {
      const rec = new Ctor();
      rec.lang = isEn ? 'en-US' : 'ur-PK';
      rec.continuous = false;
      rec.interimResults = false;
      rec.maxAlternatives = 1;

      rec.onresult = (event) => {
        const spoken = event?.results?.[0]?.[0]?.transcript?.trim();
        if (spoken) {
          onTranscript(spoken);
        }
      };

      rec.onerror = (ev) => {
        const code = ev?.error || '';
        if (code !== 'no-speech' && code !== 'aborted') {
          notify(
            tr(
              'آواز سننے میں مسئلہ آیا۔ انٹرنیٹ یا Gboard مائیک استعمال کریں۔',
              'Could not capture voice. Check mic permission or use Gboard mic.'
            ),
            'info'
          );
        }
        setListening(false);
      };

      rec.onend = () => {
        setListening(false);
        recognitionRef.current = null;
      };

      recognitionRef.current = rec;
      setListening(true);
      rec.start();
    } catch {
      setListening(false);
      notify(
        tr(
          'مائیک شروع نہیں ہو سکا۔ Gboard کی بورڈ کا مائیک بٹن استعمال کریں۔',
          'Could not start microphone. Please use your Gboard mic button.'
        ),
        'info'
      );
    }
  };

  return (
    <button
      type="button"
      onClick={handleToggle}
      aria-label={
        listening
          ? tr('وائس ٹائپنگ بند کریں', 'Stop voice typing')
          : tr('اردو میں بول کر لکھیں', 'Speak to type')
      }
      title={
        listening
          ? tr('سن رہا ہے... بند کرنے کے لیے دبائیں', 'Listening... tap to stop')
          : tr('بول کر لکھیں (وائس ٹائپنگ)', 'Voice typing')
      }
      className={`shrink-0 w-[40px] h-[40px] rounded-xl flex items-center justify-center transition-all cursor-pointer active:scale-95 ${
        listening
          ? 'bg-red-600 text-white shadow-md animate-pulse'
          : 'bg-[#0B192C] hover:bg-[#1B3B6F] text-[#E5CF97] border border-[#C9A962]/50'
      } ${className}`}
    >
      {listening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
    </button>
  );
};
