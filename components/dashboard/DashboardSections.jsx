'use client';
import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  Activity, ArrowRight, BarChart3, Bookmark, Clapperboard, ExternalLink,
  MessageCircle, Settings, Users, Wrench,
} from 'lucide-react';
import Avatar from '@/components/Avatar';
import MediaImage from '@/components/MediaImage';
import { DashboardEmpty, DashboardPanel, InteractionsNote, MetricCard } from './DashboardUI';

const countReactions = (post) => Object.values(post.reactions || {}).filter(Boolean).length;
const countComments = (post) => Number(post.commentsCount || post.comments?.length || 0);
const countShares = (post) => Number(post.shares || 0);
const countInteractions = (post) => countReactions(post) + countComments(post) + countShares(post);

function noticeText(item) {
  const actor = item.fromName || item.fromUsername || 'Someone';
  const verbs = {
    reaction: 'reacted to your post', comment: 'commented on your post', reply: 'replied to your comment',
    share: 'shared your post', mention: 'mentioned you', friend_request: 'sent you a friend request',
    friend_request_accepted: 'accepted your friend request', follow: 'followed you', post: 'published an update',
  };
  return `${actor} ${verbs[item.type] || 'interacted with your account'}`;
}

export function DashboardInsights({ posts, reels, metrics, formatCount, onOpenContent }) {
  const ranked = [...posts].sort((a, b) => countInteractions(b) - countInteractions(a)).slice(0, 8);
  const max = Math.max(1, ...ranked.map(countInteractions));
  const postTypes = [
    { label: 'Text posts', count: posts.filter((p) => !p.image && !(p.images || []).length && !(p.videos || []).length).length },
    { label: 'Photo posts', count: posts.filter((p) => p.image || (p.images || []).length).length },
    { label: 'Video posts', count: posts.filter((p) => (p.videos || []).length).length },
    { label: 'Reels', count: reels.length },
  ];
  return (
    <div className="dashboard-sections">
      <InteractionsNote />
      <div className="dashboard-metric-grid dashboard-metric-grid-three">
        {metrics.map((metric) => <MetricCard key={metric.label} {...metric} />)}
      </div>
      <div className="dashboard-overview-grid">
        <DashboardPanel title="Interactions by post" description="Lifetime interactions on posts published in the selected period">
          {!ranked.length ? <DashboardEmpty title="Not enough data yet" detail="Publish posts to compare their reactions, comments and shares." /> : (
            <div className="dashboard-ranking-list">
              {ranked.map((post) => {
                const value = countInteractions(post);
                return (
                  <button type="button" key={post.id} className="dashboard-ranking-row" onClick={() => onOpenContent(`/post/${post.id}`)}>
                    <span className="dashboard-ranking-title">{post.text || 'Photo post'}</span>
                    <span className="dashboard-ranking-track"><i style={{ width: `${Math.max(3, (value / max) * 100)}%` }} /></span>
                    <b>{formatCount(value)}</b>
                  </button>
                );
              })}
            </div>
          )}
        </DashboardPanel>
        <DashboardPanel title="Content mix" description="Published content by format in the selected period">
          {!postTypes.some((item) => item.count) ? <DashboardEmpty title="No content in this period" detail="Published posts and Reels will be summarized here." /> : (
            <div className="dashboard-type-list">
              {postTypes.map((item) => {
                const total = postTypes.reduce((sum, x) => sum + x.count, 0);
                return (
                  <div className="dashboard-type-row" key={item.label}>
                    <span>{item.label}</span><span className="dashboard-type-track"><i style={{ width: `${total ? (item.count / total) * 100 : 0}%` }} /></span><b>{formatCount(item.count)}</b>
                  </div>
                );
              })}
            </div>
          )}
        </DashboardPanel>
      </div>
      <DashboardPanel title="Metric definitions" description="Merit only reports values supported by existing records.">
        <ul className="dashboard-definition-list">
          <li><b>Interactions</b> — stored reactions + comment counts + shares.</li>
          <li><b>Published content</b> — post/Reel creation timestamps in the selected period.</li>
          <li><b>Followers</b> — current user records whose following list contains your username.</li>
        </ul>
        <p className="dashboard-footnote">Reach, impressions, post views, audience demographics, historical follower growth and interaction timestamps are not collected, so they are not shown or estimated.</p>
      </DashboardPanel>
    </div>
  );
}

