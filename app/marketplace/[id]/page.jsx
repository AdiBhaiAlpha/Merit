'use client';
import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { ArrowLeft, Bookmark, MapPin, MessageSquare, Share2, Trash2 } from 'lucide-react';
import Sidebar from '@/components/Sidebar';
import RightPanel from '@/components/RightPanel';
import Avatar from '@/components/Avatar';
import MediaImage from '@/components/MediaImage';
import { toggleSavedListing, useSavedListings } from '@/lib/marketplace';
import { deleteListing, getListings, patchListing } from '@/lib/db';
import { timeAgo, useSession } from '@/lib/client';
import { InfinityLoader } from '@/components/loaders';

export default function ListingDetailPage() {
  const params = useParams();
  const router = useRouter();
  const session = useSession();
  const saved = useSavedListings();
  const id = String(params?.id || '');
  const [listings, setListings] = useState(null);
  const [idx, setIdx] = useState(0);
  const [copied, setCopied] = useState(false);

  useEffect(() => { getListings().then(setListings).catch(() => setListings([])); }, []);
  const listing = useMemo(() => (listings || []).find((l) => String(l.id) === id) || null, [listings, id]);
  const similar = useMemo(
    () => (listings || []).filter((l) => l.id !== id && l.category === listing?.category).slice(0, 4),
    [listings, id, listing?.category],
  );
  const isMine = Boolean(session && listing && listing.sellerUsername === session.username);

  const share = async () => {
    try { await navigator.clipboard.writeText(window.location.href); setCopied(true); setTimeout(() => setCopied(false), 1800); } catch {}
  };
  const markSold = async () => { await patchListing(listing.id, { status: 'sold' }); setListings((ls) => (ls || []).map((l) => (l.id === listing.id ? { ...l, status: 'sold' } : l))); };
  const remove = async () => {
    if (!window.confirm('Delete this listing permanently?')) return;
    await deleteListing(listing.id);
    router.push('/marketplace');
  };

  if (listings === null) {
    return <div className="app-shell"><Sidebar /><main className="min-w-0 flex justify-center py-16"><InfinityLoader size={80} /></main><RightPanel /></div>;
  }
  if (!listing) {
    return (
      <div className="app-shell"><Sidebar />
        <main className="min-w-0"><section className="glass-card text-center py-10">
          <h1 className="text-[20px] font-extrabold text-[var(--g900)]">Listing not found</h1>
          <p className="mt-1 text-[14px] text-[var(--ink3)]">This listing may have been removed.</p>
          <Link href="/marketplace" className="primary-btn mt-4 inline-flex">Back to Marketplace</Link>
        </section></main><RightPanel />
      </div>
    );
  }

  const images = listing.images?.length ? listing.images : listing.image ? [listing.image] : [];

  return (
    <div className="app-shell">
      <Sidebar />
      <main className="min-w-0">
        <Link href="/marketplace" className="mb-3 inline-flex items-center gap-1.5 text-[14px] font-bold text-[var(--g700)]"><ArrowLeft size={16} /> Back to Marketplace</Link>

        <div className="mp-detail">
          <section className="glass-card !p-0 overflow-hidden">
            <div className="mp-gallery-main">
              {images.length ? (
                <MediaImage key={idx} src={images[Math.min(idx, images.length - 1)]} alt={listing.title} fill priority />
              ) : (
                <span className="mp-card-img-empty w-full h-full grid place-items-center">No photo</span>
              )}
              {listing.status === 'sold' && <span className="mp-badge mp-badge-sold">Sold</span>}
            </div>
            {images.length > 1 && (
              <div className="mp-gallery-thumbs">
                {images.map((src, i) => (
                  <button key={i} type="button" className={`mp-thumb ${i === idx ? 'is-active' : ''}`} onClick={() => setIdx(i)} aria-label={`View photo ${i + 1}`} aria-pressed={i === idx}>
                    <MediaImage src={src} alt="" fill />
                  </button>
                ))}
              </div>
            )}
            <div className="p-4">
              <b className="mp-price !text-[24px]">৳{Number(listing.price || 0).toLocaleString('en-US')}</b>
              <h1 className="mt-1 text-[20px] font-bold text-[var(--ink)]">{listing.title}</h1>
              <p className="mt-1 flex flex-wrap items-center gap-x-2 text-[13px] text-[var(--ink3)]">
                {listing.location && <span className="inline-flex items-center gap-1"><MapPin size={13} /> {listing.location}</span>}
                <span>{timeAgo(listing.createdAt)}</span>
                {listing.condition && <span>· Condition: {listing.condition}</span>}
                <span>· {listing.category}</span>
              </p>
              {listing.description && <p className="mt-3 text-[14.5px] leading-relaxed text-[var(--ink2)] whitespace-pre-wrap">{listing.description}</p>}
            </div>
          </section>

          <aside className="glass-card grid gap-3 content-start">
            <div className="flex items-center gap-3">
              <Link href={`/profile/${listing.sellerUsername}`}><Avatar name={listing.sellerName} src={listing.sellerAvatar} size={48} /></Link>
              <div className="min-w-0">
                <Link href={`/profile/${listing.sellerUsername}`} className="block truncate font-bold text-[var(--ink)] hover:underline">{listing.sellerName}</Link>
                <small className="text-[var(--ink3)]">@{listing.sellerUsername}</small>
              </div>
            </div>
            {!isMine && listing.status !== 'sold' && (
              <Link href={`/messages/${listing.sellerUsername}`} className="primary-btn w-full justify-center"><MessageSquare size={16} /> Message seller</Link>
            )}
            <div className="flex gap-2">
              <button type="button" className="chip-btn flex-1 justify-center" onClick={() => toggleSavedListing(listing.id)} aria-pressed={saved.includes(listing.id)}>
                <Bookmark size={15} fill={saved.includes(listing.id) ? 'currentColor' : 'none'} /> {saved.includes(listing.id) ? 'Saved' : 'Save'}
              </button>
              <button type="button" className="chip-btn flex-1 justify-center" onClick={share}><Share2 size={15} /> {copied ? 'Copied' : 'Share'}</button>
            </div>
            {isMine && (
              <div className="grid gap-2 border-t border-[var(--line)] pt-3">
                {listing.status !== 'sold' && <button type="button" className="chip-btn justify-center" onClick={markSold}>Mark as sold</button>}
                <button type="button" className="chip-btn justify-center !text-red-600" onClick={remove}><Trash2 size={15} /> Delete listing</button>
              </div>
            )}
          </aside>
        </div>

        {similar.length > 0 && (
          <>
            <h2 className="dash-h2 mt-5">Similar listings</h2>
            <div className="mp-grid">
              {similar.map((l) => (
                <Link key={l.id} href={`/marketplace/${l.id}`} className="mp-card glass-card !p-0 overflow-hidden block">
                  <span className="mp-card-img">{l.images?.[0] ? <MediaImage src={l.images[0]} alt={l.title} fill /> : <span className="mp-card-img-empty">No photo</span>}</span>
                  <span className="mp-card-body">
                    <b className="mp-price">৳{Number(l.price || 0).toLocaleString('en-US')}</b>
                    <span className="mp-title">{l.title}</span>
                    <small className="mp-meta">{l.location ? `${l.location} · ` : ''}{timeAgo(l.createdAt)}</small>
                  </span>
                </Link>
              ))}
            </div>
          </>
        )}
      </main>
      <RightPanel />
    </div>
  );
}
