// Pure, deterministic friend-candidate scoring (no randomness, no I/O).
// Signals use only real data already loaded by callers: following arrays on
// user records, posts, reactions/comments, and friendRequests by target id.
export const REC_ALGO_VERSION = 'friends-v2+posts-v2';
export const REC_TTL_MS = 7 * 86400000;
export const DISMISS_SUPPRESS_MS = 30 * 86400000;

const STOP = new Set(['the','and','for','with','that','this','from','are','was','were','has','have','had','not','but','all','can','will','one','out','use','new','now','get','got','who','how','what','when','your','you','our','its','it','is','a','an','of','in','on','to','at','by','be','as','or','my','me','we','he','she','they','them','his','her','their','today','day','now']);
function topicsOf(text = '') {
  const counts = new Map();
  String(text).toLowerCase().split(/[^\p{L}\p{N}_]+/u).forEach((w) => {
    if (w.length >= 3 && !STOP.has(w) && !/^\d+$/.test(w)) counts.set(w, (counts.get(w) || 0) + 1);
  });
  return [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8).map(([w]) => w);
}
const norm = (n, denom) => Math.min(1, (Number(n) || 0) / denom);

export function scoreFriendCandidates({ me, myId, users = [], posts = [], myFollowing = [], allFriendRequests = {} }) {
  if (!me) return [];
  const myFollowingSet = new Set(myFollowing);
  const myReceived = allFriendRequests?.[myId] || {};
  const byName = new Map(users.map((u) => [String(u.username).toLowerCase(), u]));

  // My demonstrated-interest topics: topics of posts I reacted to or commented on.
  const myTopics = new Set();
  let myInteractions = 0;
  for (const p of posts) {
    const iReacted = Boolean(p.reactions?.[me]);
    const iCommented = (p.comments || []).some((c) => c.username === me);
    if (iReacted || iCommented) {
      myInteractions += (iReacted ? 1 : 0) + (iCommented ? 2 : 0);
      topicsOf(p.text || '').forEach((t) => myTopics.add(t));
    }
  }

  const ranked = [];
  for (const u of users) {
    const name = u.username;
    if (!name || name === me) continue;
    if (myFollowingSet.has(name)) continue; // already following (incl. friends)
    const theirFollowing = Array.isArray(u.following) ? u.following : [];
    if (theirFollowing.includes(me)) continue; // accepted friend (mutual follow)
    const cid = u.id || u.username;
    if (allFriendRequests?.[cid]?.[me]) continue; // outgoing request pending
    if (myReceived?.[name]) continue; // incoming request pending

    const mutual = myFollowing.filter((f) => theirFollowing.includes(f)).length;
    const followerOverlap = users.filter((x) => Array.isArray(x.following) && x.following.includes(me) && x.following.includes(name)).length;

    let interaction = 0;
    const theirTopics = new Set();
    let theirPostCount = 0;
    for (const p of posts) {
      if (p.username !== name) continue;
      theirPostCount += 1;
      topicsOf(p.text || '').forEach((t) => theirTopics.add(t));
      if (p.reactions?.[me]) interaction += 1;
      if ((p.comments || []).some((c) => c.username === me)) interaction += 2;
    }
    const sharedTopics = [...theirTopics].filter((t) => myTopics.has(t)).length;
    const interest = myTopics.size && theirTopics.size ? sharedTopics / Math.max(1, Math.min(myTopics.size, theirTopics.size)) : 0;
    const completeness = (u.avatar ? 0.5 : 0) + (u.bio ? 0.5 : 0);

    const components = {
      mutual: norm(mutual, 5),
      network: norm(followerOverlap, 3),
      interaction: norm(interaction, 5),
      interest: interest,
      completeness,
    };
    const score =
      components.mutual * 0.4 +
      components.network * 0.15 +
      components.interaction * 0.15 +
      components.interest * 0.2 +
      components.completeness * 0.1;
    const reason =
      components.mutual > 0 ? 'mutual_friends' :
      interaction > 0 ? 'shared_interactions' :
      components.network > 0 ? 'network_proximity' :
      interest > 0.2 ? 'shared_interests' :
      theirPostCount > 0 ? 'active_creator' : 'network_proximity';
    ranked.push({ username: name, score, reason, mutual, components });
  }
  // Deterministic: score desc, mutual desc, username asc. Never random.
  ranked.sort((a, b) => (b.score - a.score) || (b.mutual - a.mutual) || a.username.localeCompare(b.username));
  return ranked;
}

// Incremental reconciliation: keep existing snapshot positions for still-
// eligible candidates, then append the best new candidates into free slots.
export function reconcileSnapshot(existingItems = [], ranked = [], limit = 8) {
  const rankedByName = new Map(ranked.map((r) => [r.username, r]));
  const kept = [];
  for (const item of existingItems || []) {
    const name = typeof item === 'string' ? item : item?.username;
    if (name && rankedByName.has(name) && !kept.some((k) => k.username === name)) kept.push(rankedByName.get(name));
  }
  for (const r of ranked) {
    if (kept.length >= limit) break;
    if (!kept.some((k) => k.username === r.username)) kept.push(r);
  }
  return kept.slice(0, limit);
}
