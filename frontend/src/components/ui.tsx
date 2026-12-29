import React from 'react';
import { cn } from '../lib/utils';

export const Card: React.FC<React.HTMLAttributes<HTMLDivElement>> = ({ className, children, ...props }) => (
  <div
    className={cn(
      'bg-white rounded-2xl border border-slate-200/80 shadow-soft transition-shadow',
      className
    )}
    {...props}
  >
    {children}
  </div>
);

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'teal' | 'outline' | 'ghost' | 'danger' | 'success';
  size?: 'sm' | 'md' | 'lg';
}

export const Button: React.FC<ButtonProps> = ({
  variant = 'primary',
  size = 'md',
  className,
  children,
  ...props
}) => {
  const variants: Record<string, string> = {
    primary: 'bg-navy-800 text-white hover:bg-navy-700 shadow-sm disabled:opacity-50',
    teal: 'bg-tealbrand-600 text-white hover:bg-tealbrand-700 shadow-sm disabled:opacity-50',
    outline: 'bg-white text-slate-800 border border-slate-300 hover:bg-slate-50 disabled:opacity-50',
    ghost: 'bg-transparent text-slate-700 hover:bg-slate-100 disabled:opacity-50',
    danger: 'bg-rose-600 text-white hover:bg-rose-700 shadow-sm disabled:opacity-50',
    success: 'bg-emerald-600 text-white hover:bg-emerald-700 shadow-sm disabled:opacity-50',
  };
  const sizes: Record<string, string> = {
    sm: 'px-3 py-1.5 text-xs rounded-lg gap-1.5',
    md: 'px-4 py-2.5 text-sm rounded-xl gap-2',
    lg: 'px-6 py-3.5 text-base rounded-2xl gap-2.5 font-semibold',
  };
  return (
    <button
      className={cn(
        'inline-flex items-center justify-center font-medium transition-all active:scale-[0.99] focus:outline-none focus:ring-2 focus:ring-tealbrand-500/40',
        variants[variant],
        sizes[size],
        className
      )}
      {...props}
    >
      {children}
    </button>
  );
};

export const Badge: React.FC<{
  children: React.ReactNode;
  className?: string;
}> = ({ children, className }) => (
  <span
    className={cn(
      'inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium border whitespace-nowrap',
      className || 'bg-slate-100 text-slate-700 border-slate-200'
    )}
  >
    {children}
  </span>
);

export const Input: React.FC<React.InputHTMLAttributes<HTMLInputElement>> = ({ className, ...props }) => (
  <input
    className={cn(
      'w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-tealbrand-500 focus:outline-none focus:ring-2 focus:ring-tealbrand-500/20',
      className
    )}
    {...props}
  />
);

export const Textarea: React.FC<React.TextareaHTMLAttributes<HTMLTextAreaElement>> = ({ className, ...props }) => (
  <textarea
    className={cn(
      'w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-tealbrand-500 focus:outline-none focus:ring-2 focus:ring-tealbrand-500/20',
      className
    )}
    {...props}
  />
);

export const Select: React.FC<React.SelectHTMLAttributes<HTMLSelectElement>> = ({ className, children, ...props }) => (
  <select
    className={cn(
      'w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-tealbrand-500 focus:outline-none focus:ring-2 focus:ring-tealbrand-500/20',
      className
    )}
    {...props}
  >
    {children}
  </select>
);

export const DemoBanner: React.FC<{ message?: string; className?: string }> = ({ message, className }) => (
  <div
    className={cn(
      'flex items-center gap-2 rounded-xl bg-amber-50 border border-amber-200 px-3.5 py-2 text-xs text-amber-900',
      className
    )}
  >
    <span className="inline-block h-2 w-2 rounded-full bg-amber-500 shrink-0" />
    <span>
      {message ||
        'Demonstration Data Notice: Sample village records, land notices, and valuation figures are shown for hackathon demonstration only and are not official government records.'}
    </span>
  </div>
);

export const StatCard: React.FC<{
  label: string;
  value: string | number;
  sub?: string;
  icon: React.ReactNode;
  accent?: string;
}> = ({ label, value, sub, icon, accent = 'bg-navy-50 text-navy-800' }) => (
  <Card className="p-5 flex items-start justify-between gap-3">
    <div className="min-w-0">
      <p className="text-xs font-medium text-slate-500 uppercase tracking-wide">{label}</p>
      <p className="mt-1.5 text-2xl sm:text-3xl font-bold text-navy-900">{value}</p>
      {sub && <p className="mt-1 text-xs text-slate-500">{sub}</p>}
    </div>
    <div className={cn('p-3 rounded-2xl shrink-0', accent)}>{icon}</div>
  </Card>
);

export const PageHeader: React.FC<{
  title: string;
  subtitle?: string;
  badge?: string;
  actions?: React.ReactNode;
}> = ({ title, subtitle, badge, actions }) => (
  <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-6">
    <div>
      {badge && (
        <span className="inline-block mb-1.5 px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wider rounded-full bg-tealbrand-50 text-tealbrand-700 border border-tealbrand-200">
          {badge}
        </span>
      )}
      <h1 className="text-2xl sm:text-3xl font-bold text-navy-900 tracking-tight">{title}</h1>
      {subtitle && <p className="mt-1 text-sm text-slate-600">{subtitle}</p>}
    </div>
    {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
  </div>
);
