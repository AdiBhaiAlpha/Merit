'use client';
import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { ArrowUpDown, Clapperboard, ExternalLink, Image as ImageIcon, MessageCircle, Pin, Search, Trash2 } from 'lucide-react';
import MediaImage from '@/components/MediaImage';
import { DashboardEmpty, DashboardPanel } from './DashboardUI';

function reactionCount(post) { return Object.values(post.reactions || {}).filter(Boolean).length; }
function commentCount(post) { return Number(post.commentsCount || post.comments?.length || 0); }
function shareCount(post) { return Number(post.shares || 0); }
function interactions(post) { return reactionCount(post) + commentCount(post) + shareCount(post); }
function typeOf(post) {
  if (Array.isArray(post.videos) && post.videos.length) return 'video';
  if (post.image || (Array.isArray(post.images) && post.images.length)) return 'photo';
  return 'post';
}
function dateLabel(value) {
  const date = new Date(Number(value) || value || 0);
  return Number.isNaN(date.getTime()) ? 'Date unavailable' : date.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

export default function DashboardContent({ posts, reels, formatCount, onDeletePost, onPinPost }) {
  const [type, setType] = useState('all');
  const [sort, setSort] = useState('recent');
  const [query, setQuery] = useState('');
  const [visibleCount, setVisibleCount] = useState(25);
  const availableTypes = [
    { id: 'all', label: 'All content' },
    { id: 'post', label: 'Text posts' },
    { id: 'photo', label: 'Photos' },
    { id: 'video', label: 'Videos' },
    { id: 'reel', label: 'Reels' },
  ];
  const allEntries = useMemo(() => {
    const postItems = posts.map((post) => ({ kind: typeOf(post), id: String(post.id), post }));
    const reelItems = reels.map((reel) => ({ kind: 'reel', id: String(reel.videoId), reel }));
    let list = [...postItems, ...reelItems];
    if (type !== 'all') list = list.filter((item) => item.kind === type);
    const term = query.trim().toLowerCase();
    if (term) list = list.filter((item) => String(item.post?.text || item.reel?.caption || '').toLowerCase().includes(term));
    list.sort((a, b) => {
      if (sort === 'interactions') return interactions(b.post || {}) - interactions(a.post || {});
      return (Number(b.post?.createdAt || b.reel?.createdAt) || 0) - (Number(a.post?.createdAt || a.reel?.createdAt) || 0);
    });
    return list;
  }, [posts, reels, type, query, sort]);
  useEffect(() => { setVisibleCount(25); }, [type, query, sort]);
  const entries = allEntries.slice(0, visibleCount);

  return (
    <div className="dashboard-sections">
      <DashboardPanel title="My content" description="Published posts and Reels from your account. Manage posts or open each item to see it in context.">
        <div className="dashboard-content-toolbar">
          <label className="dashboard-search">
            <Search size={17} aria-hidden="true" />
            <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search your captions" aria-label="Search your content" />
          </label>
          <label className="dashboard-sort-label">
            <ArrowUpDown size={15} aria-hidden="true" />
            <select value={sort} onChange={(e) => setSort(e.target.value)} aria-label="Sort content">
              <option value="recent">Most recent</option>
              <option value="interactions">Most interactions</option>
            </select>
          </label>
        </div>
        <div className="dashboard-filter-row" role="tablist" aria-label="Filter content type">
          {availableTypes.map((item) => (
            <button key={item.id} type="button" role="tab" aria-selected={type === item.id} className={`dashboard-filter ${type === item.id ? 'is-active' : ''}`} onClick={() => setType(item.id)}>
              {item.label}
            </button>
          ))}
        </div>
        {entries.length === 0 ? (
          <DashboardEmpty title={query || type !== 'all' ? 'No matching content' : 'No published content yet'} detail={query || type !== 'all' ? 'Try a different search or content filter.' : 'Your published posts and Reels will appear here.'} />
        ) : (
          <div className="dashboard-content-table" role="table" aria-label="My published content">
            <div className="dashboard-content-table-head" role="row">
              <span role="columnheader">Content</span><span role="columnheader">Published</span><span role="columnheader">Interactions</span><span role="columnheader">Actions</span>
            </div>
            {entries.map((entry) => {
              const post = entry.post;
              const reel = entry.reel;
              const caption = post?.text || reel?.caption || (entry.kind === 'reel' ? 'Reel' : 'Photo post');
              const thumbnail = post?.image || post?.images?.[0] || reel?.thumbnailUrl || '';
              const published = post?.createdAt || reel?.createdAt;
              const target = post ? `/post/${post.id}` : '/reels';
              const kindLabel = entry.kind === 'reel' ? 'Reel' : entry.kind === 'photo' ? 'Photo post' : entry.kind === 'video' ? 'Video post' : 'Text post';
              return (
                <div className="dashboard-content-table-row" role="row" key={`${entry.kind}:${entry.id}`}>
                  <span className="dashboard-table-content-cell" role="cell">
                    {thumbnail ? <MediaImage src={thumbnail} alt="" fill className="dashboard-content-thumb" /> : <span className="dashboard-content-thumb dashboard-content-thumb-empty">{entry.kind === 'reel' ? <Clapperboard size={18} /> : entry.kind === 'photo' ? <ImageIcon size={18} /> : <MessageCircle size={18} />}</span>}
                    <span className="dashboard-content-main"><strong>{caption}</strong><small>{kindLabel}</small></span>
                  </span>
                  <span className="dashboard-table-date" role="cell">{dateLabel(published)}</span>
                  <span className="dashboard-table-stats" role="cell">
                    {post ? <><b>{formatCount(interactions(post))}</b><small>{formatCount(reactionCount(post))} reactions · {formatCount(commentCount(post))} comments · {formatCount(shareCount(post))} shares</small></> : <small>Content interactions are not tracked for Reels yet.</small>}
                  </span>
                  <span className="dashboard-table-actions" role="cell">
                    <Link href={target} className="dashboard-icon-action" aria-label={post ? 'Open post' : 'Open Reels'} title={post ? 'Open post' : 'Open Reels'}><ExternalLink size={16} /></Link>
                    {post && <button type="button" className="dashboard-icon-action" onClick={() => onPinPost(post.id)} aria-label="Pin this post to your profile" title="Pin to profile"><Pin size={16} /></button>}
                    {post && <button type="button" className="dashboard-icon-action is-danger" onClick={() => onDeletePost(post.id)} aria-label="Delete this post" title="Delete post"><Trash2 size={16} /></button>}
                  </span>
                </div>
              );
            })}
          </div>
        )}
        {visibleCount < allEntries.length && (
          <div className="dashboard-load-more">
            <button type="button" className="dashboard-load-more-button" onClick={() => setVisibleCount((count) => count + 25)}>
              Load more ({formatCount(allEntries.length - visibleCount)} remaining)
            </button>
          </div>
        )}
        <p className="dashboard-footnote">Sorting by interactions uses stored reactions, comments and shares. Views and reach are not currently tracked.</p>
      </DashboardPanel>
    </div>
  );
}
