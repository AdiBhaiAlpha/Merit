'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeft, ImagePlus, X } from 'lucide-react';
import Sidebar from '@/components/Sidebar';
import RightPanel from '@/components/RightPanel';
import { CATEGORIES } from '@/lib/marketplace';
import { createListing, invalidateCache } from '@/lib/db';
import { uploadImage, useSession } from '@/lib/client';

const CONDITIONS = ['New', 'Like new', 'Good', 'Fair'];

export default function NewListingPage() {
  const session = useSession();
  const router = useRouter();
  const [step, setStep] = useState(1);
  const [files, setFiles] = useState([]);
  const [title, setTitle] = useState('');
  const [price, setPrice] = useState('');
  const [category, setCategory] = useState('Other');
  const [condition, setCondition] = useState('Good');
  const [description, setDescription] = useState('');
  const [location, setLocation] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [inputRefHolder] = useState(() => ({ current: null }));

  useEffect(() => { if (session === null) router.replace('/login?next=/marketplace/new'); }, [session, router]);

  const addFiles = (picked) => {
    const list = [...picked].filter((f) => f.type.startsWith('image/'));
    if (!list.length) { setError('Only image files are allowed.'); return; }
    setError('');
    setFiles((prev) => [...prev, ...list].slice(0, 10).map((f) => ({ file: f, url: URL.createObjectURL(f) })));
  };

  const publish = async () => {
    if (!title.trim() || !price || !files.length) { setError('Add at least one photo, a title and a price.'); return; }
    setBusy(true); setError('');
    try {
      const images = [];
      for (const { file } of files) images.push(await uploadImage(file));
      const listing = {
        title: title.trim(),
        price: Number(price),
        category,
        condition,
        description: description.trim(),
        location: location.trim(),
        images,
        status: 'active',
        sellerId: session.id || 'guest',
        sellerUsername: session.username,
        sellerName: session.name,
        sellerAvatar: session.avatar || '',
        createdAt: Date.now(),
      };
      const saved = await createListing(listing);
      invalidateCache(['listings']);
      router.push(`/marketplace/${saved.id}`);
    } catch {
      setError('Could not publish. Please try again.');
      setBusy(false);
    }
  };

  if (!session) return null;

  return (
    <div className="app-shell">
      <Sidebar />
      <main className="min-w-0">
        <Link href="/marketplace" className="mb-3 inline-flex items-center gap-1.5 text-[14px] font-bold text-[var(--g700)]"><ArrowLeft size={16} /> Back to Marketplace</Link>
        <h1 className="page-title">Create listing</h1>
        <p className="page-sub mb-4">Step {step} of 3</p>

        <div className="mp-steps" aria-label="Listing steps">
          {['Photos', 'Details', 'Preview'].map((label, i) => (
            <button key={label} type="button" className={`mp-step ${step === i + 1 ? 'is-active' : ''}`} aria-current={step === i + 1 ? 'step' : undefined} onClick={() => setStep(i + 1)}>{i + 1}. {label}</button>
          ))}
        </div>

        {error && <p className="form-error mb-3" role="alert">{error}</p>}

        {step === 1 && (
          <section className="glass-card grid gap-3">
            <h2 className="dash-h2">Photos</h2>
            <label className="upload-label w-fit">
              <ImagePlus size={16} /> Add photos
              <input ref={(el) => { inputRefHolder.current = el; }} type="file" accept="image/*" multiple className="hidden" onChange={(e) => addFiles(e.target.files || [])} aria-label="Add listing photos" />
            </label>
            {files.length > 0 && (
              <div className="mp-photo-row">
                {files.map(({ url }, idx) => (
                  <span key={idx} className="mp-photo-thumb">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={url} alt={`Listing photo ${idx + 1}`} />
                    <button type="button" onClick={() => setFiles((prev) => prev.filter((_, i) => i !== idx))} aria-label={`Remove photo ${idx + 1}`}><X size={14} /></button>
                  </span>
                ))}
              </div>
            )}
            <div className="flex justify-end"><button type="button" className="primary-btn" disabled={!files.length} onClick={() => setStep(2)}>Continue</button></div>
          </section>
        )}

        {step === 2 && (
          <section className="glass-card grid gap-3">
            <h2 className="dash-h2">Details</h2>
            <label className="field-label">What are you selling?
              <input className="field-input" value={title} maxLength={90} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. iPhone 13, 128GB, good condition" />
            </label>
            <label className="field-label">Set your price (৳)
              <input className="field-input" inputMode="numeric" value={price} onChange={(e) => setPrice(e.target.value.replace(/[^0-9]/g, ''))} placeholder="e.g. 45000" />
            </label>
            <label className="field-label">Choose a category
              <select className="field-input" value={category} onChange={(e) => setCategory(e.target.value)}>
                {CATEGORIES.filter((c) => c !== 'All').map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </label>
            <label className="field-label">What&apos;s the condition?
              <select className="field-input" value={condition} onChange={(e) => setCondition(e.target.value)}>
                {CONDITIONS.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </label>
            <label className="field-label">Describe your item
              <textarea className="field-input" rows={4} value={description} maxLength={1200} onChange={(e) => setDescription(e.target.value)} placeholder="Details, specifications, any defects…" />
            </label>
            <label className="field-label">Where is it located?
              <input className="field-input" value={location} maxLength={80} onChange={(e) => setLocation(e.target.value)} placeholder="e.g. Mymensingh" />
            </label>
            <div className="flex justify-between">
              <button type="button" className="chip-btn" onClick={() => setStep(1)}>Back</button>
              <button type="button" className="primary-btn" disabled={!title.trim() || !price} onClick={() => setStep(3)}>Preview</button>
            </div>
          </section>
        )}

        {step === 3 && (
          <section className="glass-card grid gap-3">
            <h2 className="dash-h2">Preview</h2>
            <article className="mp-card mp-preview-card">
              <span className="mp-card-img">
                {files[0] ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={files[0].url} alt="Listing cover preview" className="h-full w-full object-cover" />
                ) : <span className="mp-card-img-empty">No photo</span>}
                <span className="mp-badge mp-badge-cond">{condition}</span>
              </span>
              <span className="mp-card-body">
                <b className="mp-price">৳{Number(price || 0).toLocaleString('en-US')}</b>
                <span className="mp-title">{title || 'Listing title'}</span>
                <small className="mp-meta">{location || 'Location'} · {category}</small>
              </span>
            </article>
            {description.trim() && <p className="text-[14px] leading-relaxed text-[var(--ink2)]">{description}</p>}
            <div className="flex justify-between">
              <button type="button" className="chip-btn" onClick={() => setStep(2)}>Back</button>
              <button type="button" className="primary-btn" disabled={busy} onClick={publish}>{busy ? 'Publishing…' : 'Publish listing'}</button>
            </div>
          </section>
        )}
      </main>
      <RightPanel />
    </div>
  );
}
