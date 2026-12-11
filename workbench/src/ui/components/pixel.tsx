// ABOUTME: Minecraft 像素风共享组件：按钮、面板、开关、头像、标签、错误条与分段控件。

import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { CircleAlert, RotateCcw } from 'lucide-react';

type ButtonVariant = 'primary' | 'stone' | 'gold' | 'danger';

interface PixelButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  compact?: boolean;
}

export function PixelButton({ variant = 'stone', compact = false, className = '', ...props }: PixelButtonProps) {
  return (
    <button
      type="button"
      className={`pixel-btn pixel-btn-${variant} ${compact ? 'pixel-btn-compact' : ''} ${className}`}
      {...props}
    />
  );
}

export function PixelPanel({ title, icon, children, className = '', testId }: {
  title?: string;
  icon?: ReactNode;
  children: ReactNode;
  className?: string;
  testId?: string;
}) {
  return (
    <section className={`pixel-panel ${className}`} data-test-id={testId}>
      {title && (
        <header className="pixel-panel-title">
          {icon}
          <h2>{title}</h2>
        </header>
      )}
      <div className="pixel-panel-body">{children}</div>
    </section>
  );
}

export function PixelSwitch({ checked, onChange, label, disabled = false }: {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label: string;
  disabled?: boolean;
}) {
  return (
    <label className={`pixel-switch ${disabled ? 'pixel-switch-disabled' : ''}`}>
      <input
        type="checkbox"
        checked={checked}
        disabled={disabled}
        onChange={(event) => onChange(event.target.checked)}
      />
      <span className={`pixel-switch-track ${checked ? 'is-on' : ''}`} aria-hidden="true">
        <span className="pixel-switch-thumb" />
      </span>
      <span className="pixel-switch-label">{label}</span>
    </label>
  );
}

export function PixelAvatar({ name, color, size = 40 }: { name: string; color: string; size?: number }) {
  const initial = (name || '?').trim().charAt(0) || '?';
  return (
    <span className="pixel-avatar" style={{ width: size, height: size, background: color }} aria-hidden="true">
      {initial}
    </span>
  );
}

export function TagChip({ name, badge, tone = 'grass' }: { name: string; badge?: string; tone?: 'grass' | 'gold' | 'stone' }) {
  return (
    <span className={`tag-chip tag-chip-${tone}`}>
      {name}
      {badge && <em className="tag-chip-badge">{badge}</em>}
    </span>
  );
}

export function ErrorBanner({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div className="error-banner" role="alert">
      <CircleAlert size={18} aria-hidden="true" />
      <span>{message}</span>
      {onRetry && (
        <PixelButton compact variant="danger" onClick={onRetry}>
          <RotateCcw size={14} aria-hidden="true" /> 重试
        </PixelButton>
      )}
    </div>
  );
}

export function EmptyHint({ children }: { children: ReactNode }) {
  return <div className="empty-hint">{children}</div>;
}

export function Segmented<T extends string>({ value, options, onChange, disabled = false }: {
  value: T;
  options: Array<{ value: T; label: string }>;
  onChange: (value: T) => void;
  disabled?: boolean;
}) {
  return (
    <div className={`pixel-segmented ${disabled ? 'pixel-segmented-disabled' : ''}`} role="group">
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          className={value === option.value ? 'is-active' : ''}
          disabled={disabled}
          aria-pressed={value === option.value}
          onClick={() => onChange(option.value)}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

export function ProgressBar({ value, tone = 'grass' }: { value: number; tone?: 'grass' | 'gold' | 'diamond' | 'redstone' }) {
  const clamped = Math.max(0, Math.min(100, Math.round(value)));
  return (
    <div className="pixel-progress" aria-label={`${clamped} 分`}>
      <div className={`pixel-progress-fill pixel-progress-${tone}`} style={{ width: `${clamped}%` }} />
    </div>
  );
}
