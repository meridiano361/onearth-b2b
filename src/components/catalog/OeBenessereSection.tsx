'use client';

import { useState, useRef, useMemo, Fragment } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  Camera, Pencil, Trash2, Plus, X, Check, ChevronDown,
  Package, BarChart2, LayoutGrid, List, Search, TrendingUp, ImageIcon, ZoomIn, Download, Copy,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { cn } from '@/lib/utils';
import { EMPORI } from '@/data/oeAlimentariStatico';

// ── Types ─────────────────────────────────────────────────────────────────────

type FabbisognoEmpori = { emporio: string; qta: number; giacenza: number; ordinato: number };

type Prodotto = {
  id: string; codice: string | null; barcode: string | null; fornitore: string | null;
  nome: string; formato: string | null; ivaPerc: number;
  costoIi: number; pvpIi: number; pvpConsigliato: number | null;
  fotoUrl: string | null; lotto: string | null; ingredienti: string | null; note: string | null; ordine: number;
  prezziConfermati: boolean;
  fabbisognoEmpori: FabbisognoEmpori[];
};

const NOMI_EMPORI: Record<string, string> = { MN: 'Mantova', RE: 'Reggio Emilia', CR: 'Cremona', CA: 'Cagliari', VI: 'Vicenza' };

// ── Tooltip inline ────────────────────────────────────────────────────────────

function Tip({ children, text }: { children?: React.ReactNode; text: string }) {
  return (
    <span className="relative group/tip cursor-help inline-block">
      {children ?? <span className="inline-block w-3 h-1" />}
      <span className="pointer-events-none absolute top-full left-1/2 -translate-x-1/2 mt-1.5 invisible group-hover/tip:visible z-[999] bg-gray-800 text-white text-[11px] leading-snug rounded px-2 py-1 whitespace-nowrap shadow-lg">
        {text}
      </span>
    </span>
  );
}

// ── ImageLightbox ─────────────────────────────────────────────────────────────

function ImageLightbox({ src, alt, onClose }: { src: string; alt: string; onClose: () => void }) {
  const proxyUrl = (filename: string) =>
    `/api/oe/alimentari/download-image?url=${encodeURIComponent(src)}&filename=${encodeURIComponent(filename)}`;

  const handleCopy = async (e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      const res = await fetch(proxyUrl(`${alt}.png`));
      if (!res.ok) throw new Error('fetch failed');
      const blob = await res.blob();
      const pngBlob: Blob = blob.type === 'image/png' ? blob : await new Promise<Blob>((resolve, reject) => {
        const img = new Image();
        const objUrl = URL.createObjectURL(blob);
        img.onload = () => {
          const c = document.createElement('canvas');
          c.width = img.naturalWidth; c.height = img.naturalHeight;
          c.getContext('2d')!.drawImage(img, 0, 0);
          c.toBlob(b => { URL.revokeObjectURL(objUrl); b ? resolve(b) : reject(); }, 'image/png');
        };
        img.onerror = () => { URL.revokeObjectURL(objUrl); reject(); };
        img.src = objUrl;
      });
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': pngBlob })]);
      toast.success('Immagine copiata');
    } catch { toast.error('Copia non riuscita'); }
  };
  return (
    <div
      className="fixed inset-0 z-[200] flex items-center justify-center bg-black/95"
      onClick={onClose}
    >
      <img
        src={src}
        alt={alt}
        className="max-w-full max-h-full object-contain select-none"
        style={{ touchAction: 'pinch-zoom' }}
        onClick={e => e.stopPropagation()}
      />
      <div className="absolute top-4 right-4 flex items-center gap-2">
        <a
          href={proxyUrl(`${alt}.jpg`)}
          download={`${alt}.jpg`}
          onClick={e => e.stopPropagation()}
          className="p-2 rounded-full bg-white/10 text-white hover:bg-white/20 transition-colors"
          title="Scarica immagine"
        >
          <Download size={18} />
        </a>
        <button onClick={handleCopy} className="p-2 rounded-full bg-white/10 text-white hover:bg-white/20 transition-colors" title="Copia immagine">
          <Copy size={18} />
        </button>
        <button className="p-2 rounded-full bg-white/10 text-white hover:bg-white/20 transition-colors" onClick={onClose}>
          <X size={20} />
        </button>
      </div>
    </div>
  );
}

// ── Helpers ───────────────────────────────────────────────────────────────────

const fmt = (n: number) => {
  const abs = Math.abs(n).toFixed(2);
  const [int, dec] = abs.split('.');
  const intFmt = int.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return (n < 0 ? '-' : '') + intFmt + ',' + dec + ' €';
};
const fmtN = (n: number) => Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');

const FORNITORE_COLORS: Record<string, string> = {
  'Pietra di scarto': 'bg-red-50 text-red-700',
  'Giuste terre': 'bg-green-50 text-green-700',
  'Luccini': 'bg-amber-50 text-amber-700',
  'Sapori di Libertà': 'bg-purple-50 text-purple-700',
  'Semi Liberi': 'bg-blue-50 text-blue-700',
};
const fornitoreBadge = (f: string | null) =>
  f ? (FORNITORE_COLORS[f] ?? 'bg-gray-100 text-gray-600') : 'bg-gray-100 text-gray-400';

function margine(p: Prodotto) {
  if (!p.pvpIi || !p.costoIi) return null;
  return Math.round(((p.pvpIi - p.costoIi) / p.pvpIi) * 100);
}


function ProdottoFoto({ p, uploadFoto, deleteFoto, fileRefs }: {
  p: Prodotto;
  uploadFoto: (id: string, file: File) => void;
  deleteFoto: (id: string) => void;
  fileRefs: React.MutableRefObject<Record<string, HTMLInputElement | null>>;
}) {
  const [lightbox, setLightbox] = useState(false);
  return (
    <>
      <div className="relative flex-shrink-0 rounded-lg bg-gray-50 border border-border overflow-hidden w-16 h-16 group">
        {p.fotoUrl ? (
          <>
            <img
              src={p.fotoUrl} alt={p.nome}
              className="w-full h-full object-cover cursor-zoom-in"
              onClick={() => setLightbox(true)}
            />
            <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-1">
              <button
                type="button"
                onClick={e => { e.stopPropagation(); fileRefs.current[p.id]?.click(); }}
                className="p-1 rounded-full bg-white/80 text-gray-700 hover:bg-white transition-colors"
                title="Sostituisci foto"
              >
                <Camera size={11} />
              </button>
              <a
                href={`/api/oe/alimentari/download-image?url=${encodeURIComponent(p.fotoUrl!)}&filename=${encodeURIComponent(p.nome + '.jpg')}`}
                download
                onClick={e => e.stopPropagation()}
                className="p-1 rounded-full bg-white/80 text-gray-700 hover:bg-white transition-colors"
                title="Scarica foto"
              >
                <Download size={11} />
              </a>
              <button
                type="button"
                onClick={e => { e.stopPropagation(); deleteFoto(p.id); }}
                className="p-1 rounded-full bg-white/80 text-red-500 hover:bg-white transition-colors"
                title="Elimina foto"
              >
                <Trash2 size={11} />
              </button>
            </div>
          </>
        ) : (
          <div
            className="w-full h-full flex items-center justify-center text-gray-300 cursor-pointer"
            onClick={() => fileRefs.current[p.id]?.click()}
            title="Carica foto"
          >
            <Package size={22} />
            <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center rounded-lg">
              <Camera size={16} className="text-white" />
            </div>
          </div>
        )}
        <input
          ref={el => { fileRefs.current[p.id] = el; }}
          type="file" accept="image/*" className="hidden"
          onChange={e => e.target.files?.[0] && uploadFoto(p.id, e.target.files[0])}
        />
      </div>
      {lightbox && p.fotoUrl && <ImageLightbox src={p.fotoUrl} alt={p.nome} onClose={() => setLightbox(false)} />}
    </>
  );
}

