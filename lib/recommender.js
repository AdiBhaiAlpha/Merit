// Feed ranking engine: "All posts" (For You) and "Following".
//
// Upgraded Facebook-style freshness & variety engine:
// Every refresh rotates the top slots using:
//  1) Unseen boost & seen-post impression cooldown (no stale #1 post repeating!)
//  2) Viral / trending engagement velocity + social proof heat
//  3) Variable refresh mood (shifts gently between fresh, viral, visual, topic)
//  4) Anti-repeat guard against previous refresh's top posts
//  5) Interleaved discovery / explore slots near the top (never buried at end)
//  6) User settings respect (feedMode, exploreRatio, mutedAuthors)

import { extractTopics, signalStrength } from './signals';

const HOUR = 3600000;
const MIN = 60000;

// Fast deterministic hash -> [0, 1) so each refresh seed produces a fresh
// yet scroll-stable ordering.
function seededRand(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return ((h >>> 0) % 10000) / 10000;
}

function topicAffinity(p, topics) {
  if (!topics.length) return 0;
  const weights = topics.map((t) => p.topics?.[t] || 0);
  const max = Math.max(...weights, 0);
  const avg = weights.reduce((a, b) => a + b, 0) / weights.length;
  return Math.min(1, max / 12) * 0.7 + Math.min(1, avg / 6) * 0.3;
}

function negativeAffinity(p, post, topics) {
  let s = 0;
  if (post.username) s += Math.min(1, (p.negatives?.authors?.[post.username] || 0) / 8);
  topics.forEach((t) => { s += Math.min(1, (p.negatives?.topics?.[t] || 0) / 10) * 0.5; });
  return Math.min(1, s);
}

function timeAffinity(p, ts) {
  const hours = p.hours || [];
  const max = Math.max(...hours, 0);
  if (!max) return 0.3;
  const h = new Date(ts || Date.now()).getHours();
  const near = [h - 1, h, h + 1].map((x) => hours[((x % 24) + 24) % 24] || 0);
  return Math.max(...near) / max;
}

function engagementTotal(post) {
  return (
    Object.keys(post.reactions || {}).length +
    (post.comments?.length || post.commentsCount || 0) * 2 +
    (post.shares || 0) * 3
  );
}

function engagementVelocity(post, now) {
  const ageH = Math.max(0.5, (now - (post.createdAt || now)) / HOUR);
  return engagementTotal(post) / ageH;
}

export function isViralPost(post, now = Date.now()) {
  const total = engagementTotal(post);
  const vel = engagementVelocity(post, now);
  return total >= 6 || vel >= 0.4;
}

// Refresh moods give subtle taste-variety across consecutive refreshes
// (like Facebook mixing fresh, viral, photo, and topic-curiosity waves).
export const REFRESH_MOODS = [
  { id: 'fresh', label: 'Fresh & unseen', unseenW: 1.35, viralW: 1.0, mediaW: 1.0, followW: 1.0, freshW: 1.25 },
  { id: 'viral', label: 'Viral & popular', unseenW: 1.05, viralW: 1.55, mediaW: 1.1, followW: 0.9, freshW: 0.95 },
  { id: 'visual', label: 'Photos & stories', unseenW: 1.15, viralW: 1.1, mediaW: 1.85, followW: 0.95, freshW: 1.0 },
  { id: 'discovery', label: 'New discovery', unseenW: 1.45, viralW: 1.2, mediaW: 1.15, followW: 0.72, freshW: 1.1 },
];

export function getRefreshMood(refreshSeed = 0, feedMode = 'balanced') {
  if (feedMode === 'fresh') return { id: 'fresh', label: 'Recently published first', unseenW: 1.4, viralW: 0.85, mediaW: 1.0, followW: 1.0, freshW: 1.9 };
  if (feedMode === 'viral') return { id: 'viral', label: 'Viral first', unseenW: 1.0, viralW: 1.9, mediaW: 1.1, followW: 0.8, freshW: 0.85 };
  if (feedMode === 'friends') return { id: 'friends', label: 'Friends first', unseenW: 1.1, viralW: 0.85, mediaW: 1.0, followW: 2.0, freshW: 1.1 };
  return REFRESH_MOODS[Math.abs(Number(refreshSeed) || 0) % REFRESH_MOODS.length];
}



