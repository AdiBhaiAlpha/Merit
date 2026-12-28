'use client';
import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { Bookmark, MapPin, Plus, Search, SlidersHorizontal } from 'lucide-react';
import Sidebar from '@/components/Sidebar';
import RightPanel from '@/components/RightPanel';
import MediaImage from '@/components/MediaImage';
import { getListings } from '@/lib/db';
import { timeAgo, useSession } from '@/lib/client';
import { InfinityLoader } from '@/components/loaders';
import { CATEGORIES, toggleSavedListing, useSavedListings } from '@/lib/marketplace';

export default function MarketplacePage() {
  const session = useSession();
  const saved = useSavedListings();
  const [listings, setListings] = useState(null);
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('All');
  const [scope, setScope] = useState('browse'); // browse | saved | mine
  const [sort, setSort] = useState('newest');
  const [minPrice, setMinPrice] = useState('');
  const [maxPrice, setMaxPrice] = useState('');

  useEffect(() => { getListings().then(setListings).catch(() => setListings([])); }, []);
  useEffect(() => {
    const h = () => getListings().then(setListings).catch(() => {});
    window.addEventListener('merit:pull-refresh', h);
    return () => window.removeEventListener('merit:pull-refresh', h);
  }, []);

  const visible = useMemo(() => {
    let list = listings || [];
    if (scope === 'saved') list = list.filter((l) => saved.includes(l.id));
    if (scope === 'mine') list = list.filter((l) => l.sellerUsername === session?.username);
    if (category !== 'All') list = list.filter((l) => l.category === category);
    const q = query.trim().toLowerCase();
    if (q) list = list.filter((l) => `${l.title} ${l.description || ''}`.toLowerCase().includes(q));
    const min = Number(minPrice), max = Number(maxPrice);
    if (!Number.isNaN(min) && minPrice !== '') list = list.filter((l) => (l.price || 0) >= min);
    if (!Number.isNaN(max) && maxPrice !== '') list = list.filter((l) => (l.price || 0) <= max);
    if (sort === 'price-asc') list = [...list].sort((a, b) => (a.price || 0) - (b.price || 0));
    if (sort === 'price-desc') list = [...list].sort((a, b) => (b.price || 0) - (a.price || 0));
    if (sort === 'newest') list = [...list].sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
    return list;
  }, [listings, scope, category, query, minPrice, maxPrice, sort, saved, session?.username]);

  return (
    <div className="app-shell">
      <Sidebar />
      <main className="min-w-0">
        <div className="flex flex-wrap items-end justify-between gap-3 mb-3">
          <div>
            <h1 className="page-title">Marketplace</h1>
            <p className="page-sub">Discover items and listings near you.</p>
          </div>
          <Link href="/marketplace/new" className="primary-btn"><Plus size={16} /> Create listing</Link>
        </div>

        <div className="mp-search-row">
          <label className="mp-search">
            <Search size={16} />
            <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search products and listings" aria-label="Search Marketplace" />
          </label>
          <select className="field-input !w-auto" value={sort} onChange={(e) => setSort(e.target.value)} aria-label="Sort listings">
            <option value="newest">Newest</option>
            <option value="price-asc">Price: Low to High</option>
            <option value="price-desc">Price: High to Low</option>
          </select>
        </div>

        <div className="mp-price-row" aria-label="Price range">
          <SlidersHorizontal size={15} className="text-[var(--ink3)]" />
          <input className="field-input !w-24" inputMode="numeric" value={minPrice} onChange={(e) => setMinPrice(e.target.value.replace(/[^0-9]/g, ''))} placeholder="Min ৳" aria-label="Minimum price" />
          <span className="text-[var(--ink3)]">–</span>
          <input className="field-input !w-24" inputMode="numeric" value={maxPrice} onChange={(e) => setMaxPrice(e.target.value.replace(/[^0-9]/g, ''))} placeholder="Max ৳" aria-label="Maximum price" />
          {(minPrice || maxPrice) && <button type="button" className="chip-btn !py-1.5" onClick={() => { setMinPrice(''); setMaxPrice(''); }}>Clear</button>}
        </div>

        <div className="mp-scope-row" role="tablist" aria-label="Marketplace scope">
          {[
            ['browse', 'Browse all'],
            ['saved', 'Saved'],
            ...(session ? [['mine', 'Your listings']] : []),
          ].map(([id, label]) => (
            <button key={id} type="button" role="tab" aria-selected={scope === id} className={`chip-btn !py-1.5 ${scope === id ? 'is-following' : ''}`} onClick={() => setScope(id)}>{label}</button>
          ))}
        </div>

        <div className="mp-cats" role="tablist" aria-label="Categories">
          {CATEGORIES.map((c) => (
            <button key={c} type="button" role="tab" aria-selected={category === c} className={`chip-btn mp-cat ${category === c ? 'is-following' : ''}`} onClick={() => setCategory(c)}>{c}</button>
          ))}
        </div>

        <p className="mp-result-count">{listings === null ? 'Loading…' : `${visible.length} listing${visible.length === 1 ? '' : 's'}`}</p>

        {listings === null ? (
          <div className="flex justify-center py-16"><InfinityLoader size={80} /></div>
        ) : visible.length === 0 ? (
          <section className="glass-card text-center py-10">
            <h2 className="text-[18px] font-bold text-[var(--g900)]">{scope === 'saved' ? 'No saved listings yet' : scope === 'mine' ? 'You have no listings yet' : 'No listings found'}</h2>
            <p className="mt-1 text-[14px] text-[var(--ink3)]">{scope === 'browse' ? 'Try a different search or category — or be the first to list an item here.' : 'Items you save or list will appear here.'}</p>
            <Link href="/marketplace/new" className="primary-btn mt-4 inline-flex"><Plus size={16} /> Create listing</Link>
          </section>
        ) : (
          <div className="mp-grid">
            {visible.map((l) => (
              <article key={l.id} className="mp-card glass-card !p-0 overflow-hidden">
                <Link href={`/marketplace/${l.id}`} className="block">
                  <span className="mp-card-img">
                    {l.images?.[0] ? <MediaImage src={l.images[0]} alt={l.title} fill /> : <span className="mp-card-img-empty">No photo</span>}
                    {l.status === 'sold' && <span className="mp-badge mp-badge-sold">Sold</span>}
                    {l.condition && <span className="mp-badge mp-badge-cond">{l.condition}</span>}
                  </span>
                  <span className="mp-card-body">
                    <b className="mp-price">৳{Number(l.price || 0).toLocaleString('en-US')}</b>
                    <span className="mp-title">{l.title}</span>
                    <small className="mp-meta">
                      {l.location ? <><MapPin size={12} /> {l.location} · </> : ''}{timeAgo(l.createdAt)}
                    </small>
                  </span>
                </Link>
                <button
                  type="button"
                  className="mp-save-btn"
                  aria-label={saved.includes(l.id) ? 'Remove from saved' : 'Save listing'}
                  aria-pressed={saved.includes(l.id)}
                  onClick={() => toggleSavedListing(l.id)}
                >
                  <Bookmark size={17} fill={saved.includes(l.id) ? 'currentColor' : 'none'} />
                </button>
              </article>
            ))}
          </div>
        )}
      </main>
      <RightPanel />
    </div>
  );
}