function EditForm({ editData, setEditData, onSave, onCancel, saving }: {
  editData: Partial<Prodotto>;
  setEditData: React.Dispatch<React.SetStateAction<Partial<Prodotto>>>;
  onSave: () => void; onCancel: () => void; saving: boolean;
}) {
  return (
    <div className="space-y-2 border-t border-border pt-2 pb-3 px-3">
      <div className="grid grid-cols-2 gap-1.5">
        <input className="input-oe col-span-2" placeholder="Nome" value={editData.nome ?? ''} onChange={e => setEditData(d => ({ ...d, nome: e.target.value }))} />
        <input className="input-oe" placeholder="Codice" value={editData.codice ?? ''} onChange={e => setEditData(d => ({ ...d, codice: e.target.value }))} />
        <input className="input-oe" placeholder="Barcode" value={editData.barcode ?? ''} onChange={e => setEditData(d => ({ ...d, barcode: e.target.value }))} />
        <input className="input-oe" placeholder="Fornitore" value={editData.fornitore ?? ''} onChange={e => setEditData(d => ({ ...d, fornitore: e.target.value }))} />
        <input className="input-oe" placeholder="Formato" value={editData.formato ?? ''} onChange={e => setEditData(d => ({ ...d, formato: e.target.value }))} />
        <select className="input-oe" value={editData.ivaPerc ?? 22} onChange={e => setEditData(d => ({ ...d, ivaPerc: parseFloat(e.target.value) }))}>
          <option value={4}>IVA 4%</option>
          <option value={10}>IVA 10%</option>
          <option value={22}>IVA 22%</option>
        </select>
        <div className="relative">
          <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-xs text-gray-400 pointer-events-none">€</span>
          <input className="input-oe pl-6" type="number" step="0.01" placeholder="Costo i.i." value={editData.costoIi ?? ''} onChange={e => setEditData(d => ({ ...d, costoIi: parseFloat(e.target.value) }))} />
        </div>
        <div className="relative">
          <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-xs text-gray-400 pointer-events-none">€</span>
          <input className="input-oe pl-6" type="number" step="0.01" placeholder="PVP i.i." value={editData.pvpIi ?? ''} onChange={e => setEditData(d => ({ ...d, pvpIi: parseFloat(e.target.value) }))} />
        </div>
        <div className="relative col-span-2">
          <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-xs text-gray-400 pointer-events-none">€</span>
          <input className="input-oe pl-6" type="number" step="0.01" placeholder="PVP consigliato" value={editData.pvpConsigliato ?? ''} onChange={e => setEditData(d => ({ ...d, pvpConsigliato: parseFloat(e.target.value) }))} />
        </div>
        <input className="input-oe col-span-2" placeholder="Lotto" value={editData.lotto ?? ''} onChange={e => setEditData(d => ({ ...d, lotto: e.target.value }))} />
        <textarea className="input-oe col-span-2 min-h-[64px] resize-y" placeholder="Ingredienti / INCI" value={editData.ingredienti ?? ''} onChange={e => setEditData(d => ({ ...d, ingredienti: e.target.value }))} />
        <input className="input-oe col-span-2" placeholder="Note" value={editData.note ?? ''} onChange={e => setEditData(d => ({ ...d, note: e.target.value }))} />
      </div>
      <div className="flex gap-2">
        <button onClick={onSave} disabled={saving} className="flex-1 flex items-center justify-center gap-1.5 py-1.5 bg-primary text-white text-xs rounded-lg disabled:opacity-50">
          <Check size={12} /> Salva
        </button>
        <button onClick={onCancel} className="px-3 py-1.5 border text-xs rounded-lg">Annulla</button>
      </div>
    </div>
  );
}

type SortBy = 'default' | 'nome_az' | 'nome_za' | 'fornitore' | 'pvp_asc' | 'pvp_desc' | 'margine_desc';

