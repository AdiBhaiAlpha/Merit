# Deshbook Feed Algorithm, Strategy (v2)

দুটি আলাদা feed, দুটি আলাদা algorithm, আর **প্রতি রিফ্রেশে নতুন, অদেখা ও ভাইরাল পোস্ট** সামনে আনার জন্য **Freshness + Impression Cooldown + Refresh Mood** ইঞ্জিন।

- **সব পোস্ট (For You)**, interest + unseen boost + viral velocity + refresh rotation + interleaved discovery।
- **ফলো করা (Following)**, followed authors-দের recency-first, তবে অদেখা পোস্ট আগে দেখায়।

বাস্তবায়ন: `lib/signals.js` (signal + seen history + activity log), `lib/recommender.js` (ranking engine), `lib/preferences.js` (Settings-এর feedMode, exploreRatio, mutedAuthors, showReasons), `app/page.jsx` (feed)।

---

## 1. কেন আগে প্রতি রিফ্রেশে একই পোস্ট #1 থাকত (Root Cause)
- আগের `scoreForYou()` সম্পূর্ণ deterministic ছিল, কোন পোস্ট ইউজার আগে দেখেছেন (`seenPosts`) তার কোনো স্মৃতি ছিল না।
- কোনো `refreshSeed` বা `lastTopIds` anti-repeat guard ছিল না।
- Exploration পোস্টগুলো একদম array-এর **শেষে** জুড়ে দেওয়া হতো, তাই সামনে কখনো নতুন পোস্ট আসত না।

## 2. এখন প্রতি রিফ্রেশে কীভাবে নতুন পোস্ট আসে (v2 Fix)
1. **Seen / Impression History (`seenPosts`)**: প্রতিটি পোস্ট ≥45% visible হলে তা দেখা হিসেবে জমা হয়।
2. **Unseen Boost vs. Fatigue Cooldown**:
   - অদেখা পোস্টে শক্তিশালী **+2.4** (mood-scaled) লিফট।
   - সদ্য দেখা পোস্টে cooldown penalty (−1.5 থেকে −4.2), যা সময়ের সাথে ধীরে ধীরে কমে যাতে ভালো পোস্ট আবার ফিরতে পারে।
3. **Slot #1 Anti-Repeat Guard**: আগের রিফ্রেশের #1 পোস্ট পরের রিফ্রেশে #1 হতে পারবে না (যদি না ইউজার নিজেই এইমাত্র `<3` মিনিট আগে নতুন পোস্ট করে থাকেন)।
4. **Refresh Mood Rotation (4টি ওয়েভ)**:
   - `fresh` (নতুন ও অদেখা)
   - `viral` (ভাইরাল ও জনপ্রিয়)
   - `visual` (ছবি ও গল্প)
   - `discovery` (নতুন আবিষ্কার)
5. **Interleaved Discovery Slots**: অদেখা / ভাইরাল / নতুন ক্রিয়েটরের পোস্টগুলো এখন **#2, #5, #8...** পজিশনে ঢোকানো হয় (Settings → `exploreRatio` দিয়ে কন্ট্রোলযোগ্য)।
6. **Settings Integration**: ইউজার **সেটিংস → ফিড ও অ্যালগরিদম** থেকে `Balanced / Fresh / Viral / Friends` মোড, discovery %, `showReasons`, `seen history reset` এবং শেখা topic রিমুভ/রিসেট করতে পারেন।
7. **Muted Authors**: কোনো author-কে মিউট করলে ফিড থেকে তাৎক্ষণিক বাদ যায় (Settings থেকে আনমিউট করা যায়)।

## 3. Signal তালিকা
| Signal | ওজন / ভূমিকা |
|---|---|
| **Dwell time** | `<800ms` skip (negative), `0.8-3s` mild +, `3-8s` strong +, `>8s` very strong +; একইসাথে `seenPosts`-এ রেকর্ড হয় |
| **Reaction** | love/care 3, like 2, wow/haha 1.6, sad 1.2, angry 0.6 + Activity Log |
| **Comment লেখা** | topics +4, author +4 + Activity Log |
| **Share (Timeline)** | topics +4.5, author +3.5 + Activity Log |
| **Author click** | author +2.5 |
| **Hide** | topic −6, author −5 |
| **Active hours** | ২৪ ঘণ্টার সক্রিয়তা (Account Center-এ চার্ট হিসেবে দৃশ্যমান) |

## 8. Refresh rotation (2026-12-24 fix)
প্রতি refresh-এ একই পোস্ট #1-এ আটকে থাকা বন্ধ করতে: (ক) seen posts-এর উপর শক্তিশালী fatigue penalty (দেখা যত বেশি+সাম্প্রতিক, তত নিচে), (খ) আগের refresh-এর #1/#2/#3-এর উপর repeat penalty + swap guard, একই পোস্ট পরপর দুই refresh-এ #1 থাকতে পারে না, (গ) unseen post-এ বড় boost যাতে refresh-এ নতুন/অদেখা পোস্ট উপরে ওঠে, (ঘ) প্রতি refreshSeed অনুযায়ী seeded jitter (±1.45), একই profile-এও order বদলায়, (ঙ) viral-velocity post-এ mood অনুযায়ী bonus। নিজের সদ্য পোস্ট করা (‹1 মিনিট) শুধু একবার pin থাকে।

## 9. Refresh = FEED ONLY (স্থায়ী নিয়ম)
"Refresh" মানেই feed/content refresh, full site/page reload নয়। উপায়: (ক) Deshbook logo-তে উপরে থাকা অবস্থায় click, (খ) touch pull-down, (গ) mouse drag-down (page top থেকে)। Feed head-এ (নিউজফিড title/subtext/refresh button) আর কোনো refresh UI নেই। Suggested badge শুধু smart-suggested (topic-interest discovery) পোস্টে author-এর নামের নিচে ছোট badge হিসেবে; friend-of-friend ও friend-engaged পোস্ট regular algorithm-এ boost পায় কিন্তু badge পায় না।
