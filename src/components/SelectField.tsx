import React from 'react';
import { ChevronDown } from 'lucide-react';

export interface SelectFieldProps
  extends Omit<React.SelectHTMLAttributes<HTMLSelectElement>, 'size'> {
  size?: 'sm' | 'md';
  variant?: 'toolbar' | 'form';
  tone?: 'default' | 'emerald' | 'sky' | 'red';
  mono?: boolean;
  containerClassName?: string;
  selectClassName?: string;
}

const TONE_CLASSES: Record<
  NonNullable<SelectFieldProps['tone']>,
  Record<'toolbar' | 'form', string>
> = {
  default: {
    toolbar: 'border-slate-200 bg-white text-slate-700 hover:border-slate-300',
    form: 'border-slate-300 bg-white text-slate-900 hover:border-slate-400',
  },
  emerald: {
    toolbar: 'border-emerald-200 bg-emerald-50 text-emerald-800 hover:border-emerald-300',
    form: 'border-emerald-200 bg-emerald-50 text-emerald-800 hover:border-emerald-300',
  },
  sky: {
    toolbar: 'border-sky-200 bg-sky-50 text-sky-800 hover:border-sky-300',
    form: 'border-sky-200 bg-sky-50 text-sky-800 hover:border-sky-300',
  },
  red: {
    toolbar: 'border-red-200 bg-red-50 text-red-700 hover:border-red-300',
    form: 'border-red-200 bg-red-50 text-red-700 hover:border-red-300',
  },
};

export const SelectField: React.FC<SelectFieldProps> = ({
  size = 'md',
  variant = 'toolbar',
  tone = 'default',
  mono = false,
  containerClassName = '',
  selectClassName = '',
  className = '',
  disabled,
  children,
  ...rest
}) => {
  const heightCls =
    size === 'sm' ? 'h-7 text-[11px] pl-2.5 pr-6' : 'h-9 text-xs pl-3 pr-8';
  const toneCls = TONE_CLASSES[tone][variant];
  const iconToneCls =
    tone === 'emerald'
      ? 'text-emerald-600'
      : tone === 'sky'
        ? 'text-sky-600'
        : tone === 'red'
          ? 'text-red-500'
          : 'text-slate-400';

  return (
    <div
      className={`relative inline-flex items-center max-w-full ${containerClassName} ${className}`.trim()}
    >
      <select
        disabled={disabled}
        className={`w-full appearance-none truncate rounded-md border ${heightCls} ${toneCls} ${
          mono ? 'font-mono' : ''
        } transition-colors focus:border-[#6E2B8B] focus:outline-none focus:ring-2 focus:ring-[#6E2B8B]/15 disabled:cursor-not-allowed disabled:bg-slate-50 disabled:text-slate-400 ${selectClassName}`.trim()}
        {...rest}
      >
        {children}
      </select>
      <ChevronDown
        aria-hidden="true"
        className={`pointer-events-none absolute top-1/2 -translate-y-1/2 ${iconToneCls} ${
          size === 'sm' ? 'h-3 w-3 right-2' : 'h-3.5 w-3.5 right-2.5'
        }`}
      />
    </div>
  );
};