function TabProdotti({ prodotti, refetch }: { prodotti: Prodotto[]; refetch: () => void }) {
  const [anagratica, setAnagratica] = useState<AnagraticaState | null>(null);
  const [editId, setEditId] = useState<string | null>(null);
  const [editData, setEditData] = useState<Partial<Prodotto>>({});
  const [adding, setAdding] = useState(false);
  const [newData, setNewData] = useState<Partial<Prodotto>>({});
  const [saving, setSaving] = useState(false);
  const [view, setView] = useState<'grid' | 'list'>('grid');
  const [search, setSearch] = useState('');
  const [filtroFornitore, setFiltroFornitore] = useState<string | null>(null);
  const [sortBy, setSortBy] = useState<SortBy>('default');
  const [filtroStato, setFiltroStato] = useState<'tutti' | 'provvisori' | 'confermati'>('tutti');
  const fileRefs = useRef<Record<string, HTMLInputElement | null>>({});

  const fornitori = useMemo(() => {
    const set = new Set(prodotti.map(p => p.fornitore).filter(Boolean));
    return Array.from(set).sort((a, b) => (a ?? '').localeCompare(b ?? '', 'it')) as string[];
  }, [prodotti]);

  const startEdit = (p: Prodotto) => {
    setEditId(p.id);
    setEditData({ nome: p.nome, codice: p.codice ?? '', barcode: p.barcode ?? '', fornitore: p.fornitore ?? '', formato: p.formato ?? '', ivaPerc: p.ivaPerc, costoIi: p.costoIi, pvpIi: p.pvpIi, pvpConsigliato: p.pvpConsigliato ?? undefined, lotto: p.lotto ?? '', ingredienti: p.ingredienti ?? '', note: p.note ?? '' });
  };

  const saveEdit = async (id: string) => {
    setSaving(true);
    await fetch(`/api/oe/benessere/prodotti/${id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(editData) });
    setEditId(null);
    setSaving(false);
    refetch();
  };

  const toggleConferma = async (p: Prodotto) => {
    const res = await fetch(`/api/oe/benessere/prodotti/${p.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ prezziConfermati: !p.prezziConfermati }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      toast.error(err.error ?? `Errore ${res.status}`);
      return;
    }
    toast.success(p.prezziConfermati ? 'Tornato a provvisorio' : 'Prezzi confermati');
    refetch();
  };

  const deleteProdotto = async (id: string) => {
    if (!confirm('Eliminare questo prodotto?')) return;
    await fetch(`/api/oe/benessere/prodotti/${id}`, { method: 'DELETE' });
    refetch();
  };

  const addProdotto = async () => {
    if (!newData.nome?.trim()) return;
    setSaving(true);
    await fetch('/api/oe/benessere/prodotti', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(newData) });
    setAdding(false);
    setNewData({});
    setSaving(false);
    refetch();
  };

  const uploadFoto = async (id: string, file: File) => {
    const fd = new FormData();
    fd.append('file', file);
    const res = await fetch('/api/oe/alimentari/upload', { method: 'POST', body: fd });
    if (!res.ok) { alert('Errore upload'); return; }
    const { url } = await res.json();
    await fetch(`/api/oe/benessere/prodotti/${id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ fotoUrl: url }) });
    refetch();
  };

  const deleteFoto = async (id: string) => {
    if (!confirm('Eliminare la foto?')) return;
    await fetch(`/api/oe/benessere/prodotti/${id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ fotoUrl: null }) });
    refetch();
  };

  const exportCSV = () => {
    const esc = (v: string | number | null | undefined) => {
      const s = String(v ?? '');
      return s.includes(',') || s.includes('"') || s.includes('\n') ? `"${s.replace(/"/g, '""')}"` : s;
    };
    const fmt2 = (n: number) => n.toFixed(2).replace('.', ',');
    const header = ['Nome', 'Fornitore', 'Formato', 'Codice', 'Barcode', 'IVA%', 'Costo II (€)', 'PVP II (€)', 'PVP consigliato (€)', 'Margine%', 'Stato', 'Lotto', 'Ingredienti / INCI', 'Note'];
    const rows = filtered.map(p => [
      esc(p.nome),
      esc(p.fornitore),
      esc(p.formato),
      esc(p.codice),
      esc(p.barcode),
      esc(p.ivaPerc),
      esc(fmt2(p.costoIi)),
      esc(fmt2(p.pvpIi)),
      esc(p.pvpConsigliato ? fmt2(p.pvpConsigliato) : ''),
      esc(margine(p) ?? ''),
      p.prezziConfermati ? 'Confermato' : 'Provvisorio',
      esc(p.lotto),
      esc(p.ingredienti),
      esc(p.note),
    ].join(';'));
    const csv = [header.join(';'), ...rows].join('\n');
    const blob = new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = `benessere_${new Date().toISOString().slice(0, 10)}.csv`; a.click();
    URL.revokeObjectURL(url);
  };

  const filtered = useMemo(() => {
    const q = search.toLowerCase().trim();
    let list = prodotti.filter(p => {
      if (filtroFornitore && p.fornitore !== filtroFornitore) return false;
      if (filtroStato === 'provvisori' && p.prezziConfermati) return false;
      if (filtroStato === 'confermati' && !p.prezziConfermati) return false;
      if (!q) return true;
      return p.nome.toLowerCase().includes(q) ||
        (p.barcode ?? '').includes(q) ||
        (p.codice ?? '').toLowerCase().includes(q) ||
        (p.fornitore ?? '').toLowerCase().includes(q) ||
        (p.formato ?? '').toLowerCase().includes(q);
    });
    switch (sortBy) {
      case 'nome_az':      list = [...list].sort((a, b) => a.nome.localeCompare(b.nome, 'it')); break;
      case 'nome_za':      list = [...list].sort((a, b) => b.nome.localeCompare(a.nome, 'it')); break;
      case 'fornitore':    list = [...list].sort((a, b) => (a.fornitore ?? '').localeCompare(b.fornitore ?? '', 'it') || a.nome.localeCompare(b.nome, 'it')); break;
      case 'pvp_asc':     list = [...list].sort((a, b) => a.pvpIi - b.pvpIi); break;
      case 'pvp_desc':    list = [...list].sort((a, b) => b.pvpIi - a.pvpIi); break;
      case 'margine_desc': list = [...list].sort((a, b) => (margine(b) ?? 0) - (margine(a) ?? 0)); break;
    }
    return list;
  }, [prodotti, search, filtroFornitore, filtroStato, sortBy]);

  return (
    <div className="space-y-3">
      {/* Toolbar: search + sort + view toggle + add */}
      <div className="flex items-center gap-2 flex-wrap">
        <div className="relative flex-1 min-w-[160px]">
          <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-gray-400" />
          <input
            className="input-oe pl-7"
            placeholder="Cerca per nome, codice, barcode, fornitore…"
            value={search}
            onChange={e => setSearch(e.target.value)}
          />
          {search && (
            <button onClick={() => setSearch('')} className="absolute right-2 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600">
              <X size={12} />
            </button>
          )}
        </div>
        {/* Ordinamento */}
        <select
          value={sortBy}
          onChange={e => setSortBy(e.target.value as SortBy)}
          className="input-oe text-xs flex-shrink-0 pr-6 cursor-pointer"
        >
          <option value="default">Ordine default</option>
          <option value="nome_az">A → Z</option>
          <option value="nome_za">Z → A</option>
          <option value="fornitore">Per fornitore</option>
          <option value="pvp_asc">Prezzo ↑</option>
          <option value="pvp_desc">Prezzo ↓</option>
          <option value="margine_desc">Margine ↓</option>
        </select>
        {/* View toggle */}
        <div className="flex border border-border rounded-lg overflow-hidden flex-shrink-0">
          <button
            onClick={() => setView('grid')}
            className={cn('px-2.5 py-1.5 transition-colors', view === 'grid' ? 'bg-primary text-white' : 'text-gray-400 hover:text-gray-600')}
          >
            <LayoutGrid size={14} />
          </button>
          <button
            onClick={() => setView('list')}
            className={cn('px-2.5 py-1.5 transition-colors border-l border-border', view === 'list' ? 'bg-primary text-white' : 'text-gray-400 hover:text-gray-600')}
          >
            <List size={14} />
          </button>
        </div>
        <button onClick={exportCSV} className="flex items-center gap-1.5 px-3 py-1.5 border border-border text-gray-600 text-xs rounded-lg hover:bg-gray-50 transition-colors flex-shrink-0">
          <Download size={13} /> CSV
        </button>
        <button onClick={() => setAdding(true)} className="flex items-center gap-1.5 px-3 py-1.5 bg-primary text-white text-xs rounded-lg hover:opacity-80 transition-opacity flex-shrink-0">
          <Plus size={13} /> Aggiungi
        </button>
      </div>

      {/* Filtri stato prezzi */}
      <div className="flex gap-1.5 flex-wrap items-center">
        {(['tutti', 'provvisori', 'confermati'] as const).map(s => (
          <button
            key={s}
            onClick={() => setFiltroStato(s)}
            className={cn('px-2.5 py-1 text-[11px] font-medium rounded-full border transition-colors',
              filtroStato === s
                ? s === 'tutti' ? 'bg-primary text-white border-primary'
                  : s === 'provvisori' ? 'bg-amber-500 text-white border-amber-500'
                  : 'bg-green-600 text-white border-green-600'
                : 'border-border text-gray-500 hover:border-gray-400'
            )}
          >
            {s === 'tutti' ? 'Tutti' : s === 'provvisori' ? '~ Provvisori' : '✓ Confermati'}
          </button>
        ))}
        {prodotti.filter(p => !p.prezziConfermati).length > 0 && filtroStato !== 'confermati' && (
          <span className="text-[10px] text-amber-600 font-medium">
            {prodotti.filter(p => !p.prezziConfermati).length} con prezzi provvisori
          </span>
        )}
      </div>

      {/* Filtri fornitore */}
      {fornitori.length > 0 && (
        <div className="flex gap-1.5 flex-wrap">
          <button
            onClick={() => setFiltroFornitore(null)}
            className={cn('px-2.5 py-1 text-[11px] font-medium rounded-full border transition-colors', !filtroFornitore ? 'bg-primary text-white border-primary' : 'border-border text-gray-500 hover:border-gray-400')}
          >
            Tutti
          </button>
          {fornitori.map(f => (
            <button
              key={f}
              onClick={() => setFiltroFornitore(filtroFornitore === f ? null : f)}
              className={cn('px-2.5 py-1 text-[11px] font-medium rounded-full border transition-colors',
                filtroFornitore === f
                  ? cn(fornitoreBadge(f), 'border-transparent')
                  : 'border-border text-gray-500 hover:border-gray-400'
              )}
            >
              {f}
            </button>
          ))}
        </div>
      )}

      {/* Contatore risultati */}
      <p className="text-xs text-gray-400">
        {filtered.length === prodotti.length ? `${prodotti.length} prodotti` : `${filtered.length} di ${prodotti.length}`}
      </p>

      {/* Form aggiungi */}
      {adding && (
        <div className="border border-primary/20 rounded-xl p-4 bg-blue-50 space-y-3">
          <p className="text-xs font-semibold text-primary">Nuovo prodotto</p>
          <div className="grid grid-cols-2 gap-2">
            <input className="input-oe col-span-2" placeholder="Nome *" value={newData.nome ?? ''} onChange={e => setNewData(d => ({ ...d, nome: e.target.value }))} />
            <input className="input-oe" placeholder="Codice" value={newData.codice ?? ''} onChange={e => setNewData(d => ({ ...d, codice: e.target.value }))} />
            <input className="input-oe" placeholder="Barcode" value={newData.barcode ?? ''} onChange={e => setNewData(d => ({ ...d, barcode: e.target.value }))} />
            <input className="input-oe" placeholder="Fornitore" value={newData.fornitore ?? ''} onChange={e => setNewData(d => ({ ...d, fornitore: e.target.value }))} />
            <input className="input-oe" placeholder="Formato (es. 100 ml)" value={newData.formato ?? ''} onChange={e => setNewData(d => ({ ...d, formato: e.target.value }))} />
            <select className="input-oe" value={newData.ivaPerc ?? 22} onChange={e => setNewData(d => ({ ...d, ivaPerc: parseFloat(e.target.value) }))}>
              <option value={4}>IVA 4%</option>
              <option value={10}>IVA 10%</option>
              <option value={22}>IVA 22%</option>
            </select>
            <div className="relative">
              <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-xs text-gray-400 pointer-events-none">€</span>
              <input className="input-oe pl-6" placeholder="Costo i.i." type="number" step="0.01" value={newData.costoIi ?? ''} onChange={e => setNewData(d => ({ ...d, costoIi: parseFloat(e.target.value) }))} />
            </div>
            <div className="relative">
              <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-xs text-gray-400 pointer-events-none">€</span>
              <input className="input-oe pl-6" placeholder="PVP i.i." type="number" step="0.01" value={newData.pvpIi ?? ''} onChange={e => setNewData(d => ({ ...d, pvpIi: parseFloat(e.target.value) }))} />
            </div>
            <div className="relative col-span-2">
              <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-xs text-gray-400 pointer-events-none">€</span>
              <input className="input-oe pl-6 col-span-2" placeholder="PVP consigliato" type="number" step="0.01" value={newData.pvpConsigliato ?? ''} onChange={e => setNewData(d => ({ ...d, pvpConsigliato: parseFloat(e.target.value) }))} />
            </div>
            <input className="input-oe col-span-2" placeholder="Lotto" value={newData.lotto ?? ''} onChange={e => setNewData(d => ({ ...d, lotto: e.target.value }))} />
            <textarea className="input-oe col-span-2 min-h-[64px] resize-y" placeholder="Ingredienti / INCI" value={newData.ingredienti ?? ''} onChange={e => setNewData(d => ({ ...d, ingredienti: e.target.value }))} />
            <input className="input-oe col-span-2" placeholder="Note" value={newData.note ?? ''} onChange={e => setNewData(d => ({ ...d, note: e.target.value }))} />
          </div>
          <div className="flex gap-2">
            <button onClick={addProdotto} disabled={saving} className="px-3 py-1.5 bg-primary text-white text-xs rounded-lg disabled:opacity-50">Salva</button>
            <button onClick={() => { setAdding(false); setNewData({}); }} className="px-3 py-1.5 border text-xs rounded-lg">Annulla</button>
          </div>
        </div>
      )}

      {/* ── Vista Griglia ── */}
      {view === 'grid' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">
          {filtered.map(p => {
            const m = margine(p);
            const isEditing = editId === p.id;
            return (
              <div key={p.id} className="border border-border rounded-xl bg-white overflow-hidden">
                <div className="flex gap-3 p-3">
                  <ProdottoFoto p={p} uploadFoto={uploadFoto} deleteFoto={deleteFoto} fileRefs={fileRefs} />
                  <div className="flex-1 min-w-0">
                    {p.fornitore && (
                      <span className={cn('inline-block text-[10px] font-medium px-1.5 py-0.5 rounded mb-1', fornitoreBadge(p.fornitore))}>
                        {p.fornitore}
                      </span>
                    )}
                    <button onClick={() => setAnagratica({ kind: 'prodotto', data: p })} className="block max-w-full text-left text-sm font-semibold text-primary leading-tight truncate hover:underline">{p.nome}</button>
                    {p.formato && <p className="text-xs text-gray-400">{p.formato}</p>}
                    {p.codice && <p className="text-[10px] text-gray-500 font-mono">Cod. {p.codice}</p>}
                    {p.barcode && <p className="text-[10px] text-gray-400 font-mono">{p.barcode}</p>}
                    {p.lotto && <p className="text-[10px] text-gray-500">Lotto: {p.lotto}</p>}
                  </div>
                  <div className="flex flex-col gap-1">
                    <button onClick={() => isEditing ? setEditId(null) : startEdit(p)} className="p-1 text-gray-400 hover:text-primary transition-colors">
                      {isEditing ? <X size={14} /> : <Pencil size={14} />}
                    </button>
                    <button onClick={() => deleteProdotto(p.id)} className="p-1 text-gray-300 hover:text-red-500 transition-colors">
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>
                {!isEditing && (
                  <div className="px-3 pb-3 space-y-1.5">
                    <div className="flex items-center gap-3 flex-wrap">
                      <div><p className="text-[10px] text-gray-400">Costo</p><p className="text-xs font-medium text-gray-600">{fmt(p.costoIi)}</p></div>
                      <div><p className="text-[10px] text-gray-400">PVP</p><p className="text-xs font-semibold text-green-700">{fmt(p.pvpIi)}</p></div>
                      {p.pvpConsigliato && p.pvpConsigliato !== p.pvpIi && (
                        <div><p className="text-[10px] text-gray-400">Consigliato</p><p className="text-xs text-blue-600">{fmt(p.pvpConsigliato)}</p></div>
                      )}
                      {m !== null && (
                        <div className="ml-auto text-right">
                          <p className="text-[10px] text-gray-400">Margine</p>
                          <p className="text-xs font-semibold text-gray-700">{m}%</p>
                        </div>
                      )}
                    </div>
                    <div className="flex items-center justify-between">
                      <button
                        onClick={() => toggleConferma(p)}
                        className={cn('flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full border transition-colors',
                          p.prezziConfermati
                            ? 'bg-green-50 text-green-700 border-green-200 hover:bg-green-100'
                            : 'bg-amber-50 text-amber-700 border-amber-200 hover:bg-amber-100'
                        )}
                      >
                        {p.prezziConfermati ? <><Check size={9} /> Confermati</> : <>~ Provvisori</>}
                      </button>
                    </div>
                    {p.ingredienti && <p className="text-[10px] text-gray-500 line-clamp-2" title={p.ingredienti}><span className="font-semibold">INCI:</span> {p.ingredienti}</p>}
                    {p.note && <p className="text-[10px] text-amber-600 bg-amber-50 rounded px-2 py-1">{p.note}</p>}
                  </div>
                )}
                {isEditing && <EditForm editData={editData} setEditData={setEditData} onSave={() => saveEdit(p.id)} onCancel={() => setEditId(null)} saving={saving} />}
              </div>
            );
          })}
        </div>
      )}

      {/* ── Vista Lista ── */}
      {view === 'list' && (
        <div className="space-y-2">
          {filtered.map(p => {
            const m = margine(p);
            const isEditing = editId === p.id;
            return (
              <div key={p.id} className="border border-border rounded-xl bg-white overflow-hidden">
                <div className="flex items-center gap-3 p-3">
                  <ProdottoFoto p={p} uploadFoto={uploadFoto} deleteFoto={deleteFoto} fileRefs={fileRefs} />
                  {/* Info */}
                  <div className="flex-1 min-w-0 space-y-0.5">
                    <div className="flex items-center gap-2 flex-wrap">
                      {p.fornitore && (
                        <span className={cn('text-[10px] font-medium px-1.5 py-0.5 rounded', fornitoreBadge(p.fornitore))}>
                          {p.fornitore}
                        </span>
                      )}
                      <button onClick={() => setAnagratica({ kind: 'prodotto', data: p })} className="text-left text-sm font-semibold text-primary leading-none hover:underline">{p.nome}</button>
                    </div>
                    <div className="flex items-center gap-2 flex-wrap">
                      {p.formato && <span className="text-xs text-gray-400">{p.formato}</span>}
                      {p.codice && <span className="text-[10px] font-mono text-gray-500">Cod. {p.codice}</span>}
                      {p.barcode && <span className="text-[10px] font-mono text-gray-400">{p.barcode}</span>}
                      {p.lotto && <span className="text-[10px] text-gray-500">Lotto: {p.lotto}</span>}
                    </div>
                    {p.ingredienti && <p className="text-[10px] text-gray-500 line-clamp-1" title={p.ingredienti}><span className="font-semibold">INCI:</span> {p.ingredienti}</p>}
                    {p.note && <p className="text-[10px] text-amber-600 bg-amber-50 rounded px-1.5 py-0.5 inline-block">{p.note}</p>}
                  </div>
                  {/* Prezzi */}
                  <div className="hidden sm:flex items-center gap-4 flex-shrink-0 text-right">
                    <div><p className="text-[10px] text-gray-400">Costo</p><p className="text-xs text-gray-600 font-medium">{fmt(p.costoIi)}</p></div>
                    <div><p className="text-[10px] text-gray-400">PVP</p><p className="text-xs text-green-700 font-semibold">{fmt(p.pvpIi)}</p></div>
                    {p.pvpConsigliato && p.pvpConsigliato !== p.pvpIi && (
                      <div><p className="text-[10px] text-gray-400">Cons.</p><p className="text-xs text-blue-600">{fmt(p.pvpConsigliato)}</p></div>
                    )}
                    {m !== null && (
                      <div className="text-right"><p className="text-[10px] text-gray-400">Margine</p><p className="text-xs font-semibold text-gray-700">{m}%</p></div>
                    )}
                    <button
                      onClick={() => toggleConferma(p)}
                      className={cn('flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full border transition-colors',
                        p.prezziConfermati
                          ? 'bg-green-50 text-green-700 border-green-200 hover:bg-green-100'
                          : 'bg-amber-50 text-amber-700 border-amber-200 hover:bg-amber-100'
                      )}
                    >
                      {p.prezziConfermati ? <><Check size={9} /> Conf.</> : <>~ Prov.</>}
                    </button>
                  </div>
                  {/* Azioni */}
                  <div className="flex gap-1 flex-shrink-0">
                    <button onClick={() => isEditing ? setEditId(null) : startEdit(p)} className="p-1.5 text-gray-400 hover:text-primary transition-colors">
                      {isEditing ? <X size={14} /> : <Pencil size={14} />}
                    </button>
                    <button onClick={() => deleteProdotto(p.id)} className="p-1.5 text-gray-300 hover:text-red-500 transition-colors">
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>
                {isEditing && <EditForm editData={editData} setEditData={setEditData} onSave={() => saveEdit(p.id)} onCancel={() => setEditId(null)} saving={saving} />}
              </div>
            );
          })}
        </div>
      )}
      {anagratica && <AnagraticaDrawer item={anagratica} onClose={() => setAnagratica(null)} />}
    </div>
  );
}