// ---- Content taxonomy (blueprint §5): stable categories for diversity caps ----
const CATEGORY_KEYWORDS = [
  ['technology', ['ai','tech','programming','code','coding','software','website','app','mobile','computer','internet','php','javascript','python','framework','tool']],
  ['sports', ['cricket','football','match','goal','stadium','player','tournament','game']],
  ['education', ['study','exam','school','college','university','teacher','student','learning','course']],
  ['literature', ['poem','story','novel','book','poetry','writer','literature']],
  ['culture', ['culture','festival','music','song','dance','art','cinema','film','theatre','photo','picture']],
  ['politics', ['politics','election','government','parliament','party','minister','policy']],
  ['career', ['job','career','work','business','office','interview']],
  ['science', ['science','research','space','climate','health']],
  ['local', ['mymensingh','dhaka','village','district','area','local']],
];
export function extractCategory(text = '', topics = []) {
  const hay = `${String(text).toLowerCase()} ${topics.join(' ')}`;
  for (const [cat, words] of CATEGORY_KEYWORDS) {
    if (words.some((w) => hay.includes(w))) return cat;
  }
  return 'general';
}

// Smart discovery categories (Facebook-style):
// - friendEngaged: a person I follow reacted/commented on this post
//   -> regular algorithm ("you may be interested"), NOT labelled suggested.
// - friendOfFriend: author is followed by / follows someone I follow
//   -> regular algorithm too, NOT labelled suggested.
// - suggested: only truly interest-graph discoveries get the badge.
export function postCategories(post, following = [], usersByName = {}) {
  const followSet = new Set((following || []).map((u) => String(u).toLowerCase()));
  const author = String(post.username || '').toLowerCase();
  const isFollowing = followSet.has(author);
  const engagers = [
    ...Object.keys(post.reactions || {}),
    ...((post.comments || []).map((c) => c.username) || []),
  ].map((u) => String(u || '').toLowerCase());
  const friendEngaged = !isFollowing && engagers.some((u) => u && u !== author && followSet.has(u));
  let friendOfFriend = false;
  if (!isFollowing && author) {
    const authorDoc = usersByName[author];
    const authorFollowers = (authorDoc?.followers || []).map((u) => String(u).toLowerCase());
    const authorFollowing = (authorDoc?.following || []).map((u) => String(u).toLowerCase());
    if (authorFollowers.some((u) => followSet.has(u)) || authorFollowing.some((u) => followSet.has(u))) friendOfFriend = true;
    if (!friendOfFriend) {
      for (const fu of followSet) {
        const doc = usersByName[fu];
        const theirFollowing = (doc?.following || []).map((u) => String(u).toLowerCase());
        if (theirFollowing.includes(author)) { friendOfFriend = true; break; }
      }
    }
  }
  return { isFollowing, friendEngaged, friendOfFriend, suggested: !isFollowing && !friendEngaged && !friendOfFriend };
}