export function DashboardAudience({ followers, formatCount }) {
  const [query, setQuery] = useState('');
  const [visibleCount, setVisibleCount] = useState(30);
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return [...followers]
      .filter((user) => !q || `${user.name || ''} ${user.username || ''}`.toLowerCase().includes(q))
      .sort((a, b) => String(a.name || a.username).localeCompare(String(b.name || b.username)));
  }, [followers, query]);
  useEffect(() => { setVisibleCount(30); }, [query]);
  const visibleFollowers = filtered.slice(0, visibleCount);
  return (
    <div className="dashboard-sections">
      <div className="dashboard-metric-grid dashboard-metric-grid-three">
        <MetricCard label="Current followers" value={formatCount(followers.length)} detail="Current relationship total" icon={Users} />
        <MetricCard label="Follower growth" value="Not tracked" detail="Historical follow timestamps are unavailable" icon={Activity} tone="blue" />
        <MetricCard label="Audience demographics" value="Not tracked" detail="Merit does not collect demographic analytics" icon={BarChart3} tone="purple" />
      </div>
      <DashboardPanel title="Your followers" description="People who currently follow your profile. Friendships and following are separate relationships.">
        <label className="dashboard-search dashboard-audience-search">
          <Users size={17} aria-hidden="true" />
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search followers" aria-label="Search followers" />
        </label>
        {!filtered.length ? (
          <DashboardEmpty title={query ? 'No matching followers' : 'No followers yet'} detail={query ? 'Try another name or username.' : 'Your current audience will appear here when people follow your profile.'} />
        ) : (
          <div className="dashboard-audience-grid">
            {visibleFollowers.map((user) => (
              <Link key={user.id || user.username} href={`/profile/${user.username}`} className="dashboard-audience-person">
                <Avatar name={user.name || user.username} src={user.avatar} size={44} />
                <span className="dashboard-audience-name"><b>{user.name || user.username}</b><small>@{user.username}</small></span>
                <ExternalLink size={15} aria-hidden="true" />
              </Link>
            ))}
          </div>
        )}
        {visibleCount < filtered.length && (
          <div className="dashboard-load-more">
            <button type="button" className="dashboard-load-more-button" onClick={() => setVisibleCount((count) => count + 30)}>
              Load more followers ({formatCount(filtered.length - visibleFollowers.length)} remaining)
            </button>
          </div>
        )}
      </DashboardPanel>
    </div>
  );
}