type AnagraticaState = { kind: 'prodotto'; data: Prodotto };

function ProdottoAnagrafica({ p, onClose }: { p: Prodotto; onClose: () => void }) {
  const [lightbox, setLightbox] = useState(false);
  const iva = p.ivaPerc / 100;
  const costoIe = p.costoIi / (1 + iva);
  const pvpIe = p.pvpIi / (1 + iva);
  const marginePerc = p.pvpIi > 0 ? Math.round(((p.pvpIi - p.costoIi) / p.pvpIi) * 100) : null;
  const margineUnit = p.pvpIi - p.costoIi;

  return (
    <div className="p-5 space-y-4">
      {/* Intestazione */}
      <div className="flex items-start justify-between gap-3">
        <div className="flex-1">
          {p.fornitore && (
            <span className={cn('inline-block text-[10px] font-medium px-1.5 py-0.5 rounded mb-1.5', fornitoreBadge(p.fornitore))}>
              {p.fornitore}
            </span>
          )}
          <h2 className="text-xl font-semibold text-primary leading-tight">{p.nome}</h2>
          <div className="flex items-center gap-2 mt-0.5 flex-wrap">
            {p.formato && <span className="text-sm text-gray-400">{p.formato}</span>}
            <span className="text-xs text-gray-400 bg-gray-100 rounded px-1.5 py-0.5">IVA {p.ivaPerc}%</span>
          </div>
        </div>
        <button onClick={onClose} className="p-1.5 text-gray-400 hover:text-gray-600 flex-shrink-0">
          <X size={18} />
        </button>
      </div>

      <div className="flex justify-center">
        {p.fotoUrl ? (
          <>
            <div className="relative group cursor-zoom-in w-24 h-24" onClick={() => setLightbox(true)}>
              <img src={p.fotoUrl} alt={p.nome} className="w-24 h-24 object-contain rounded-xl border border-border bg-white" />
              <div className="absolute inset-0 rounded-xl bg-black/0 group-hover:bg-black/20 transition-colors flex items-end justify-end p-1.5">
                <ZoomIn size={14} className="text-white opacity-0 group-hover:opacity-100 transition-opacity drop-shadow" />
              </div>
            </div>
            {lightbox && <ImageLightbox src={p.fotoUrl} alt={p.nome} onClose={() => setLightbox(false)} />}
          </>
        ) : (
          <div className="w-24 h-24 rounded-xl border border-dashed border-border flex items-center justify-center text-[10px] text-gray-300">Nessuna foto</div>
        )}
      </div>

      {/* Prezzi */}
      <div>
        <p className="text-[10px] font-semibold text-gray-400 uppercase tracking-wide mb-2">Prezzi</p>
        <div className="grid grid-cols-2 gap-2">
          <div className="bg-gray-50 rounded-xl p-3">
            <p className="text-[10px] text-gray-400 mb-0.5">Costo IVA esclusa</p>
            <p className="text-sm font-semibold text-gray-700">{fmt(costoIe)}</p>
          </div>
          <div className="bg-gray-50 rounded-xl p-3">
            <p className="text-[10px] text-gray-400 mb-0.5">Costo IVA inclusa</p>
            <p className="text-sm font-semibold text-gray-700">{fmt(p.costoIi)}</p>
          </div>
          <div className="bg-gray-50 rounded-xl p-3">
            <p className="text-[10px] text-gray-400 mb-0.5">PVP IVA esclusa</p>
            <p className="text-sm font-semibold text-green-700">{fmt(pvpIe)}</p>
          </div>
          <div className="bg-gray-50 rounded-xl p-3">
            <p className="text-[10px] text-gray-400 mb-0.5">PVP IVA inclusa</p>
            <p className="text-sm font-semibold text-green-700">{fmt(p.pvpIi)}</p>
          </div>
          <div className="bg-blue-50 rounded-xl p-3">
            <p className="text-[10px] text-blue-400 mb-0.5">PVP consigliato IVA inclusa</p>
            <p className="text-sm font-semibold text-blue-600">{p.pvpConsigliato != null ? fmt(p.pvpConsigliato) : '—'}</p>
          </div>
          <div className="bg-gray-50 rounded-xl p-3">
            <p className="text-[10px] text-gray-400 mb-0.5">Stato prezzi</p>
            <p className={cn('text-sm font-semibold', p.prezziConfermati ? 'text-green-700' : 'text-amber-600')}>{p.prezziConfermati ? 'Confermati' : 'Provvisori'}</p>
          </div>
        </div>
      </div>

      {/* Margine */}
      <div>
        <p className="text-[10px] font-semibold text-gray-400 uppercase tracking-wide mb-2">Margine</p>
        <div className="grid grid-cols-2 gap-2">
          <div className="bg-gray-50 rounded-xl p-3">
            <p className="text-[10px] text-gray-400 mb-0.5">Margine %</p>
            <p className="text-sm font-semibold text-gray-700">{marginePerc !== null ? `${marginePerc}%` : '—'}</p>
          </div>
          <div className="bg-gray-50 rounded-xl p-3">
            <p className="text-[10px] text-gray-400 mb-0.5">Margine unitario</p>
            <p className="text-sm font-semibold text-gray-700">{fmt(margineUnit)}</p>
          </div>
        </div>
      </div>

      {/* Dati prodotto */}
      <div>
        <p className="text-[10px] font-semibold text-gray-400 uppercase tracking-wide mb-2">Dati prodotto</p>
        <dl className="divide-y divide-border text-xs border border-border rounded-xl overflow-hidden">
          {([
            ['Fornitore', p.fornitore],
            ['Formato', p.formato],
            ['IVA', `${p.ivaPerc}%`],
            ['Codice', p.codice],
            ['Barcode', p.barcode],
            ['Lotto', p.lotto],
          ] as const).map(([label, val]) => (
            <div key={label} className="flex justify-between gap-3 px-3 py-2">
              <dt className="text-gray-400">{label}</dt>
              <dd className={cn('text-right',
                val === 'Sì' ? 'font-semibold text-green-700' : val === 'No' ? 'font-semibold text-red-500' : val === 'Da definire' ? 'italic text-gray-400' : val ? 'text-gray-700' : 'text-gray-300',
                (label === 'Codice' || label === 'Barcode') && 'font-mono')}>{val || '—'}</dd>
            </div>
          ))}
        </dl>
      </div>

      <div className="bg-gray-50 rounded-xl p-3">
        <p className="text-[10px] text-gray-400 mb-0.5">Ingredienti / INCI</p>
        <p className={cn('text-xs whitespace-pre-line', p.ingredienti ? 'text-gray-700' : 'text-gray-300')}>{p.ingredienti || '—'}</p>
      </div>
      <div className="bg-amber-50 rounded-xl p-3">
        <p className="text-[10px] text-amber-500 mb-0.5">Note</p>
        <p className={cn('text-xs whitespace-pre-line', p.note ? 'text-amber-700' : 'text-amber-300')}>{p.note || '—'}</p>
      </div>
    </div>
  );
}


