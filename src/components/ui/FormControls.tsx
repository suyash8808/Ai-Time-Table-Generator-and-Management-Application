import React from 'react';

interface FormFieldProps {
  label: string;
  htmlFor?: string;
  required?: boolean;
  hint?: string;
  error?: string;
  children: React.ReactNode;
}

export function FormField({
  label,
  htmlFor,
  required,
  hint,
  error,
  children,
}: FormFieldProps) {
  return (
    <div className="space-y-1.5">
      <div className="flex items-baseline justify-between gap-2">
        <label
          htmlFor={htmlFor}
          className="block text-sm font-medium text-slate-800"
        >
          {label}
          {required && <span className="ml-0.5 text-red-600">*</span>}
        </label>
        {hint && !error && (
          <span className="text-xs text-slate-500">{hint}</span>
        )}
      </div>
      {children}
      {error && (
        <p role="alert" className="text-xs font-medium text-red-600">
          {error}
        </p>
      )}
    </div>
  );
}

interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  hasError?: boolean;
}

export function Input({ hasError, className = '', ...props }: InputProps) {
  return (
    <input
      className={`w-full h-10 px-3 rounded-lg border bg-white text-sm text-slate-900 placeholder:text-slate-400 transition-colors duration-150 disabled:bg-slate-50 disabled:text-slate-500 ${
        hasError
          ? 'border-red-400 focus:border-red-500'
          : 'border-slate-200 hover:border-slate-300 focus:border-blue-600'
      } ${className}`}
      {...props}
    />
  );
}

interface SelectProps extends React.SelectHTMLAttributes<HTMLSelectElement> {
  hasError?: boolean;
}

export function Select({
  hasError,
  className = '',
  children,
  ...props
}: SelectProps) {
  return (
    <select
      className={`w-full h-10 px-3 rounded-lg border bg-white text-sm text-slate-900 transition-colors duration-150 disabled:bg-slate-50 disabled:text-slate-500 ${
        hasError
          ? 'border-red-400 focus:border-red-500'
          : 'border-slate-200 hover:border-slate-300 focus:border-blue-600'
      } ${className}`}
      {...props}
    >
      {children}
    </select>
  );
}

interface TextareaProps extends React.TextareaHTMLAttributes<HTMLTextAreaElement> {
  hasError?: boolean;
}

export function Textarea({ hasError, className = '', ...props }: TextareaProps) {
  return (
    <textarea
      className={`w-full px-3 py-2 rounded-lg border bg-white text-sm text-slate-900 placeholder:text-slate-400 transition-colors duration-150 disabled:bg-slate-50 disabled:text-slate-500 resize-y ${
        hasError
          ? 'border-red-400 focus:border-red-500'
          : 'border-slate-200 hover:border-slate-300 focus:border-blue-600'
      } ${className}`}
      {...props}
    />
  );
}