export function DashboardEngagement({ notifications, timeAgo, formatCount }) {
  const [filter, setFilter] = useState('all');
  const filters = [
    { id: 'all', label: 'All activity' },
    { id: 'reaction', label: 'Reactions' },
    { id: 'comment', label: 'Comments' },
    { id: 'share', label: 'Shares' },
    { id: 'follow', label: 'Follows & requests' },
  ];
  const filtered = [...notifications]
    .filter((item) => filter === 'all' || (filter === 'follow' ? /follow|friend/.test(item.type || '') : item.type === filter || (filter === 'comment' && item.type === 'reply')))
    .sort((a, b) => (Number(b.createdAt) || 0) - (Number(a.createdAt) || 0));
  const unread = notifications.filter((item) => !item.read).length;
  return (
    <div className="dashboard-sections">
      <div className="dashboard-metric-grid dashboard-metric-grid-three">
        <MetricCard label="Notifications" value={formatCount(notifications.length)} detail="Stored notifications for this account" icon={MessageCircle} />
        <MetricCard label="Unread" value={formatCount(unread)} detail="Based on notification read state" icon={Activity} tone="blue" />
        <MetricCard label="Response actions" value="Not tracked" detail="Reply-time analytics are not collected" icon={BarChart3} tone="purple" />
      </div>
      <DashboardPanel title="Engagement activity" description="Incoming reactions, comments, shares and relationship notifications stored by Merit.">
        <div className="dashboard-filter-row" role="tablist" aria-label="Filter engagement">
          {filters.map((item) => <button key={item.id} type="button" role="tab" aria-selected={filter === item.id} className={`dashboard-filter ${filter === item.id ? 'is-active' : ''}`} onClick={() => setFilter(item.id)}>{item.label}</button>)}
        </div>
        {!filtered.length ? <DashboardEmpty title="No activity in this filter" detail="Interactions will appear here when Merit records them." /> : (
          <div className="dashboard-activity-list">
            {filtered.map((item) => (
              <Link key={item.id} href={item.postId ? `/post/${item.postId}` : item.fromUsername ? `/profile/${item.fromUsername}` : '/notifications'} className="dashboard-activity-item dashboard-activity-link">
                <span className="dashboard-activity-avatar"><Avatar name={item.fromName || item.fromUsername || 'Merit member'} src={item.fromAvatar} size={38} /></span>
                <span className="dashboard-activity-copy"><strong>{noticeText(item)}</strong><small>{item.text ? `“${item.text}” · ` : ''}{item.createdAt ? timeAgo(item.createdAt) : 'Recently'}</small></span>
                {!item.read && <i className="dashboard-unread-dot" aria-label="Unread" />}
              </Link>
            ))}
          </div>
        )}
      </DashboardPanel>
    </div>
  );
}

export function DashboardActivity({ entries, notifications, timeAgo }) {
  const localEntries = [...entries].sort((a, b) => (Number(b.ts) || 0) - (Number(a.ts) || 0));
  const recentNotifications = [...notifications].sort((a, b) => (Number(b.createdAt) || 0) - (Number(a.createdAt) || 0)).slice(0, 20);
  return (
    <div className="dashboard-sections dashboard-overview-grid">
      <DashboardPanel title="Your activity on this device" description="Actions from this browser’s local activity log; it is not a cross-device audit history.">
        {!localEntries.length ? <DashboardEmpty title="No local activity recorded" detail="Reactions, comments and shares made on this device may appear here." /> : (
          <div className="dashboard-activity-list">
            {localEntries.slice(0, 40).map((item) => (
              <Link key={item.id} href={item.postId ? `/post/${item.postId}` : '/'} className="dashboard-activity-item dashboard-activity-link">
                <span className="dashboard-activity-icon"><Activity size={17} /></span>
                <span className="dashboard-activity-copy"><strong>{item.type === 'reaction' ? 'You reacted to a post' : item.type === 'comment' ? 'You commented on a post' : item.type === 'share' ? 'You shared a post' : `You interacted with a post`}</strong><small>{item.text ? `${item.text} · ` : ''}{timeAgo(item.ts)}</small></span>
              </Link>
            ))}
          </div>
        )}
      </DashboardPanel>
      <DashboardPanel title="Account notifications" description="Incoming activity recorded for your account.">
        {!recentNotifications.length ? <DashboardEmpty title="No account notifications" detail="New interactions will appear here." /> : (
          <div className="dashboard-activity-list">
            {recentNotifications.map((item) => (
              <Link key={item.id} href={item.postId ? `/post/${item.postId}` : item.fromUsername ? `/profile/${item.fromUsername}` : '/notifications'} className="dashboard-activity-item dashboard-activity-link">
                <span className="dashboard-activity-avatar"><Avatar name={item.fromName || item.fromUsername || 'Merit member'} src={item.fromAvatar} size={34} /></span>
                <span className="dashboard-activity-copy"><strong>{noticeText(item)}</strong><small>{item.createdAt ? timeAgo(item.createdAt) : 'Recently'}</small></span>
              </Link>
            ))}
          </div>
        )}
      </DashboardPanel>
    </div>
  );
}

