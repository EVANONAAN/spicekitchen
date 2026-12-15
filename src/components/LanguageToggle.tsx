'use client';

import { useAppLanguage } from '@/lib/i18n';

export function LanguageToggle({ dark = false }: { dark?: boolean }) {
  const [lang, setLang] = useAppLanguage();

  return (
    <div
      role="group"
      aria-label="Language switch"
      className={`inline-flex shrink-0 items-center rounded-full p-0.5 text-xs font-bold shadow-xs ring-1 ${
        dark
          ? 'bg-black/35 text-white ring-white/25'
          : 'bg-[#FFF1EE] text-[#5C3A3D] ring-[#F5D6D3]'
      }`}
    >
      <button
        type="button"
        onClick={() => setLang('en')}
        className={`rounded-full px-2.5 py-1 transition ${
          lang === 'en'
            ? 'bg-[#C30B12] text-white shadow-xs'
            : dark
            ? 'text-white/80 hover:text-white'
            : 'text-[#5C3A3D] hover:text-[#C30B12]'
        }`}
      >
        EN
      </button>
      <button
        type="button"
        onClick={() => setLang('ta')}
        className={`rounded-full px-2.5 py-1 transition ${
          lang === 'ta'
            ? 'bg-[#C30B12] text-[#FAC50F] shadow-xs'
            : dark
            ? 'text-white/80 hover:text-white'
            : 'text-[#5C3A3D] hover:text-[#C30B12]'
        }`}
      >
        தமிழ்
      </button>
    </div>
  );
}