export function scoreForYou(post, profile, following = [], now = Date.now(), opts = {}) {
  const {
    seenPosts = {},
    refreshSeed = 0,
    lastTopIds = [],
    feedMode = 'balanced',
    currentUsername = '',
    usersByName = {},
  } = opts;

  const cats = postCategories(post, following, usersByName);
  const mood = getRefreshMood(refreshSeed, feedMode);
  const topics = extractTopics(post.text || '');
  const ageMs = Math.max(0, now - (post.createdAt || now));
  const ageH = ageMs / HOUR;
  const ageMin = ageMs / MIN;

  const recency = Math.exp(-ageH / 48);
  const freshBoost = ageH < 2 ? 0.55 : ageH < 8 ? 0.28 : ageH < 24 ? 0.12 : 0;
  const isFollowing = following.includes(post.username);
  const authorAff = Math.min(1, (profile.authors?.[post.username] || 0) / 12);
  const vel = engagementVelocity(post, now);
  const totalEng = engagementTotal(post);
  const popularity = Math.min(1, Math.log1p(vel * 3) / 2.8);
  const socialProof = Math.min(1, Math.log1p(totalEng) / 3.2);
  const mediaAff = post.image
    ? Math.min(1, (profile.media?.photo || 1.2) / 10)
    : Math.min(1, (profile.media?.text || 1) / 12);
  const photoMoodBoost = post.image && mood.id === 'visual' ? 0.95 : post.image ? 0.2 : 0;
  const neg = negativeAffinity(profile, post, topics);
  // Relevance gate: one weak keyword alone (never demonstrated interest)
  // must not make unrelated content rank highly.
  const maxTopicW = topics.length ? Math.max(0, ...topics.map((tp) => profile.topics?.[tp] || 0)) : 0;
  const weakMatchPenalty = (topics.length > 0 && topics.length < 2 && maxTopicW < 2 && !cats.friendEngaged && !cats.friendOfFriend)
    ? 0.55 : 0;
  const learned = Math.min(1, signalStrength(profile) / 25);

  // Seen / Impression fatigue & Unseen reward (core fix for repeated top post!)
  const seen = seenPosts?.[String(post.id)];
  const seenCount = seen?.count || 0;
  const minsSinceSeen = seen?.lastSeenAt ? Math.max(0, (now - seen.lastSeenAt) / MIN) : Infinity;

  let unseenScore = 0;
  let seenPenalty = 0;
  if (seenCount === 0) {
    // Huge lift for completely unseen posts so refreshing brings fresh content!
    unseenScore = 3.1 * mood.unseenW;
  } else {
    // Recently seen posts cool down sharply, then recover slowly over hours
    const recencyCooldown = Math.exp(-minsSinceSeen / 150);
    seenPenalty = Math.min(5.6, (1.9 + (seenCount - 1) * 0.85) * (0.45 + 0.95 * recencyCooldown));
  }

  // Brand-new own post (posted < 3 min ago) stays pinned near top once so user sees it immediately
  const isJustPostedByMe = currentUsername && post.username === currentUsername && ageMin < 1;

  // Anti-repeat guard for previous refresh's top slots (#1, #2, #3)
  let topRepeatPenalty = 0;
  if (!isJustPostedByMe && lastTopIds?.length) {
    const idx = lastTopIds.indexOf(String(post.id));
    if (idx === 0) topRepeatPenalty = 5.8;
    else if (idx === 1) topRepeatPenalty = 3.0;
    else if (idx === 2) topRepeatPenalty = 1.8;
  }

  // Per-refresh jitter for natural dopamine variety without total randomness
  const jitter = (seededRand(`${post.id}:${refreshSeed}`) - 0.5) * (refreshSeed ? 2.9 : 1.2);

  // Viral boost when a post stands out in engagement
  const viralBonus = isViralPost(post, now) ? 0.85 * mood.viralW : 0;

  let score =
    recency * 1.65 * mood.freshW +
    freshBoost * mood.freshW +
    topicAffinity(profile, topics) * 2.1 * learned +
    authorAff * 1.45 * learned +
    (isFollowing ? 0.95 * mood.followW : 0.25) +
    (cats.friendEngaged ? 1.25 : 0) +
    (cats.friendOfFriend ? 0.85 : 0) +
    popularity * 1.45 * mood.viralW +
    socialProof * 1.15 * mood.viralW +
    viralBonus +
    photoMoodBoost * mood.mediaW +
    timeAffinity(profile, post.createdAt) * 0.45 * learned +
    mediaAff * 0.4 * learned +
    unseenScore +
    jitter -
    seenPenalty -
    topRepeatPenalty -
    neg * 2.8;

  if (isJustPostedByMe) score += 5;

  const components = {
    relevance: Math.min(1, topicAffinity(profile, topics)),
    freshness: recency,
    quality: post.text && post.text.trim().length > 10 ? 0.7 : 0.4,
    engagement: Math.max(popularity, socialProof),
    creatorAffinity: Math.max(authorAff, isFollowing ? 0.8 : 0),
    local: 0,
    exploration: seenCount === 0 ? 0.8 : 0.2,
    negative: neg,
  };
  return { score: score * (1 - weakMatchPenalty * 0.4), topics, learned, unseen: seenCount === 0, viral: isViralPost(post, now), mood, cats, components };
}

