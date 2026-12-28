'use client';
import {
  Activity, BarChart3, Bookmark, Clapperboard, LayoutDashboard, MessageCircle,
  Settings, Users, Wrench,
} from 'lucide-react';
import Avatar from '@/components/Avatar';

export const DASHBOARD_SECTIONS = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'content', label: 'My Content', icon: Clapperboard },
  { id: 'insights', label: 'Insights', icon: BarChart3 },
  { id: 'audience', label: 'Audience', icon: Users },
  { id: 'engagement', label: 'Engagement', icon: MessageCircle },
  { id: 'activity', label: 'Activity', icon: Activity },
  { id: 'saved', label: 'Saved', icon: Bookmark },
  { id: 'tools', label: 'Tools', icon: Wrench },
  { id: 'settings', label: 'Settings', icon: Settings },
];

export function DashboardNavigation({ active, onChange }) {
  return (
    <nav className="dashboard-subnav" aria-label="Professional dashboard">
      <p className="dashboard-subnav-label">Professional dashboard</p>
      {DASHBOARD_SECTIONS.map(({ id, label, icon: Icon }) => (
        <button
          key={id}
          type="button"
          className={`dashboard-subnav-item ${active === id ? 'is-active' : ''}`}
          aria-current={active === id ? 'page' : undefined}
          onClick={() => onChange(id)}
        >
          <Icon size={18} strokeWidth={2} aria-hidden="true" />
          <span>{label}</span>
        </button>
      ))}
    </nav>
  );
}

export function DashboardHeader({ session, range, onRangeChange }) {
  return (
    <header className="dashboard-header">
      <div className="dashboard-heading-group">
        <Avatar name={session?.name || session?.username || 'Creator'} src={session?.avatar} size={52} />
        <div className="min-w-0">
          <p className="dashboard-eyebrow">MERIT · PROFESSIONAL</p>
          <h1 className="dashboard-title">Dashboard</h1>
          <p className="dashboard-subtitle">Welcome back, {(session?.name || session?.username || 'creator').split(' ')[0]}. Here’s your account at a glance.</p>
        </div>
      </div>
      <label className="dashboard-range-label">
        <span>Reporting period</span>
        <select className="dashboard-range-select" value={range} onChange={(e) => onRangeChange(e.target.value)} aria-label="Reporting period">
          <option value="7">Last 7 days</option>
          <option value="28">Last 28 days</option>
          <option value="90">Last 90 days</option>
        </select>
      </label>
    </header>
  );
}

export function DashboardPanel({ title, description, action, children, className = '' }) {
  return (
    <section className={`dashboard-panel ${className}`}>
      {(title || description || action) && (
        <div className="dashboard-panel-head">
          <div className="min-w-0">
            {title && <h2 className="dashboard-panel-title">{title}</h2>}
            {description && <p className="dashboard-panel-description">{description}</p>}
          </div>
          {action || null}
        </div>
      )}
      {children}
    </section>
  );
}

export function MetricCard({ label, value, detail, icon: Icon, tone = 'green' }) {
  return (
    <article className="dashboard-metric-card">
      <span className={`dashboard-metric-icon tone-${tone}`}><Icon size={18} aria-hidden="true" /></span>
      <span className="dashboard-metric-label">{label}</span>
      <strong className="dashboard-metric-value">{value}</strong>
      {detail && <span className="dashboard-metric-detail">{detail}</span>}
    </article>
  );
}

export function DashboardEmpty({ title, detail, action }) {
  return (
    <div className="dashboard-empty">
      <strong>{title}</strong>
      {detail && <p>{detail}</p>}
      {action || null}
    </div>
  );
}

export function PublicationChart({ series, formatCount }) {
  const max = Math.max(1, ...series.map((point) => point.value));
  if (!series.length || series.every((point) => point.value === 0)) {
    return <DashboardEmpty title="No publishing activity in this period" detail="Posts are grouped by their actual creation date. Choose a wider period or publish something new." />;
  }
  return (
    <div className="dashboard-chart" role="img" aria-label="Posts published over the selected reporting period">
      {series.map((point) => (
        <div className="dashboard-chart-column" key={point.key} title={`${point.label}: ${point.value} posts`}>
          <span className="dashboard-chart-value">{point.value ? formatCount(point.value) : ''}</span>
          <span className="dashboard-chart-track"><i style={{ height: `${Math.max(point.value ? 8 : 0, (point.value / max) * 100)}%` }} /></span>
          <span className="dashboard-chart-label">{point.label}</span>
        </div>
      ))}
    </div>
  );
}

export function ContentTypeBadge({ label }) {
  return <span className="dashboard-content-type">{label}</span>;
}

export function InteractionsNote() {
  return (
    <p className="dashboard-data-note">
      Merit currently tracks published content, followers, reactions, comments and shares. Historical reach, impressions, follower-growth history and interaction timestamps are not available yet, so they are not estimated here.
    </p>
  );
}