function AnagraticaDrawer({ item, onClose }: { item: AnagraticaState; onClose: () => void }) {
  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center">
      <div className="absolute inset-0 bg-black/50" onClick={onClose} />
      <div className="relative bg-white w-full max-w-sm rounded-t-2xl sm:rounded-2xl overflow-y-auto max-h-[85vh]">
        <ProdottoAnagrafica p={item.data} onClose={onClose} />
      </div>
    </div>
  );
}

// ── Tab: Strenne ──────────────────────────────────────────────────────────────

type QtaRow = { barcode: string; emporio: string; qta: number };


function KpiCard({ label, value, sub, accent }: { label: string; value: string; sub?: string; accent?: boolean }) {
  return (
    <div className={cn('rounded-xl p-3.5 border', accent ? 'bg-primary border-primary' : 'bg-white border-border')}>
      <p className={cn('text-[10px] font-medium mb-0.5', accent ? 'text-white/60' : 'text-gray-400')}>{label}</p>
      <p className={cn('text-xl font-bold leading-none', accent ? 'text-white' : 'text-primary')}>{value}</p>
      {sub && <p className={cn('text-[10px] mt-1', accent ? 'text-white/50' : 'text-gray-400')}>{sub}</p>}
    </div>
  );
}

function AnalisiCard({ id, title, open, onToggle, children }: { id: string; title: string; open: boolean; onToggle: () => void; children: React.ReactNode }) {
  return (
    <div className={cn('bg-white border border-border overflow-hidden transition-all', open ? 'rounded-2xl' : 'rounded-2xl')}>
      <button onClick={onToggle} className="w-full flex items-center justify-between px-5 py-4 hover:bg-gray-50 transition-colors group">
        <span className="text-sm font-semibold text-gray-800">{title}</span>
        <ChevronDown size={16} className={cn('flex-shrink-0 transition-transform duration-200', open ? 'rotate-180 text-primary' : 'text-gray-400 group-hover:text-primary')} />
      </button>
      {open && <div className="border-t border-border px-5 pt-4 pb-5 space-y-4">{children}</div>}
    </div>
  );
}