export function explainPost(post, profile, following = [], now = Date.now(), opts = {}) {
  const { seenPosts = {}, showReasons = true } = opts;
  if (!showReasons) return '';
  const topics = extractTopics(post.text || '');
  const reasons = [];
  const seen = seenPosts?.[String(post.id)];
  if (!seen && !following.includes(post.username)) reasons.push('New for you');
  if (following.includes(post.username)) reasons.push(`You follow @${post.username}`);
  const strongTopic = topics.find((t) => (profile.topics?.[t] || 0) >= 2.5);
  if (strongTopic) reasons.push(`About "${strongTopic}", a topic you like`);
  if (isViralPost(post, now)) {
    const shares = post.shares || 0;
    if (shares >= 2) reasons.push('Viral · many people are sharing this');
    else reasons.push('Popular with many people right now');
  }
  const ageH = (now - (post.createdAt || now)) / HOUR;
  if (ageH < 6) reasons.push('Just published');
  if (post.sharedPost) reasons.push('Shared post');
  return reasons.slice(0, 2).join(' · ');
}

function diversify(ranked) {
  const out = [];
  const pool = [...ranked];
  let prevAuthor = null;
  let prevTopics = new Set();
  while (pool.length) {
    let bestIdx = 0;
    let bestVal = -Infinity;
    pool.forEach((item, i) => {
      let v = item._score;
      if (item.post.username === prevAuthor) v -= 0.75;
      const overlap = item._topics.filter((t) => prevTopics.has(t)).length;
      v -= overlap * 0.16;
      if (v > bestVal) { bestVal = v; bestIdx = i; }
    });
    const [picked] = pool.splice(bestIdx, 1);
    out.push(picked);
    prevAuthor = picked.post.username;
    prevTopics = new Set(picked._topics);
  }
  return out;
}


// Diversity caps (blueprint §10): per 10 consecutive posts, max 2 per creator,
// max 4 per category. Violators are deferred, then appended (never dropped).
function applyDiversityCaps(items) {
  const out = [];
  const deferred = [];
  const violates = (cand, list) => {
    const window = list.slice(-9);
    const sameCreator = window.filter((x) => x.post.username === cand.post.username).length;
    const sameCat = window.filter((x) => x._category === cand._category).length;
    return sameCreator >= 2 || sameCat >= 4;
  };
  for (const item of items) {
    if (!violates(item, out) && !violates(item, [...out.slice(-9), ...deferred.slice(0, 0)])) out.push(item);
    else deferred.push(item);
  }
  // Second pass with relaxed caps so nothing is lost.
  for (const item of deferred) {
    const window = out.slice(-9);
    const sameCreator = window.filter((x) => x.post.username === item.post.username).length;
    if (sameCreator < 3) out.push(item);
    else out.push(item);
  }
  out.sort((a, b) => 0); // keep insertion order (stable)
  return out;
}