export function DashboardSaved({ posts, reels, formatCount, timeAgo }) {
  const savedEntries = [
    ...posts.map((post) => ({ id: String(post.id), kind: 'post', item: post })),
    ...reels.map((reel) => ({ id: String(reel.videoId), kind: 'reel', item: reel })),
  ];
  return (
    <div className="dashboard-sections">
      <DashboardPanel title="Saved content" description="Posts and Reels you saved on this device.">
        {!savedEntries.length ? <DashboardEmpty title="Nothing saved yet" detail="Use the bookmark action on a post or Reel to keep it here." /> : (
          <div className="dashboard-content-list">
            {savedEntries.map(({ id, kind, item }) => (
              <Link key={`${kind}:${id}`} href={kind === 'post' ? `/post/${id}` : '/reels'} className="dashboard-content-item">
                {(item.image || item.images?.[0] || item.thumbnailUrl)
                  ? <MediaImage src={item.image || item.images?.[0] || item.thumbnailUrl} alt="" fill className="dashboard-content-thumb" />
                  : <span className="dashboard-content-thumb dashboard-content-thumb-empty">{kind === 'reel' ? <Clapperboard size={18} /> : <Bookmark size={18} />}</span>}
                <span className="dashboard-content-main"><strong>{item.text || item.caption || (kind === 'reel' ? 'Saved Reel' : 'Saved post')}</strong><small>{kind === 'reel' ? 'Reel' : item.authorName || 'Post'} · {timeAgo(item.createdAt)}</small></span>
                <span className="dashboard-content-type">{kind === 'reel' ? 'Reel' : `${formatCount(countInteractions(item))} interactions`}</span>
              </Link>
            ))}
          </div>
        )}
      </DashboardPanel>
    </div>
  );
}

export function DashboardTools({ username }) {
  const tools = [
    { href: '/post/create', label: 'Create a post', description: 'Share an update, photo or video.', icon: MessageCircle },
    { href: '/reels/create', label: 'Create a Reel', description: 'Trim a clip and publish a short video.', icon: Clapperboard },
    { href: username ? `/profile/${username}` : '/profile', label: 'Edit your profile', description: 'Update your public profile details.', icon: Users },
    { href: '/marketplace/new', label: 'Create a listing', description: 'Publish a Marketplace listing.', icon: Wrench },
    { href: '/settings', label: 'Account settings', description: 'Manage privacy, notifications and preferences.', icon: Settings },
  ];
  return (
    <div className="dashboard-sections">
      <DashboardPanel title="Creator tools" description="Shortcuts to tools currently available in Merit.">
        <div className="dashboard-tools-grid">
          {tools.map(({ href, label, description, icon: Icon }) => (
            <Link key={href} href={href} className="dashboard-tool-card"><span><Icon size={19} /></span><b>{label}</b><small>{description}</small><ArrowRight size={15} className="dashboard-tool-arrow" /></Link>
          ))}
        </div>
      </DashboardPanel>
    </div>
  );
}

export function DashboardSettings() {
  return (
    <div className="dashboard-sections">
      <DashboardPanel title="Dashboard settings" description="Dashboard-specific preferences are not yet stored separately. Manage supported account options in Merit Settings.">
        <Link href="/settings" className="dashboard-primary-link"><Settings size={16} /> Open account, privacy and notification settings <ArrowRight size={15} /></Link>
      </DashboardPanel>
      <DashboardPanel title="Data availability" description="Merit does not currently collect reach, impressions, audience demographics or historical follower changes. These settings cannot enable analytics that are not recorded." />
    </div>
  );
}
