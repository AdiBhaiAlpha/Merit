import { useEffect, useState } from 'react';

export const CATEGORIES = ['All', 'Electronics', 'Mobile Phones', 'Computers', 'Fashion', 'Home & Living', 'Vehicles', 'Bikes', 'Books', 'Sports & Outdoors', 'Other'];

const SAVED_KEY = 'merit-saved-listings';
export function useSavedListings() {
  const [saved, setSaved] = useState([]);
  useEffect(() => {
    try { setSaved(JSON.parse(localStorage.getItem(SAVED_KEY) || '[]')); } catch {}
    const h = () => { try { setSaved(JSON.parse(localStorage.getItem(SAVED_KEY) || '[]')); } catch {} };
    window.addEventListener('merit-saved-listings-changed', h);
    return () => window.removeEventListener('merit-saved-listings-changed', h);
  }, []);
  return saved;
}
export function toggleSavedListing(id) {
  let list = [];
  try { list = JSON.parse(localStorage.getItem(SAVED_KEY) || '[]'); } catch {}
  const next = list.includes(id) ? list.filter((x) => x !== id) : [...list, id];
  try { localStorage.setItem(SAVED_KEY, JSON.stringify(next)); } catch {}
  window.dispatchEvent(new Event('merit-saved-listings-changed'));
  return next;
}
