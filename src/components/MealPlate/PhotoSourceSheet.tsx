import React from 'react';
import { Camera, Image as ImageIcon, Sparkles, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import BottomSheet from '../common/BottomSheet';
import { Haptics } from '../../lib/haptics';

interface PhotoSourceSheetProps {
  isOpen: boolean;
  title: string;
  subtitle?: string;
  onClose: () => void;
  onSelectSource: (source: 'camera' | 'gallery') => void;
}

export default function PhotoSourceSheet({
  isOpen,
  title,
  subtitle,
  onClose,
  onSelectSource,
}: PhotoSourceSheetProps) {
  const { t } = useTranslation();

  return (
    <BottomSheet
      isOpen={isOpen}
      onClose={onClose}
      zIndexClass="z-[70]"
      maxWidthClass="max-w-md"
      variant="solid"
      noPadding
      className="p-5 sm:p-6 space-y-4"
    >
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-2xl bg-indigo-500/12 text-indigo-500 flex items-center justify-center shrink-0">
            <Sparkles size={20} />
          </div>
          <div className="min-w-0">
            <h3 className="text-base font-black text-slate-900 dark:text-white truncate">
              {title}
            </h3>
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400 truncate">
              {subtitle || t('camera.choose_source_subtitle', { defaultValue: 'Wybierz sposób dodania zdjęcia' })}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => {
            Haptics.light();
            onClose();
          }}
          className="p-2 rounded-full text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 bg-slate-100 dark:bg-slate-800 transition-all active:scale-95 cursor-pointer shrink-0"
          aria-label={t('common.cancel', { defaultValue: 'Anuluj' })}
        >
          <X size={16} />
        </button>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <button
          type="button"
          onClick={() => {
            Haptics.medium();
            onSelectSource('camera');
          }}
          className="group p-4 rounded-3xl bg-gradient-to-br from-indigo-500/12 via-cyan-500/8 to-transparent border border-indigo-500/25 hover:border-indigo-500/50 text-left transition-all active:scale-[0.97] cursor-pointer space-y-2.5"
        >
          <div className="w-11 h-11 rounded-2xl bg-indigo-600 text-white shadow-md shadow-indigo-500/25 flex items-center justify-center group-hover:scale-105 transition-transform">
            <Camera size={22} />
          </div>
          <div>
            <p className="text-sm font-black text-slate-900 dark:text-white leading-tight">
              {t('camera.source_camera', { defaultValue: 'Aparat' })}
            </p>
            <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400 mt-0.5 leading-snug">
              {t('camera.source_camera_desc', { defaultValue: 'Zrób zdjęcie na żywo' })}
            </p>
          </div>
        </button>

        <button
          type="button"
          onClick={() => {
            Haptics.medium();
            onSelectSource('gallery');
          }}
          className="group p-4 rounded-3xl bg-gradient-to-br from-emerald-500/12 via-teal-500/8 to-transparent border border-emerald-500/25 hover:border-emerald-500/50 text-left transition-all active:scale-[0.97] cursor-pointer space-y-2.5"
        >
          <div className="w-11 h-11 rounded-2xl bg-emerald-600 text-white shadow-md shadow-emerald-500/25 flex items-center justify-center group-hover:scale-105 transition-transform">
            <ImageIcon size={22} />
          </div>
          <div>
            <p className="text-sm font-black text-slate-900 dark:text-white leading-tight">
              {t('camera.source_gallery', { defaultValue: 'Galeria / Plik' })}
            </p>
            <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400 mt-0.5 leading-snug">
              {t('camera.source_gallery_desc', { defaultValue: 'Wybierz z pamięci telefonu' })}
            </p>
          </div>
        </button>
      </div>
    </BottomSheet>
  );
}
