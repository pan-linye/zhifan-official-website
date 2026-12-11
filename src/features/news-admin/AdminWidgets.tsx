import { useEffect, useLayoutEffect, useRef, useState, type DragEvent, type ReactNode, type RefObject } from 'react';
import { validateAndUploadImage, validateAndUploadVideo, type AdminApi } from './admin-utils';

const SLIDER_EASE = 'cubic-bezier(0.2, 0.82, 0.24, 1)';
const SLIDER_DURATION = 360;

export function useSaveShortcut(active: boolean, canSave: boolean, onSave: () => void) {
  const callbackRef = useRef(onSave);
  callbackRef.current = onSave;
  useEffect(() => {
    if (!active) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') {
        event.preventDefault();
        if (canSave) callbackRef.current();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [active, canSave]);
}

export function AdminToast({
  message,
  error = false,
  action,
  onDismiss,
}: {
  message: string;
  error?: boolean;
  action?: ReactNode;
  onDismiss: () => void;
}) {
  useEffect(() => {
    if (!message || error || action) return;
    const timer = window.setTimeout(onDismiss, 3200);
    return () => window.clearTimeout(timer);
  }, [message, error, action, onDismiss]);

  if (!message) return null;
  return (
    <div className={`company-admin-toast${error ? ' is-error' : ''}`} role={error ? 'alert' : 'status'}>
      <span className="company-admin-toast-dot" aria-hidden="true" />
      <span className="company-admin-toast-text">{message}</span>
      {action}
      <button type="button" className="company-admin-toast-close" aria-label="关闭提示" onClick={onDismiss}>×</button>
    </div>
  );
}

export type SlidingTabOption<T extends string> = {
  id: T;
  label: string;
  badge?: number;
  dirty?: boolean;
};

export function SlidingTabs<T extends string>({
  items,
  activeId,
  ariaLabel,
  variant = 'primary',
  disabled = false,
  onSelect,
}: {
  items: readonly SlidingTabOption<T>[];
  activeId: T;
  ariaLabel: string;
  variant?: 'primary' | 'sub' | 'filter';
  disabled?: boolean;
  onSelect: (id: T) => void;
}) {
  const navRef = useRef<HTMLDivElement>(null);
  const gliderRef = useRef<HTMLSpanElement>(null);
  const prevState = useRef<{ x: number; w: number; id: string; ready: boolean }>({ x: 0, w: 0, id: '', ready: false });
  const animRef = useRef<Animation | null>(null);
  const [glider, setGlider] = useState<{ x: number; w: number; ready: boolean }>({ x: 0, w: 0, ready: false });

  useLayoutEffect(() => {
    const container = navRef.current;
    const gliderEl = gliderRef.current;
    if (!container || !gliderEl) return;

    const sync = (animateChange: boolean) => {
      const btn = container.querySelector<HTMLButtonElement>(`[data-tab-id="${activeId}"]`);
      if (!btn || btn.offsetWidth === 0) return;
      const nextX = btn.offsetLeft;
      const nextW = btn.offsetWidth;
      const prev = prevState.current;

      if (animateChange && prev.ready && (prev.x !== nextX || prev.w !== nextW)) {
        let fromX = prev.x;
        let fromW = prev.w;
        if (animRef.current?.playState === 'running') {
          const computed = getComputedStyle(gliderEl);
          const matrix = new DOMMatrixReadOnly(computed.transform);
          fromX = matrix.m41;
          fromW = Number.parseFloat(computed.width) || prev.w;
          animRef.current.cancel();
        }
        if (typeof gliderEl.animate === 'function') {
          animRef.current = gliderEl.animate(
            [
              { transform: `translate3d(${fromX}px, 0, 0)`, width: `${fromW}px` },
              { transform: `translate3d(${nextX}px, 0, 0)`, width: `${nextW}px` },
            ],
            { duration: SLIDER_DURATION, easing: SLIDER_EASE },
          );
        }
      }

      prevState.current = { x: nextX, w: nextW, id: activeId, ready: true };
      setGlider({ x: nextX, w: nextW, ready: true });

      if (container.scrollWidth > container.clientWidth) {
        const left = container.scrollLeft;
        const view = container.clientWidth;
        let target = left;
        if (nextX < left + 12) target = nextX - 12;
        else if (nextX + nextW > left + view - 12) target = nextX + nextW - view + 12;
        target = Math.max(0, Math.min(target, container.scrollWidth - view));
        if (target !== left) container.scrollTo({ left: target, behavior: animateChange ? 'smooth' : 'instant' });
      }
    };

    sync(prevState.current.id !== activeId);

    const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(() => sync(false)) : undefined;
    ro?.observe(container);
    const io = typeof IntersectionObserver === 'function'
      ? new IntersectionObserver((entries) => {
          if (entries[0]?.isIntersecting) sync(false);
        })
      : undefined;
    io?.observe(container);

    return () => {
      ro?.disconnect();
      io?.disconnect();
    };
  }, [activeId, items]);

  const className = variant === 'primary'
    ? 'company-admin-sections'
    : variant === 'sub'
      ? 'company-admin-subtabs'
      : 'company-admin-filters';

  return (
    <div ref={navRef} role="tablist" aria-label={ariaLabel} className={className}>
      <span
        ref={gliderRef}
        aria-hidden="true"
        className="company-admin-tab-glider"
        style={{
          opacity: glider.ready ? 1 : 0,
          width: `${glider.w}px`,
          transform: `translate3d(${glider.x}px, 0, 0)`,
        }}
      />
      {items.map((item) => {
        const active = item.id === activeId;
        return (
          <button
            key={item.id}
            type="button"
            role="tab"
            data-tab-id={item.id}
            aria-selected={active}
            className={active ? 'is-active' : undefined}
            disabled={disabled}
            onClick={() => onSelect(item.id)}
          >
            <span>{item.label}</span>
            {typeof item.badge === 'number' && item.badge > 0 && (
              <em className="company-admin-tab-badge">{item.badge > 99 ? '99+' : item.badge}</em>
            )}
            {item.dirty && <i className="company-admin-section-dot" aria-label="未保存" />}
          </button>
        );
      })}
    </div>
  );
}

export function SlidingSidebarNav<T extends string>({
  items,
  activeId,
  ariaLabel,
  disabled = false,
  onSelect,
}: {
  items: readonly SlidingTabOption<T>[];
  activeId: T;
  ariaLabel: string;
  disabled?: boolean;
  onSelect: (id: T) => void;
}) {
  const navRef = useRef<HTMLElement>(null);
  const gliderRef = useRef<HTMLSpanElement>(null);
  const prevState = useRef<{ pos: number; size: number; mode: 'v' | 'h'; id: string; ready: boolean }>({ pos: 0, size: 0, mode: 'v', id: '', ready: false });
  const animRef = useRef<Animation | null>(null);
  const [glider, setGlider] = useState<{ pos: number; size: number; mode: 'v' | 'h'; ready: boolean }>({ pos: 0, size: 0, mode: 'v', ready: false });

  useLayoutEffect(() => {
    const container = navRef.current;
    const gliderEl = gliderRef.current;
    if (!container || !gliderEl) return;

    const sync = (animateChange: boolean) => {
      const btn = container.querySelector<HTMLButtonElement>(`[data-side-id="${activeId}"]`);
      if (!btn || btn.offsetHeight === 0 || btn.offsetWidth === 0) return;
      const mode: 'v' | 'h' = getComputedStyle(container).flexDirection === 'row' ? 'h' : 'v';
      const nextPos = mode === 'h' ? btn.offsetLeft : btn.offsetTop + 8;
      const nextSize = mode === 'h' ? btn.offsetWidth : Math.max(16, btn.offsetHeight - 16);
      const prev = prevState.current;
      const axisChanged = prev.ready && prev.mode !== mode;

      if (axisChanged) {
        if (animRef.current) {
          animRef.current.cancel();
          animRef.current = null;
        }
        gliderEl.dataset.switchingAxis = 'true';
        gliderEl.style.width = mode === 'h' ? `${nextSize}px` : '2.5px';
        gliderEl.style.height = mode === 'h' ? '2px' : `${nextSize}px`;
        gliderEl.style.transform = mode === 'h' ? `translate3d(${nextPos}px, 0, 0)` : `translate3d(0, ${nextPos}px, 0)`;
        gliderEl.getBoundingClientRect();
        delete gliderEl.dataset.switchingAxis;
      }

      if (animateChange && prev.ready && !axisChanged && (prev.pos !== nextPos || prev.size !== nextSize)) {
        let fromPos = prev.pos;
        let fromSize = prev.size;
        if (animRef.current?.playState === 'running') {
          const computed = getComputedStyle(gliderEl);
          const matrix = new DOMMatrixReadOnly(computed.transform);
          fromPos = mode === 'h' ? matrix.m41 : matrix.m42;
          fromSize = Number.parseFloat(mode === 'h' ? computed.width : computed.height) || prev.size;
          animRef.current.cancel();
        }
        if (typeof gliderEl.animate === 'function') {
          animRef.current = gliderEl.animate(
            mode === 'h'
              ? [
                  { transform: `translate3d(${fromPos}px, 0, 0)`, width: `${fromSize}px` },
                  { transform: `translate3d(${nextPos}px, 0, 0)`, width: `${nextSize}px` },
                ]
              : [
                  { transform: `translate3d(0, ${fromPos}px, 0)`, height: `${fromSize}px` },
                  { transform: `translate3d(0, ${nextPos}px, 0)`, height: `${nextSize}px` },
                ],
            { duration: SLIDER_DURATION, easing: SLIDER_EASE },
          );
        }
      }

      prevState.current = { pos: nextPos, size: nextSize, mode, id: activeId, ready: true };
      setGlider({ pos: nextPos, size: nextSize, mode, ready: true });

      if (mode === 'h' && container.scrollWidth > container.clientWidth) {
        const left = container.scrollLeft;
        const view = container.clientWidth;
        let target = left;
        if (nextPos < left + 12) target = nextPos - 12;
        else if (nextPos + nextSize > left + view - 12) target = nextPos + nextSize - view + 12;
        target = Math.max(0, Math.min(target, container.scrollWidth - view));
        if (target !== left) container.scrollTo({ left: target, behavior: animateChange ? 'smooth' : 'instant' });
      }
    };

    sync(prevState.current.id !== activeId);
    const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(() => sync(false)) : undefined;
    ro?.observe(container);
    return () => ro?.disconnect();
  }, [activeId, items]);

  return (
    <nav ref={navRef} aria-label={ariaLabel} className="company-admin-sidenav">
      <span
        ref={gliderRef}
        aria-hidden="true"
        data-mode={glider.mode}
        className="company-admin-sidenav-glider"
        style={
          glider.mode === 'h'
            ? {
                opacity: glider.ready ? 1 : 0,
                width: `${glider.size}px`,
                height: '2px',
                transform: `translate3d(${glider.pos}px, 0, 0)`,
              }
            : {
                opacity: glider.ready ? 1 : 0,
                width: '2.5px',
                height: `${glider.size}px`,
                transform: `translate3d(0, ${glider.pos}px, 0)`,
              }
        }
      />
      {items.map((item) => {
        const active = item.id === activeId;
        return (
          <button
            key={item.id}
            type="button"
            data-side-id={item.id}
            aria-current={active ? 'page' : undefined}
            className={active ? 'is-active' : undefined}
            disabled={disabled}
            onClick={() => onSelect(item.id)}
          >
            <span>{item.label}</span>
            {typeof item.badge === 'number' && item.badge > 0 && (
              <em className="company-admin-tab-badge">{item.badge > 99 ? '99+' : item.badge}</em>
            )}
            {item.dirty && <i className="company-admin-section-dot" aria-label="未保存" />}
          </button>
        );
      })}
    </nav>
  );
}

export function SlidingListRail({
  listRef,
  activeKey,
  dep,
}: {
  listRef: RefObject<HTMLUListElement | null>;
  activeKey: string;
  dep?: unknown;
}) {
  const railRef = useRef<HTMLSpanElement>(null);
  const prevState = useRef<{ y: number; h: number; key: string; ready: boolean }>({ y: 0, h: 0, key: '', ready: false });
  const animRef = useRef<Animation | null>(null);
  const [rail, setRail] = useState<{ y: number; h: number; ready: boolean }>({ y: 0, h: 0, ready: false });

  useLayoutEffect(() => {
    const list = listRef.current;
    const railEl = railRef.current;
    if (!list || !railEl) return;

    const sync = (animateChange: boolean) => {
      const currentBtn = list.querySelector<HTMLElement>('[aria-current="true"]');
      if (!currentBtn || currentBtn.offsetHeight === 0) {
        setRail((curr) => ({ ...curr, ready: false }));
        prevState.current.ready = false;
        return;
      }
      const row = currentBtn.closest('li') || currentBtn;
      const nextY = row.offsetTop + 6;
      const nextH = Math.max(16, row.offsetHeight - 12);
      const prev = prevState.current;

      if (animateChange && prev.ready && (prev.y !== nextY || prev.h !== nextH)) {
        let fromY = prev.y;
        let fromH = prev.h;
        if (animRef.current?.playState === 'running') {
          const computed = getComputedStyle(railEl);
          const matrix = new DOMMatrixReadOnly(computed.transform);
          fromY = matrix.m42;
          fromH = Number.parseFloat(computed.height) || prev.h;
          animRef.current.cancel();
        }
        if (typeof railEl.animate === 'function') {
          animRef.current = railEl.animate(
            [
              { transform: `translate3d(0, ${fromY}px, 0)`, height: `${fromH}px` },
              { transform: `translate3d(0, ${nextY}px, 0)`, height: `${nextH}px` },
            ],
            { duration: SLIDER_DURATION, easing: SLIDER_EASE },
          );
        }
      }

      prevState.current = { y: nextY, h: nextH, key: activeKey, ready: true };
      setRail({ y: nextY, h: nextH, ready: true });
    };

    sync(prevState.current.key !== activeKey && Boolean(activeKey));
    const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(() => sync(false)) : undefined;
    ro?.observe(list);
    return () => ro?.disconnect();
  }, [listRef, activeKey, dep]);

  return (
    <span
      ref={railRef}
      aria-hidden="true"
      className="company-admin-list-glider"
      style={{
        opacity: rail.ready ? 1 : 0,
        height: `${rail.h}px`,
        transform: `translate3d(0, ${rail.y}px, 0)`,
      }}
    />
  );
}

type MediaItem = { name: string; url: string; kind?: 'image' | 'video'; size: number; referenced: boolean };

export function ImageUploadField({
  label,
  value,
  api,
  disabled = false,
  aspect = 'landscape',
  placeholder = '/company/... 或 https://...',
  resetLabel = '移除',
  resetValue = '',
  onChange,
  onUploaded,
  onError,
}: {
  label: string;
  value: string;
  api: AdminApi;
  disabled?: boolean;
  aspect?: 'landscape' | 'poster' | 'square' | 'logo';
  placeholder?: string;
  resetLabel?: string;
  resetValue?: string;
  onChange: (next: string) => void;
  onUploaded?: (url: string) => void;
  onError?: (msg: string) => void;
}) {
  const [uploading, setUploading] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [showUrlInput, setShowUrlInput] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [library, setLibrary] = useState<MediaItem[]>([]);
  const [loadingLib, setLoadingLib] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  async function handleFile(file: File | undefined) {
    if (!file || disabled || uploading) return;
    setUploading(true);
    try {
      const url = await validateAndUploadImage(api, file);
      onChange(url);
      onUploaded?.(url);
    } catch (err) {
      onError?.(err instanceof Error ? err.message : '图片上传失败。');
    } finally {
      setUploading(false);
    }
  }

  function onDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setDragging(false);
    const file = event.dataTransfer.files?.[0];
    if (file) void handleFile(file);
  }

  async function togglePicker() {
    if (pickerOpen) {
      setPickerOpen(false);
      return;
    }
    setPickerOpen(true);
    setLoadingLib(true);
    try {
      const res = await api('media');
      const items = Array.isArray(res.files) ? (res.files as MediaItem[]) : [];
      setLibrary(items.filter((item) => item.kind !== 'video'));
    } catch {
      setLibrary([]);
    } finally {
      setLoadingLib(false);
    }
  }

  return (
    <div className="company-admin-media-field">
      <div className="company-admin-media-field__head">
        <span className="company-admin-media-field__label">{label}</span>
        <div className="company-admin-media-field__tools">
          <button type="button" className="company-admin-quiet-btn" disabled={disabled} onClick={() => { void togglePicker(); }}>
            {pickerOpen ? '收起' : '图库'}
          </button>
          <button type="button" className="company-admin-quiet-btn" disabled={disabled} onClick={() => setShowUrlInput((curr) => !curr)}>
            URL
          </button>
          {value && value !== resetValue && (
            <button type="button" className="company-admin-danger" disabled={disabled || uploading} onClick={() => onChange(resetValue)}>
              {resetLabel}
            </button>
          )}
        </div>
      </div>

      <input
        ref={fileInputRef}
        type="file"
        hidden
        accept="image/jpeg,image/png,image/webp,image/svg+xml,.svg"
        disabled={disabled || uploading}
        onChange={(event) => {
          void handleFile(event.target.files?.[0]);
          event.target.value = '';
        }}
      />

      {value ? (
        <div
          className={`company-admin-media-box company-admin-media-box--${aspect}${dragging ? ' is-dragging' : ''}`}
          title="点击更换图片"
          onClick={() => { if (!disabled && !uploading) fileInputRef.current?.click(); }}
          onDragOver={(e) => { e.preventDefault(); if (!disabled) setDragging(true); }}
          onDragLeave={() => setDragging(false)}
          onDrop={onDrop}
        >
          <img src={value} alt={label} />
        </div>
      ) : (
        <div
          role="button"
          tabIndex={disabled ? -1 : 0}
          className={`company-admin-dropzone${dragging ? ' is-dragging' : ''}`}
          onClick={() => { if (!disabled && !uploading) fileInputRef.current?.click(); }}
          onKeyDown={(e) => { if ((e.key === 'Enter' || e.key === ' ') && !disabled && !uploading) { e.preventDefault(); fileInputRef.current?.click(); } }}
          onDragOver={(e) => { e.preventDefault(); if (!disabled) setDragging(true); }}
          onDragLeave={() => setDragging(false)}
          onDrop={onDrop}
        >
          <span>{uploading ? '上传中…' : '＋ 上传图片'}</span>
        </div>
      )}

      {showUrlInput && (
        <input
          type="text"
          maxLength={2000}
          disabled={disabled}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          placeholder={placeholder}
        />
      )}

      {pickerOpen && (
        <div className="company-admin-inline-picker">
          {loadingLib ? (
            <p className="company-admin-empty">正在读取素材库…</p>
          ) : library.length === 0 ? (
            <p className="company-admin-empty">素材库暂无上传图片。</p>
          ) : (
            <ul className="company-admin-picker-grid">
              {library.map((item) => (
                <li key={item.name}>
                  <button
                    type="button"
                    className={value === item.url ? 'is-selected' : undefined}
                    onClick={() => {
                      onChange(item.url);
                      setPickerOpen(false);
                    }}
                  >
                    <img src={item.url} alt="" loading="lazy" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}

export function VideoUploadField({
  label,
  value,
  poster,
  api,
  disabled = false,
  placeholder = '/company/...mp4 或 https://...mp4',
  resetLabel = '移除视频',
  resetValue = '',
  onChange,
  onUploaded,
  onError,
}: {
  label: string;
  value: string;
  poster?: string;
  api: AdminApi;
  disabled?: boolean;
  placeholder?: string;
  resetLabel?: string;
  resetValue?: string;
  onChange: (next: string) => void;
  onUploaded?: (url: string) => void;
  onError?: (msg: string) => void;
}) {
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [showUrlInput, setShowUrlInput] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [library, setLibrary] = useState<MediaItem[]>([]);
  const [loadingLib, setLoadingLib] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  async function handleFile(file: File | undefined) {
    if (!file || disabled || uploading) return;
    setUploading(true);
    setProgress(0);
    try {
      const url = await validateAndUploadVideo(file, setProgress);
      onChange(url);
      onUploaded?.(url);
    } catch (err) {
      onError?.(err instanceof Error ? err.message : '视频上传失败。');
    } finally {
      setUploading(false);
      setProgress(0);
    }
  }

  function onDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setDragging(false);
    const file = event.dataTransfer.files?.[0];
    if (file) void handleFile(file);
  }

  async function togglePicker() {
    if (pickerOpen) {
      setPickerOpen(false);
      return;
    }
    setPickerOpen(true);
    setLoadingLib(true);
    try {
      const res = await api('media');
      const items = Array.isArray(res.files) ? (res.files as MediaItem[]) : [];
      setLibrary(items.filter((item) => item.kind === 'video'));
    } catch {
      setLibrary([]);
    } finally {
      setLoadingLib(false);
    }
  }

  return (
    <div className="company-admin-media-field">
      <div className="company-admin-media-field__head">
        <span className="company-admin-media-field__label">{label}</span>
        <div className="company-admin-media-field__tools">
          {value && (
            <button type="button" className="company-admin-quiet-btn" disabled={disabled || uploading} onClick={() => fileInputRef.current?.click()}>
              {uploading ? `${progress}%` : '更换'}
            </button>
          )}
          <button type="button" className="company-admin-quiet-btn" disabled={disabled} onClick={() => { void togglePicker(); }}>
            {pickerOpen ? '收起' : '视频库'}
          </button>
          <button type="button" className="company-admin-quiet-btn" disabled={disabled} onClick={() => setShowUrlInput((curr) => !curr)}>
            URL
          </button>
          {value && value !== resetValue && (
            <button type="button" className="company-admin-danger" disabled={disabled || uploading} onClick={() => onChange(resetValue)}>
              {resetLabel}
            </button>
          )}
        </div>
      </div>

      <input
        ref={fileInputRef}
        type="file"
        hidden
        accept="video/mp4,video/webm,video/quicktime,.mp4,.webm,.mov"
        disabled={disabled || uploading}
        onChange={(event) => {
          void handleFile(event.target.files?.[0]);
          event.target.value = '';
        }}
      />

      {value ? (
        <div
          className={`company-admin-media-box company-admin-media-box--video${dragging ? ' is-dragging' : ''}`}
          onDragOver={(e) => { e.preventDefault(); if (!disabled) setDragging(true); }}
          onDragLeave={() => setDragging(false)}
          onDrop={onDrop}
        >
          <video key={value} src={value} poster={poster || undefined} controls playsInline preload="metadata" />
          {uploading && (
            <div className="company-admin-upload-progress" aria-hidden="true">
              <span style={{ width: `${progress}%` }} />
            </div>
          )}
        </div>
      ) : (
        <div
          role="button"
          tabIndex={disabled ? -1 : 0}
          className={`company-admin-dropzone company-admin-dropzone--video${dragging ? ' is-dragging' : ''}`}
          onClick={() => { if (!disabled && !uploading) fileInputRef.current?.click(); }}
          onKeyDown={(e) => { if ((e.key === 'Enter' || e.key === ' ') && !disabled && !uploading) { e.preventDefault(); fileInputRef.current?.click(); } }}
          onDragOver={(e) => { e.preventDefault(); if (!disabled) setDragging(true); }}
          onDragLeave={() => setDragging(false)}
          onDrop={onDrop}
        >
          <span>{uploading ? `上传中 ${progress}%` : '＋ 上传视频'}</span>
          {uploading && (
            <div className="company-admin-upload-progress" aria-hidden="true">
              <span style={{ width: `${progress}%` }} />
            </div>
          )}
        </div>
      )}

      {showUrlInput && (
        <input
          type="text"
          maxLength={2000}
          disabled={disabled}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          placeholder={placeholder}
        />
      )}

      {pickerOpen && (
        <div className="company-admin-inline-picker">
          {loadingLib ? (
            <p className="company-admin-empty">正在读取视频库…</p>
          ) : library.length === 0 ? (
            <p className="company-admin-empty">暂无已上传视频。</p>
          ) : (
            <ul className="company-admin-picker-grid company-admin-picker-grid--video">
              {library.map((item) => (
                <li key={item.name}>
                  <button
                    type="button"
                    className={value === item.url ? 'is-selected' : undefined}
                    onClick={() => {
                      onChange(item.url);
                      setPickerOpen(false);
                    }}
                  >
                    <video src={item.url} muted preload="metadata" />
                    <span>▷ 选择</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}

export function reorderArray<T extends { id: string }>(items: T[], fromId: string, toId: string): T[] | null {
  if (!fromId || !toId || fromId === toId) return null;
  const fromIndex = items.findIndex((item) => item.id === fromId);
  const toIndex = items.findIndex((item) => item.id === toId);
  if (fromIndex < 0 || toIndex < 0) return null;
  const next = [...items];
  const [moved] = next.splice(fromIndex, 1);
  next.splice(toIndex, 0, moved);
  return next;
}