// ── Tab: Fabbisogno ───────────────────────────────────────────────────────────

type GOField = 'qta' | 'giacenza' | 'ordinato';
type FabbisognoSortBy = 'default' | 'nome_az' | 'nome_za' | 'fornitore' | 'totale_desc' | 'da_ordinare_desc';

const getSpia = (gia: number, ord: number, fab: number): 'verde' | 'arancione' | 'rosso' | null => {
  if (fab <= 0) return null;
  if (gia >= fab) return 'verde';
  if (gia + ord >= fab) return 'arancione';
  return 'rosso';
};
const spiaClass = (s: ReturnType<typeof getSpia>) =>
  s === 'verde' ? 'bg-green-500' : s === 'arancione' ? 'bg-orange-400' : 'bg-red-500';

const rowFab = (p: Prodotto, emp: string) => {
  const r = p.fabbisognoEmpori.find(x => x.emporio === emp);
  return { qta: r?.qta ?? 0, giacenza: r?.giacenza ?? 0, ordinato: r?.ordinato ?? 0 };
};
const totFab = (p: Prodotto) => EMPORI.reduce((a, e) => a + rowFab(p, e).qta, 0);
const totGia = (p: Prodotto) => EMPORI.reduce((a, e) => a + rowFab(p, e).giacenza, 0);
const totOrd = (p: Prodotto) => EMPORI.reduce((a, e) => a + rowFab(p, e).ordinato, 0);
const daOrdinare = (p: Prodotto) => Math.max(0, totFab(p) - totGia(p) - totOrd(p));

function TabFabbisogno({ prodotti, refetch }: { prodotti: Prodotto[]; refetch: () => void }) {
  const [search, setSearch] = useState('');
  const [filtroFornitore, setFiltroFornitore] = useState<string | null>(null);
  const [sortBy, setSortBy] = useState<FabbisognoSortBy>('default');
  const [anagratica, setAnagratica] = useState<AnagraticaState | null>(null);
  const [editing, setEditing] = useState<{ id: string; emporio: string; field: GOField } | null>(null);
  const [editVal, setEditVal] = useState('');
  // chiave "prodottoId:emporio" → valori salvati in attesa del refetch
  const [overrides, setOverrides] = useState<Record<string, Partial<Record<GOField, number>>>>({});

  const fornitori = useMemo(() => {
    const set = new Set(prodotti.map(p => p.fornitore).filter(Boolean));
    return Array.from(set).sort((a, b) => (a ?? '').localeCompare(b ?? '', 'it')) as string[];
  }, [prodotti]);

  const withOverrides = useMemo(() => prodotti.map(p => ({
    ...p,
    fabbisognoEmpori: EMPORI.map(emp => ({ emporio: emp, ...rowFab(p, emp), ...overrides[`${p.id}:${emp}`] })),
  })), [prodotti, overrides]);

  const displayed = useMemo(() => {
    const q = search.toLowerCase().trim();
    let list = withOverrides.filter(p => {
      if (filtroFornitore && p.fornitore !== filtroFornitore) return false;
      if (!q) return true;
      return p.nome.toLowerCase().includes(q) || (p.fornitore ?? '').toLowerCase().includes(q) || (p.codice ?? '').toLowerCase().includes(q);
    });
    switch (sortBy) {
      case 'nome_az':          list = [...list].sort((a, b) => a.nome.localeCompare(b.nome, 'it')); break;
      case 'nome_za':          list = [...list].sort((a, b) => b.nome.localeCompare(a.nome, 'it')); break;
      case 'fornitore':        list = [...list].sort((a, b) => (a.fornitore ?? '').localeCompare(b.fornitore ?? '', 'it') || a.nome.localeCompare(b.nome, 'it')); break;
      case 'totale_desc':      list = [...list].sort((a, b) => totFab(b) - totFab(a)); break;
      case 'da_ordinare_desc': list = [...list].sort((a, b) => daOrdinare(b) - daOrdinare(a)); break;
    }
    return list;
  }, [withOverrides, search, filtroFornitore, sortBy]);

  const startEdit = (id: string, emporio: string, field: GOField, current: number) => {
    setEditing({ id, emporio, field });
    setEditVal(String(current));
  };

  const save = async () => {
    if (!editing) return;
    const { id, emporio, field } = editing;
    const val = Math.max(0, parseInt(editVal) || 0);
    setEditing(null);
    const key = `${id}:${emporio}`;
    setOverrides(prev => ({ ...prev, [key]: { ...prev[key], [field]: val } }));
    const res = await fetch('/api/oe/benessere/fabbisogno', {
      method: 'PATCH', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ prodottoId: id, emporio, [field]: val }),
    });
    if (!res.ok) toast.error('Salvataggio non riuscito');
    refetch();
  };

  const cell = (p: Prodotto, emp: string, field: GOField, val: number, color: string, ring: string) => {
    const isEdit = editing?.id === p.id && editing.emporio === emp && editing.field === field;
    return (
      <td className={cn('py-1 px-0 text-center cursor-pointer transition-colors', field === 'qta' && 'border-l border-border/40', field === 'ordinato' ? 'hover:bg-green-50' : 'hover:bg-blue-50')}
        onClick={() => !isEdit && startEdit(p.id, emp, field, val)}>
        {isEdit ? (
          <input autoFocus type="number" inputMode="numeric" min="0"
            className={cn('w-full text-center text-xs border-2 rounded px-0 py-1 outline-none bg-white', ring)}
            value={editVal} onChange={e => setEditVal(e.target.value)}
            onFocus={e => e.target.select()}
            onBlur={save} onKeyDown={e => e.key === 'Enter' && save()}
          />
        ) : (
          <span className={cn('text-xs font-medium', val > 0 ? color : 'text-gray-400 border-b border-dashed border-gray-300')}>{val > 0 ? val : '—'}</span>
        )}
      </td>
    );
  };

  return (
    <>
    {anagratica && <AnagraticaDrawer item={anagratica} onClose={() => setAnagratica(null)} />}
    <div className="space-y-3">
      <div className="flex items-center gap-2 flex-wrap">
        <div className="relative flex-1 min-w-[140px]">
          <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-gray-400" />
          <input className="input-oe pl-7" placeholder="Cerca prodotto, codice o fornitore…" value={search} onChange={e => setSearch(e.target.value)} />
          {search && (
            <button onClick={() => setSearch('')} className="absolute right-2 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"><X size={12} /></button>
          )}
        </div>
        <select value={sortBy} onChange={e => setSortBy(e.target.value as FabbisognoSortBy)} className="input-oe text-xs flex-shrink-0 pr-6 cursor-pointer">
          <option value="default">Ordine default</option>
          <option value="nome_az">A → Z</option>
          <option value="nome_za">Z → A</option>
          <option value="fornitore">Per fornitore</option>
          <option value="totale_desc">Totale ↓</option>
          <option value="da_ordinare_desc">Da ordinare ↓</option>
        </select>
      </div>

      {fornitori.length > 0 && (
        <div className="flex gap-1.5 flex-wrap">
          <button onClick={() => setFiltroFornitore(null)}
            className={cn('px-2.5 py-1 text-[11px] font-medium rounded-full border transition-colors', !filtroFornitore ? 'bg-primary text-white border-primary' : 'border-border text-gray-500 hover:border-gray-400')}>
            Tutti
          </button>
          {fornitori.map(f => (
            <button key={f} onClick={() => setFiltroFornitore(filtroFornitore === f ? null : f)}
              className={cn('px-2.5 py-1 text-[11px] font-medium rounded-full border transition-colors',
                filtroFornitore === f ? cn(fornitoreBadge(f), 'border-transparent') : 'border-border text-gray-500 hover:border-gray-400')}>
              {f}
            </button>
          ))}
        </div>
      )}

      {displayed.length === 0 ? (
        <p className="text-sm text-gray-400 py-8 text-center">Nessun prodotto. Aggiungili dalla scheda Prodotti.</p>
      ) : (
        <div className="overflow-x-auto -mx-4 px-4">
          <table className="w-full min-w-[900px] table-fixed text-xs border-collapse">
            <thead>
              <tr className="text-left text-gray-400 border-b border-border/40">
                <th className="pb-1 pr-2 font-medium w-[200px]" rowSpan={2} />
                {EMPORI.map(e => (
                  <th key={e} colSpan={4} className="pb-1 px-0.5 font-semibold text-center text-amber-700 border-l border-border/40">
                    <Tip text={NOMI_EMPORI[e] ?? e}>{e}</Tip>
                  </th>
                ))}
                <th colSpan={4} className="pb-1 px-0.5 font-semibold text-center text-gray-500 border-l border-border/40"><Tip text="Totali su tutti gli empori">Tot</Tip></th>
              </tr>
              <tr className="text-gray-400 border-b-2 border-border">
                {EMPORI.map(e => (
                  <Fragment key={e}>
                    <th className="pb-1 font-medium text-center text-blue-500 border-l border-border/40 text-[10px]"><Tip text="Fabbisogno: quantità necessaria per questo emporio">Fab</Tip></th>
                    <th className="pb-1 font-medium text-center text-gray-400 text-[10px]"><Tip text="Giacenza: quantità in magazzino">Gia</Tip></th>
                    <th className="pb-1 font-medium text-center text-green-600 text-[10px]"><Tip text="Ordinato: quantità già ordinata al fornitore">Ord</Tip></th>
                    <th className="pb-1 text-center text-[10px]"><Tip text="🟢 giacenza copre · 🟠 ordini coprono · 🔴 scoperto">●</Tip></th>
                  </Fragment>
                ))}
                <th className="pb-1 font-medium text-center text-blue-500 border-l border-border/40 text-[10px]">Fab</th>
                <th className="pb-1 font-medium text-center text-gray-400 text-[10px]">Gia</th>
                <th className="pb-1 font-medium text-center text-green-600 text-[10px]">Ord</th>
                <th className="pb-1 font-medium text-center text-red-500 text-[10px]"><Tip text="Fabbisogno − giacenza − ordinato">Da ord.</Tip></th>
              </tr>
            </thead>
            <tbody>
              {displayed.map(p => {
                const da = daOrdinare(p);
                return (
                  <tr key={p.id} className="border-b border-border/40 hover:bg-gray-50">
                    <td className="py-1 pr-2 overflow-hidden">
                      <button onClick={() => setAnagratica({ kind: 'prodotto', data: p })} className="flex items-center gap-2 text-left group/btn min-w-0 w-full">
                        {p.fotoUrl
                          ? <img src={p.fotoUrl} alt="" className="w-6 h-6 rounded object-cover flex-shrink-0" />
                          : <div className="w-6 h-6 rounded bg-gray-100 flex-shrink-0" />}
                        <p className="font-medium text-primary leading-tight group-hover/btn:underline truncate">{p.nome}</p>
                      </button>
                    </td>
                    {EMPORI.map(emp => {
                      const { qta, giacenza, ordinato } = rowFab(p, emp);
                      const spia = getSpia(giacenza, ordinato, qta);
                      return (
                        <Fragment key={emp}>
                          {cell(p, emp, 'qta', qta, 'text-blue-600', 'border-primary')}
                          {cell(p, emp, 'giacenza', giacenza, 'text-gray-700', 'border-primary')}
                          {cell(p, emp, 'ordinato', ordinato, 'text-green-700 font-semibold', 'border-green-500')}
                          <td className="py-1 px-0 text-center">
                            {spia && (
                              <span className={cn('inline-block w-2 h-2 rounded-full', spiaClass(spia))}
                                title={spia === 'verde' ? 'In giacenza' : spia === 'arancione' ? `Coperto da ordini (mancano ${qta - giacenza} in giacenza)` : `Scoperto: mancano ${qta - giacenza - ordinato}`} />
                            )}
                          </td>
                        </Fragment>
                      );
                    })}
                    <td className="py-1 text-center border-l border-border/40"><span className={cn('text-xs font-bold', totFab(p) ? 'text-blue-600' : 'text-gray-300')}>{totFab(p) || '—'}</span></td>
                    <td className="py-1 text-center"><span className={cn('text-xs font-bold', totGia(p) ? 'text-gray-700' : 'text-gray-300')}>{totGia(p) || '—'}</span></td>
                    <td className="py-1 text-center"><span className={cn('text-xs font-bold', totOrd(p) ? 'text-green-700' : 'text-gray-300')}>{totOrd(p) || '—'}</span></td>
                    <td className="py-1 text-center"><span className={cn('text-xs font-bold', da ? 'text-red-500' : 'text-gray-300')}>{da || '—'}</span></td>
                  </tr>
                );
              })}
            </tbody>
            <tfoot>
              <tr className="border-t-2 border-border font-bold">
                <td className="pt-2 pr-2 text-xs">TOTALE</td>
                {EMPORI.map(emp => (
                  <Fragment key={emp}>
                    <td className="pt-2 text-center text-blue-600 border-l border-border/40">{displayed.reduce((a, p) => a + rowFab(p, emp).qta, 0) || '—'}</td>
                    <td className="pt-2 text-center text-gray-700">{displayed.reduce((a, p) => a + rowFab(p, emp).giacenza, 0) || '—'}</td>
                    <td className="pt-2 text-center text-green-700">{displayed.reduce((a, p) => a + rowFab(p, emp).ordinato, 0) || '—'}</td>
                    <td />
                  </Fragment>
                ))}
                <td className="pt-2 text-center text-blue-600 border-l border-border/40">{displayed.reduce((a, p) => a + totFab(p), 0) || '—'}</td>
                <td className="pt-2 text-center text-gray-700">{displayed.reduce((a, p) => a + totGia(p), 0) || '—'}</td>
                <td className="pt-2 text-center text-green-700">{displayed.reduce((a, p) => a + totOrd(p), 0) || '—'}</td>
                <td className="pt-2 text-center text-red-500">{displayed.reduce((a, p) => a + daOrdinare(p), 0) || '—'}</td>
              </tr>
            </tfoot>
          </table>
        </div>
      )}
    </div>
    </>
  );
}

