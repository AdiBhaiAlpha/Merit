import { notFound } from 'next/navigation';

// Development-only typography QA preview (404 in production / static export).
export const metadata = { title: 'Typography preview (dev)' };

const BN1 = 'বাংলাদেশের মানুষের জন্য একটি আধুনিক সামাজিক যোগাযোগমাধ্যম।';
const BN2 = 'আজকের খবর, বন্ধুদের পোস্ট এবং নতুন আপডেট।';
const BN_CONJUNCT = 'ক্ষুদ্র, জ্ঞ, শ্র, ত্র, দ্ধ, ঙ্ক, ষ্ট, ক্ত, হ্ম, র্য, র্শ';
const BN3 = 'আমি বাংলায় কথা বলি।';
const MIXED = 'Merit-এ আজকের latest updates দেখুন।';
const EN_LONG =
  'A good social feed is mostly invisible: names at a glance, posts that read like conversation, and metadata that never competes with the words themselves. Merit-এ সেই ভারসাম্যই লক্ষ্য — English and Bengali in one calm rhythm.';
const BN_LONG =
  'বাংলাদেশের মানুষের জন্য একটি আধুনিক সামাজিক যোগাযোগমাধ্যম। আজকের খবর, বন্ধুদের পোস্ট এবং নতুন আপডেট — সবকিছু এক জায়গায়, সুন্দর ও সহজে পড়া যায় এমনভাবে। ক্ষুদ্র জ্ঞ শ্র ত্র দ্ধ ঙ্ক ষ্ট ক্ত হ্ম র্য র্শ — প্রতিটি যুক্তাক্ষর ঠিকভাবে বসেছে কিনা এই অনুচ্ছেদে পরীক্ষা করা যাবে।';

function Row({ label, children }) {
  return (
    <section style={{ borderTop: '1px solid var(--line)', padding: '14px 0' }}>
      <p className="messages-list-caption" style={{ margin: '0 0 8px' }}>{label}</p>
      {children}
    </section>
  );
}

export default function TypographyPreview() {
  if (process.env.NODE_ENV !== 'development') notFound();
  return (
    <main className="single-col">
      <h1 className="page-title">Typography preview</h1>
      <p className="page-sub">SF Pro (Latin, native on Apple) · BenSenHandwriting (Bengali, local /fonts) · dev only</p>

      <Row label="Display / page headings — 22px 700 lh1.25 ls−.015em (Latin only)">
        <h1 className="page-title">Notifications</h1>
        <h2 className="section-title" style={{ margin: 0 }}>Section heading · 17px 700</h2>
        <h3 style={{ margin: '6px 0 0', fontSize: 16, fontWeight: 600 }}>Card heading · 16px 600</h3>
        <h2 style={{ margin: '10px 0 0', fontSize: 24, fontWeight: 700, lineHeight: 1.3 }}>{BN1}</h2>
      </Row>

      <Row label="Feed post — author 15px/600 lh1.3 · body 15px lh1.55 · meta 12.5px">
        <article className="post-card">
          <div className="post-author">Rahim Uddin · রহিম উদ্দিন</div>
          <small style={{ color: 'var(--ink3)', fontSize: 12.5 }}>@rahim · 2 h · Public</small>
          <p className="post-text" style={{ marginTop: 8 }}>{BN_LONG}</p>
          <p className="post-text" style={{ marginTop: 8 }}>{EN_LONG}</p>
          <p className="post-text" style={{ marginTop: 8 }}>{MIXED}</p>
          <button type="button" className="action-btn" style={{ maxWidth: 220, marginTop: 6 }}>Like · 1,248</button>
        </article>
      </Row>

      <Row label="Bengali QA strings (exact)">
        <p className="post-text">{BN1}</p>
        <p className="post-text">{BN2}</p>
        <p className="post-text" style={{ fontSize: 18 }}>{BN_CONJUNCT}</p>
        <p className="post-text" style={{ fontSize: 12 }}>{BN_CONJUNCT}</p>
        <p className="post-text">{BN3}</p>
        <p className="post-text">{MIXED}</p>
        <p className="post-text">Merit-এ আপনার নতুন notification এসেছে।</p>
      </Row>

      <Row label="Comment — author 13.5px/600 · body 14px lh1.5 · shared 14.5px">
        <div className="comment-bubble">
          <div className="comment-author">Fatema আক্তার</div>
          <p className="comment-text">{BN2} ধন্যবাদ!</p>
        </div>
        <p className="shared-text" style={{ marginTop: 8 }}>{EN_LONG}</p>
      </Row>

      <Row label="Chat — 15px lh1.55">
        <div className="chat-msg theirs" style={{ marginTop: 0 }}>{BN3} আজ latest updates দেখেছ?</div>
        <div className="chat-msg mine">হ্যাঁ, Merit-এ notification পেয়েছি।</div>
      </Row>

      <Row label="Buttons / tabs / nav labels">
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button type="button" className="primary-btn">Post</button>
          <button type="button" className="primary-btn">পোস্ট করুন</button>
          <button type="button" className="chip-btn">Following</button>
          <button type="button" className="chip-btn">বন্ধুরা</button>
          <button type="button" className="follow-btn">Follow</button>
        </div>
        <div className="feed-tabs" style={{ marginTop: 10, marginBottom: 0 }}>
          <button type="button" className="feed-tab is-active">All posts</button>
          <button type="button" className="feed-tab">সব পোস্ট</button>
        </div>
      </Row>

      <Row label="Forms — 15px lh1.4 · labels/meta 13px · placeholders">
        <label className="field-label">
          Display name · প্রদর্শন নাম
          <input className="field-input" placeholder="Type in English or বাংলায়…" defaultValue="" />
        </label>
        <p className="form-error" role="alert" style={{ marginTop: 10 }}>Something went wrong · কিছু ভুল হয়েছে।</p>
        <p className="form-ok" role="status" style={{ marginTop: 8 }}>Saved · সংরক্ষিত হয়েছে।</p>
      </Row>

      <Row label="Notification / metadata / numbers / timestamps">
        <div className="notif-row">
          <div>
            <b style={{ fontSize: 14, fontWeight: 600 }}>Arif commented: “{BN2}”</b>
            <div style={{ fontSize: 12.5, color: 'var(--ink3)' }}>12,483 reactions · ৩৪ মন্তব্য · 2h ago</div>
          </div>
        </div>
        <p style={{ fontSize: 12.5, color: 'var(--ink3)', fontVariantNumeric: 'tabular-nums' }}>0123456789 · ০১২৩৪৫৬৭৮৯ · 09:41 · ২ ঘণ্টা আগে</p>
      </Row>

      <Row label="Long/unbroken strings (wrap safety)">
        <p className="post-text">https://merit.asf.run/very/long/path/that/must/not/overflow/the/feed/column-at-all-এবং-লম্বা-বাংলা-শব্দাংশ-যা-থামে-না</p>
        <p className="post-text">@aVeryLongMixedUsernameবাংলায়মেশানোনামwithoutspaces1234567890</p>
      </Row>
    </main>
  );
}
