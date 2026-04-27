import type {
  InputHTMLAttributes,
  PropsWithChildren,
  SelectHTMLAttributes,
  TextareaHTMLAttributes,
} from 'react';

type FieldProps = PropsWithChildren<{
  label: string;
  hint?: string;
}>;

export function Field({ label, hint, children }: FieldProps) {
  return (
    <label className="flex flex-col gap-2">
      <span className="text-sm font-medium text-ink">{label}</span>
      {children}
      {hint ? <span className="text-xs leading-5 text-muted">{hint}</span> : null}
    </label>
  );
}

type InputProps = InputHTMLAttributes<HTMLInputElement>;

export function TextInput(props: InputProps) {
  return (
    <input
      className="h-10 w-full rounded-[12px] border border-line bg-white/92 px-3 text-sm leading-5 text-ink shadow-[inset_0_1px_0_rgba(255,255,255,0.6)] outline-none transition focus:border-accent focus:bg-white focus:shadow-[0_0_0_3px_rgba(69,167,164,0.12)]"
      {...props}
    />
  );
}

type SelectProps = SelectHTMLAttributes<HTMLSelectElement>;

export function SelectInput(props: SelectProps) {
  return (
    <select
      className="h-10 w-full rounded-[12px] border border-line bg-white/92 px-3 text-sm leading-5 text-ink shadow-[inset_0_1px_0_rgba(255,255,255,0.6)] outline-none transition focus:border-accent focus:bg-white focus:shadow-[0_0_0_3px_rgba(69,167,164,0.12)]"
      {...props}
    />
  );
}

type TextareaProps = TextareaHTMLAttributes<HTMLTextAreaElement>;

export function Textarea(props: TextareaProps) {
  return (
    <textarea
      className="min-h-24 w-full rounded-[14px] border border-line bg-white/92 px-3 py-2 text-sm leading-6 text-ink shadow-[inset_0_1px_0_rgba(255,255,255,0.6)] outline-none transition focus:border-accent focus:bg-white focus:shadow-[0_0_0_3px_rgba(69,167,164,0.12)]"
      {...props}
    />
  );
}