// ── Tab: Analisi ──────────────────────────────────────────────────────────────

function TabAnalisi({ prodotti }: { prodotti: Prodotto[] }) {
  const [openSections, setOpenSections] = useState<Record<string, boolean>>({ previsione: true });
  const toggle = (id: string) => setOpenSections(s => ({ ...s, [id]: !s[id] }));
  const ie = (p: Prodotto, v: number) => v / (1 + p.ivaPerc / 100);

  const righe = prodotti
    .map(p => {
      const qtaPerEmp = EMPORI.map(e => rowFab(p, e).qta);
      const totPz = qtaPerEmp.reduce((a, q) => a + q, 0);
      return { ...p, qtaPerEmp, totPz, costoTot: totPz * p.costoIi, pvpTot: totPz * p.pvpIi };
    })
    .filter(p => p.totPz > 0);
  const totPezzi = righe.reduce((a, p) => a + p.totPz, 0);
  const totCosto = righe.reduce((a, p) => a + p.costoTot, 0);
  const totPvp   = righe.reduce((a, p) => a + p.pvpTot, 0);
  const margPerc = totPvp > 0 ? Math.round(((totPvp - totCosto) / totPvp) * 100) : 0;

  const rankMargine = prodotti
    .filter(p => p.pvpIi > 0 && p.costoIi > 0)
    .map(p => ({ ...p, margPerc: Math.round(((p.pvpIi - p.costoIi) / p.pvpIi) * 100), margUnit: p.pvpIi - p.costoIi }))
    .sort((a, b) => b.margPerc - a.margPerc);

  const byFornitore: Record<string, Prodotto[]> = {};
  prodotti.forEach(p => {
    const f = p.fornitore ?? 'Sconosciuto';
    (byFornitore[f] ??= []).push(p);
  });

  return (
    <div className="space-y-4 pb-8">
      <AnalisiCard id="previsione" title="Prodotti — previsione" open={!!openSections.previsione} onToggle={() => toggle('previsione')}>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <KpiCard label="Prodotti con fabbisogno" value={fmtN(righe.length)} sub={`${fmtN(totPezzi)} pezzi previsti`} />
          <KpiCard label="Investimento" value={fmt(totCosto)} sub="costo i.i." />
          <KpiCard label="Fatturato previsto" value={fmt(totPvp)} sub="PVP i.i." />
          <KpiCard label="Margine medio" value={`${margPerc}%`} sub={fmt(totPvp - totCosto)} accent />
        </div>
        {righe.length > 0 && (
          <div className="overflow-x-auto -mx-5 px-5">
            <table className="min-w-full text-xs">
              <thead>
                <tr className="border-b-2 border-border text-gray-400 text-left">
                  <th className="pb-2 pr-3 font-medium">Prodotto</th>
                  {EMPORI.map(e => <th key={e} className="pb-2 px-2 font-medium text-right">{e}</th>)}
                  <th className="pb-2 px-2 font-medium text-right">Tot</th>
                  <th className="pb-2 px-2 font-medium text-right">Costo tot. i.i.</th>
                  <th className="pb-2 pl-2 font-medium text-right">PVP tot. i.i.</th>
                </tr>
              </thead>
              <tbody>
                {righe.map(p => (
                  <tr key={p.id} className="border-b border-border/40 hover:bg-gray-50">
                    <td className="py-2 pr-3 font-medium text-primary truncate max-w-[180px]">{p.nome}</td>
                    {p.qtaPerEmp.map((q, i) => <td key={i} className="py-2 px-2 text-right text-gray-600">{q || '—'}</td>)}
                    <td className="py-2 px-2 text-right font-bold">{fmtN(p.totPz)}</td>
                    <td className="py-2 px-2 text-right font-semibold text-primary">{fmt(p.costoTot)}</td>
                    <td className="py-2 pl-2 text-right font-semibold text-green-700">{fmt(p.pvpTot)}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="border-t-2 border-border font-bold text-xs">
                  <td className="pt-2 pr-3">TOTALE</td>
                  {EMPORI.map((e, i) => <td key={e} className="pt-2 px-2 text-right">{fmtN(righe.reduce((a, p) => a + p.qtaPerEmp[i], 0))}</td>)}
                  <td className="pt-2 px-2 text-right text-primary">{fmtN(totPezzi)}</td>
                  <td className="pt-2 px-2 text-right text-primary">{fmt(totCosto)}</td>
                  <td className="pt-2 pl-2 text-right text-green-700">{fmt(totPvp)}</td>
                </tr>
              </tfoot>
            </table>
          </div>
        )}
      </AnalisiCard>

      <AnalisiCard id="margine" title="Prodotti — classifica margine" open={!!openSections.margine} onToggle={() => toggle('margine')}>
        <div className="space-y-2">
          {rankMargine.length === 0 && <p className="text-xs text-gray-400">Nessun prodotto con costo e PVP.</p>}
          {rankMargine.map((p, i) => (
            <div key={p.id} className="flex items-center gap-3 bg-white border border-border rounded-xl px-3 py-2.5 text-xs">
              <span className="w-5 text-gray-400 text-center font-mono flex-shrink-0">{i + 1}</span>
              <div className="flex-1 min-w-0">
                <p className="font-semibold text-primary truncate">{p.nome}</p>
                {p.fornitore && <p className="text-[10px] text-gray-400">{p.fornitore}</p>}
              </div>
              <div className="hidden sm:flex items-center gap-2 text-gray-500 flex-shrink-0 text-[10px]">
                <span>Costo i.i. {fmt(p.costoIi)}</span>
                <span className="text-gray-300">·</span>
                <span>PVP i.i. {fmt(p.pvpIi)}</span>
                <span className="text-gray-300">·</span>
                <span>unit. {fmt(p.margUnit)}</span>
              </div>
              <div className="w-20 h-1.5 bg-gray-100 rounded-full overflow-hidden flex-shrink-0">
                <div className={cn('h-full rounded-full', p.margPerc >= 50 ? 'bg-green-500' : p.margPerc >= 35 ? 'bg-amber-400' : 'bg-red-400')} style={{ width: `${Math.min(p.margPerc, 100)}%` }} />
              </div>
              <span className={cn('font-bold w-9 text-right flex-shrink-0', p.margPerc >= 50 ? 'text-green-600' : p.margPerc >= 35 ? 'text-amber-600' : 'text-red-500')}>{p.margPerc}%</span>
            </div>
          ))}
        </div>
      </AnalisiCard>

      <AnalisiCard id="fornitori" title="Fornitori — costi" open={!!openSections.fornitori} onToggle={() => toggle('fornitori')}>
        <div className="space-y-2">
          {Object.entries(byFornitore)
            .sort((a, b) => b[1].length - a[1].length)
            .map(([fornitore, prods]) => {
              const effettivo   = prods.reduce((a, p) => a + totOrd(p) * p.costoIi, 0);
              const effettivoIe = prods.reduce((a, p) => a + totOrd(p) * ie(p, p.costoIi), 0);
              const stima       = prods.reduce((a, p) => a + daOrdinare(p) * p.costoIi, 0);
              const stimaIe     = prods.reduce((a, p) => a + daOrdinare(p) * ie(p, p.costoIi), 0);
              return (
                <div key={fornitore} className="bg-white border border-border rounded-xl p-3 space-y-2">
                  <div className="flex items-center gap-3">
                    <span className={cn('text-[10px] font-medium px-2 py-1 rounded-lg min-w-[110px] text-center flex-shrink-0', fornitoreBadge(fornitore))}>{fornitore}</span>
                    <div className="text-center">
                      <p className="text-[10px] text-gray-400">Prodotti</p>
                      <p className="text-sm font-bold">{prods.length}</p>
                    </div>
                  </div>
                  <div className="flex gap-2 pt-1 border-t border-border/40">
                    <div className="flex-1 bg-blue-50 rounded-lg px-3 py-1.5 text-center">
                      <p className="text-[10px] text-blue-500 font-medium">Costo effettivo (ordinato)</p>
                      <p className="text-sm font-bold text-blue-700">{fmt(effettivo)} <span className="text-[10px] font-normal">i.i.</span></p>
                      <p className="text-xs text-blue-600">{fmt(effettivoIe)} <span className="text-[10px] font-normal">i.e.</span></p>
                    </div>
                    <div className="flex-1 bg-amber-50 rounded-lg px-3 py-1.5 text-center">
                      <p className="text-[10px] text-amber-600 font-medium">Costo stimato (da ordinare)</p>
                      <p className="text-sm font-bold text-amber-700">{fmt(stima)} <span className="text-[10px] font-normal">i.i.</span></p>
                      <p className="text-xs text-amber-600">{fmt(stimaIe)} <span className="text-[10px] font-normal">i.e.</span></p>
                    </div>
                  </div>
                </div>
              );
            })}
        </div>
      </AnalisiCard>
    </div>
  );
}

// ── Main Section ──────────────────────────────────────────────────────────────

type Tab = 'prodotti' | 'fabbisogno' | 'analisi';

const TABS: { id: Tab; label: string; icon: React.ElementType }[] = [
  { id: 'prodotti', label: 'Prodotti', icon: Package },
  { id: 'fabbisogno', label: 'Fabbisogno', icon: BarChart2 },
  { id: 'analisi', label: 'Analisi', icon: TrendingUp },
];

export default function OeBenessereSection() {
  const [tab, setTab] = useState<Tab>('prodotti');

  const { data: prodotti = [], isLoading, refetch } = useQuery<Prodotto[]>({
    queryKey: ['oe-benessere-prodotti'],
    queryFn: async () => {
      const res = await fetch('/api/oe/benessere/prodotti');
      if (!res.ok) throw new Error('Errore caricamento');
      return res.json();
    },
    staleTime: 30_000,
  });

  return (
    <div className="h-full flex flex-col bg-[#faf8f5]">
      <div className="flex-shrink-0 px-5 pt-8 pb-4">
        <p className="text-2xs tracking-[0.2em] uppercase text-gray-400">sezione</p>
        <h1 className="font-display text-3xl font-light tracking-widest leading-tight mt-0.5">OE BENESSERE</h1>
        <p className="text-sm text-gray-400 mt-0.5">Fragrances</p>
      </div>

      <div className="flex-shrink-0 bg-[#faf8f5] border-b border-border px-4">
        <div className="flex gap-1 overflow-x-auto">
          {TABS.map(t => (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              className={cn(
                'flex items-center gap-1.5 px-3 py-2.5 text-xs font-medium whitespace-nowrap border-b-2 transition-colors',
                tab === t.id ? 'border-primary text-primary' : 'border-transparent text-gray-500 hover:text-primary'
              )}
            >
              <t.icon size={13} />
              {t.label}
            </button>
          ))}
        </div>
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto px-4 pt-5 pb-nav-safe md:pb-4">
        {isLoading ? (
          <div className="flex items-center justify-center h-32 text-gray-400 text-sm">Caricamento...</div>
        ) : tab === 'prodotti' ? (
          <TabProdotti prodotti={prodotti} refetch={refetch} />
        ) : tab === 'fabbisogno' ? (
          <TabFabbisogno prodotti={prodotti} refetch={refetch} />
        ) : (
          <TabAnalisi prodotti={prodotti} />
        )}
      </div>
    </div>
  );
}
