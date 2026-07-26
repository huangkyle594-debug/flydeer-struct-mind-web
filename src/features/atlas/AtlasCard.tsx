import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import type { Atlas } from '../../types';
import { formatTime } from '../../utils/time';

interface AtlasCardProps {
  atlas: Atlas;
  graphCount: number;
  onRename: () => void;
  onExport: () => void;
  onDelete: () => void;
}

export default function AtlasCard({ atlas, graphCount, onRename, onExport, onDelete }: AtlasCardProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const onClick = (e: MouseEvent) => {
      if (!menuRef.current?.contains(e.target as Node)) setMenuOpen(false);
    };
    window.addEventListener('mousedown', onClick);
    return () => window.removeEventListener('mousedown', onClick);
  }, [menuOpen]);

  const menuItem =
    'block w-full px-3 py-1.5 text-left text-sm text-fg hover:bg-white/5';

  return (
    <div className="group relative rounded-xl border border-line bg-surface-2 p-4 transition-colors hover:border-accent/40">
      <Link to={`/atlas/${atlas.id}`} className="block">
        <h3 className="font-display truncate pr-8 text-base font-semibold text-fg">
          {atlas.name}
        </h3>
        <p className="mt-1 line-clamp-2 min-h-10 text-sm leading-relaxed text-fg-mute">
          {atlas.description || '暂无描述'}
        </p>
        <div className="mt-3 flex items-center gap-3 font-mono text-xs text-fg-faint">
          <span>{graphCount} 张图</span>
          <span>·</span>
          <span>更新于 {formatTime(atlas.updatedAt)}</span>
        </div>
      </Link>

      <div ref={menuRef} className="absolute right-3 top-3">
        <button
          aria-label="图集操作"
          onClick={() => setMenuOpen((v) => !v)}
          className="rounded-md p-1.5 text-fg-faint opacity-0 transition-opacity hover:bg-surface-3 hover:text-fg focus:opacity-100 group-hover:opacity-100"
        >
          <svg viewBox="0 0 16 16" className="size-4" fill="currentColor">
            <circle cx="3" cy="8" r="1.4" />
            <circle cx="8" cy="8" r="1.4" />
            <circle cx="13" cy="8" r="1.4" />
          </svg>
        </button>
        {menuOpen && (
          <div className="absolute right-0 z-10 mt-1 w-32 overflow-hidden rounded-lg border border-line-strong bg-surface-3 py-1 shadow-lg shadow-black/40">
            <button className={menuItem} onClick={() => { setMenuOpen(false); onRename(); }}>
              重命名
            </button>
            <button className={menuItem} onClick={() => { setMenuOpen(false); onExport(); }}>
              导出 JSON
            </button>
            <button
              className="block w-full px-3 py-1.5 text-left text-sm text-danger hover:bg-danger/10"
              onClick={() => { setMenuOpen(false); onDelete(); }}
            >
              删除
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
