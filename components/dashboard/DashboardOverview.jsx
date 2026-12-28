'use client';
import Link from 'next/link';
import {
  ArrowRight, BarChart3, Clapperboard, ImagePlus, MessageCircle, Pencil, Store,
} from 'lucide-react';
import Avatar from '@/components/Avatar';
import MediaImage from '@/components/MediaImage';
import { DashboardEmpty, DashboardPanel, InteractionsNote, MetricCard, PublicationChart } from './DashboardUI';

function interactionCount(post) {
  return Object.values(post.reactions || {}).filter(Boolean).length
    + Number(post.commentsCount || post.comments?.length || 0)
    + Number(post.shares || 0);
}

function notificationLabel(item) {
  const actor = item.fromName || item.fromUsername || 'Someone';
  const labels = {
    reaction: 'reacted to your post',
    comment: 'commented on your post',
    reply: 'replied to your comment',
    share: 'shared your post',
    mention: 'mentioned you',
    friend_request: 'sent you a friend request',
    friend_request_accepted: 'accepted your friend request',
    follow: 'followed you',
    post: 'published an update',
  };
  return `${actor} ${labels[item.type] || 'interacted with your account'}`;
}

export default function DashboardOverview({
  metrics, series, posts, notifications, formatCount, timeAgo, onSectionChange, username,
}) {
  const topPosts = [...posts].sort((a, b) => interactionCount(b) - interactionCount(a)).slice(0, 5);
  const recentPosts = [...posts].sort((a, b) => (Number(b.createdAt) || 0) - (Number(a.createdAt) || 0)).slice(0, 5);
  const recentNotifications = [...notifications].sort((a, b) => (Number(b.createdAt) || 0) - (Number(a.createdAt) || 0)).slice(0, 5);

  return (
    <div className="dashboard-sections">
      <div className="dashboard-metric-grid">
        {metrics.map((metric) => <MetricCard key={metric.label} {...metric} />)}
      </div>

      <div className="dashboard-overview-grid">
        <DashboardPanel
          title="Publishing activity"
          description="Posts published during the selected reporting period"
          className="dashboard-chart-panel"
        >
          <PublicationChart series={series} formatCount={formatCount} />
        </DashboardPanel>
        <DashboardPanel title="Quick actions" description="Go straight to a creator task">
          <div className="dashboard-quick-actions">
            <Link href="/post/create" className="dashboard-quick-action"><ImagePlus size={18} /><span>Create post</span><ArrowRight size={15} /></Link>
            <Link href="/reels/create" className="dashboard-quick-action"><Clapperboard size={18} /><span>Create Reel</span><ArrowRight size={15} /></Link>
            <Link href={username ? `/profile/${username}` : '/profile'} className="dashboard-quick-action"><Pencil size={18} /><span>Edit profile</span><ArrowRight size={15} /></Link>
            <Link href="/marketplace/new" className="dashboard-quick-action"><Store size={18} /><span>Create listing</span><ArrowRight size={15} /></Link>
          </div>
        </DashboardPanel>
      </div>

      <InteractionsNote />

      <div className="dashboard-overview-grid">
        <DashboardPanel
          title="Top content"
          description="Posts with the most reactions, comments and shares"
          action={<button type="button" className="dashboard-text-action" onClick={() => onSectionChange('content')}>Manage content <ArrowRight size={14} /></button>}
        >
          {!topPosts.length ? (
            <DashboardEmpty title="No posts to compare yet" detail="When you publish content, its interactions will appear here." />
          ) : (
            <div className="dashboard-content-list">
              {topPosts.map((post) => (
                <Link key={post.id} href={`/post/${post.id}`} className="dashboard-content-item">
                  {post.image
                    ? <MediaImage src={post.image} alt="" fill className="dashboard-content-thumb" />
                    : <span className="dashboard-content-thumb dashboard-content-thumb-empty"><MessageCircle size={18} /></span>}
                  <span className="dashboard-content-main">
                    <strong>{post.text || 'Photo post'}</strong>
                    <small>{timeAgo(post.createdAt)} · {formatCount(interactionCount(post))} interactions</small>
                  </span>
                  <span className="dashboard-content-stats"><b>{formatCount(interactionCount(post))}</b><small>interactions</small></span>
                </Link>
              ))}
            </div>
          )}
        </DashboardPanel>

        <DashboardPanel
          title="Recent content"
          description="Your latest published posts"
          action={<button type="button" className="dashboard-text-action" onClick={() => onSectionChange('content')}>View all <ArrowRight size={14} /></button>}
        >
          {!recentPosts.length ? (
            <DashboardEmpty title="Your content will appear here" detail="Start with a post or a Reel when you are ready." />
          ) : (
            <div className="dashboard-content-list">
              {recentPosts.map((post) => (
                <Link key={post.id} href={`/post/${post.id}`} className="dashboard-content-item">
                  {post.image
                    ? <MediaImage src={post.image} alt="" fill className="dashboard-content-thumb" />
                    : <span className="dashboard-content-thumb dashboard-content-thumb-empty"><MessageCircle size={18} /></span>}
                  <span className="dashboard-content-main">
                    <strong>{post.text || 'Photo post'}</strong>
                    <small>Published {timeAgo(post.createdAt)}</small>
                  </span>
                  <span className="dashboard-content-type">Post</span>
                </Link>
              ))}
            </div>
          )}
        </DashboardPanel>

        <DashboardPanel
          title="Recent notifications"
          description="Recent interactions with your account"
          action={<Link href="/notifications" className="dashboard-text-action">Notifications <ArrowRight size={14} /></Link>}
        >
          {!recentNotifications.length ? (
            <DashboardEmpty title="No recent notifications" detail="New interactions and account updates will show here." />
          ) : (
            <div className="dashboard-activity-list">
              {recentNotifications.map((item) => (
                <div className="dashboard-activity-item" key={item.id}>
                  <span className="dashboard-activity-avatar"><Avatar name={item.fromName || item.fromUsername || 'Merit member'} src={item.fromAvatar} size={34} /></span>
                  <span className="dashboard-activity-copy"><strong>{notificationLabel(item)}</strong><small>{item.text ? `“${item.text}” · ` : ''}{timeAgo(item.createdAt)}</small></span>
                </div>
              ))}
            </div>
          )}
        </DashboardPanel>

        <DashboardPanel title="Understand your numbers" description="What Merit can and cannot measure today">
          <p className="dashboard-help-copy">This overview uses your actual published posts and stored interaction totals. Reach, impressions, historical follower growth and time-stamped interaction trends are not yet collected, so Merit does not estimate them.</p>
          <button type="button" className="dashboard-text-action mt-3" onClick={() => onSectionChange('insights')}>Explore available insights <BarChart3 size={15} /></button>
        </DashboardPanel>
      </div>
    </div>
  );
}
