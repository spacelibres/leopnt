'use client';

import {useEffect, useId, useRef, useState, type ReactNode} from 'react';

type Props = {
  label: string;
  trigger: ReactNode;
  children: ReactNode;
  className?: string;
  closeOnMouseLeave?: boolean;
};

export function ToolbarMenu({label, trigger, children, className = '', closeOnMouseLeave}: Props) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const id = useId();

  useEffect(() => {
    if (!open) return;
    function closeOutside(event: Event) {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    }
    function escape(event: KeyboardEvent) {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      event.stopPropagation();
      setOpen(false);
      button.current?.focus();
    }
    document.addEventListener('pointerdown', closeOutside);
    document.addEventListener('focusin', closeOutside);
    document.addEventListener('keydown', escape);
    return () => {
      document.removeEventListener('pointerdown', closeOutside);
      document.removeEventListener('focusin', closeOutside);
      document.removeEventListener('keydown', escape);
    };
  }, [open]);

  return <div className={'toolbar-menu ' + className} ref={root} onPointerLeave={event => {
    if (closeOnMouseLeave && event.pointerType === 'mouse') setOpen(false);
  }}>
    <button type="button" className="orbit-nav-button toolbar-trigger" aria-label={label}
      aria-expanded={open} aria-controls={id} ref={button} onClick={() => setOpen(value => !value)}>
      {trigger}
    </button>
    <div className="toolbar-popup" id={id} hidden={!open} onClick={event => {
      if ((event.target as Element).closest('a[href]')) setOpen(false);
    }}>
      {children}
    </div>
  </div>;
}