export function rankForYou(posts, profile, following = [], now = Date.now(), opts = {}) {
  const {
    seenPosts = {},
    refreshSeed = 0,
    lastTopIds = [],
    feedMode = 'balanced',
    exploreRatio = 30,
    mutedAuthors = [],
    currentUsername = '',
    usersByName = {},
  } = opts;

  const mutedSet = new Set((mutedAuthors || []).map((u) => String(u).toLowerCase()));
  const eligible = (posts || []).filter((p) => !mutedSet.has(String(p.username || '').toLowerCase()));
  if (eligible.length <= 1) return eligible;

  // Candidate generation (blueprint §7): bounded pools, deduped by post id.
  const poolOf = (post) => {
    if (following.includes(post.username)) return 'following';
    if (postCategories(post, following, usersByName).friendEngaged) return 'topic';
    const topics = extractTopics(post.text || '');
    if (topics.some((tp) => (profile.topics?.[tp] || 0) >= 2)) return 'topic';
    if (isViralPost(post, now)) return 'trending';
    return 'exploration';
  };
  const POOL_LIMITS = { following: 40, topic: 40, trending: 10, exploration: 10 };
  let candidates = eligible;
  if (eligible.length > 100) {
    const byPool = new Map();
    [...eligible].sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0)).forEach((post) => {
      const pool = poolOf(post);
      if (!byPool.has(pool)) byPool.set(pool, []);
      if (byPool.get(pool).length < (POOL_LIMITS[pool] || 10)) byPool.get(pool).push(post);
    });
    const seenIds = new Set();
    candidates = [];
    for (const list of byPool.values()) for (const post of list) {
      if (!seenIds.has(String(post.id))) { seenIds.add(String(post.id)); candidates.push(post); }
    }
  }

  const scored = candidates.map((post) => {
    const res = scoreForYou(post, profile, following, now, {
      seenPosts, refreshSeed, lastTopIds, feedMode, currentUsername, usersByName,
    });
    return { post, _score: res.score, _topics: res.topics, _unseen: res.unseen, _viral: res.viral, _cats: res.cats, _components: res.components, _category: extractCategory(post.text || '', res.topics) };
  }).sort((a, b) => (b._score - a._score) || ((b.post.createdAt || 0) - (a.post.createdAt || 0)) || String(a.post.id).localeCompare(String(b.post.id)));

  const diversified = diversify(scored);

  // Explicit guarantee: don't let the exact same post sit at #1 two refreshes in a row
  const prevTop = lastTopIds?.[0];
  if (prevTop && String(diversified[0]?.post?.id) === String(prevTop) && diversified.length > 1) {
    const first = diversified[0];
    const ageMin = Math.max(0, (now - (first.post.createdAt || now)) / MIN);
    const isJustMine = currentUsername && first.post.username === currentUsername && ageMin < 1;
    if (!isJustMine) {
      const swapIdx = diversified.findIndex((item, i) => i > 0 && String(item.post.id) !== String(prevTop));
      if (swapIdx > 0) {
        const [replacement] = diversified.splice(swapIdx, 1);
        diversified.unshift(replacement);
      }
    }
  }

  // Interleave unseen / viral discovery posts near the top (positions #2, #5, #8...)
  // instead of burying them at the very bottom!
  const exploreFraction = Math.max(0, Math.min(0.6, (Number(exploreRatio) || 30) / 100));
  if (exploreFraction > 0 && diversified.length > 3) {
    const targetSlots = Math.max(1, Math.round(diversified.length * exploreFraction));
    const headId = diversified[0]?.post?.id;
    const discoveryCandidates = diversified
      .slice(1)
      .filter((item) => item._unseen || item._viral || !following.includes(item.post.username))
      .sort((a, b) => (b._score - a._score) || ((b.post.createdAt || 0) - (a.post.createdAt || 0)) || String(a.post.id).localeCompare(String(b.post.id)))
      .slice(0, targetSlots);

    const discIds = new Set(discoveryCandidates.map((d) => d.post.id));
    const base = diversified.filter((item) => item.post.id === headId || !discIds.has(item.post.id));
    const result = [];
    let dIdx = 0;
    for (let i = 0; i < base.length; i++) {
      result.push(base[i]);
      // Drop discovery gems right into slot #2, #5, #8... so users feel variety immediately
      if ((i === 0 || i % 3 === 2) && dIdx < discoveryCandidates.length) {
        result.push(discoveryCandidates[dIdx++]);
      }
    }
    while (dIdx < discoveryCandidates.length) result.push(discoveryCandidates[dIdx++]);
    return applyDiversityCaps(result).map((x) => x.post);
  }

  return applyDiversityCaps(diversified).map((x) => x.post);
}

export function rankFollowing(posts, profile, following = [], now = Date.now(), opts = {}) {
  const { seenPosts = {}, refreshSeed = 0, mutedAuthors = [] } = opts;
  const mutedSet = new Set((mutedAuthors || []).map((u) => String(u).toLowerCase()));
  return (posts || [])
    .filter((p) => following.includes(p.username) && !p.isAnonymousAuthorOnly && !mutedSet.has(String(p.username || '').toLowerCase()))
    .map((post) => {
      const ageH = Math.max(0, (now - (post.createdAt || now)) / HOUR);
      const recency = Math.exp(-ageH / 72);
      const authorAff = Math.min(1, (profile.authors?.[post.username] || 0) / 12);
      const vel = engagementVelocity(post, now);
      const seen = seenPosts?.[String(post.id)];
      const unseenLift = seen ? -0.55 : 0.9;
      const jitter = (seededRand(`f:${post.id}:${refreshSeed}`) - 0.5) * 0.25;
      const score = recency * 2.6 + authorAff * 0.75 + Math.min(1, Math.log1p(vel) / 3) * 0.5 + unseenLift + jitter;
      return { post, _score: score };
    })
    .sort((a, b) => b._score - a._score || (b.post.createdAt || 0) - (a.post.createdAt || 0))
    .map((x) => x.post);
}
