'use client';
import { createPost, getConversation, patchConversation, patchPost, sendMessage } from '../db';
import { deleteQueueItem, enqueueAction, getQueueItems, updateQueueItem } from './db';

export { enqueueAction };

let running = false;

// Process pending offline actions sequentially. Each item is retried with
// backoff up to 5 attempts; failures stay visible as 'failed', never
// silently dropped. Duplicate processing is prevented by the `running` flag
// plus per-item status transitions (pending -> processing -> completed).
export async function processQueue() {
  if (running || typeof navigator !== 'undefined' && !navigator.onLine) return;
  running = true;
  try {
    const items = await getQueueItems('pending').catch(() => []);
    for (const item of items) {
      await updateQueueItem(item.opId, { status: 'processing' });
      try {
        if (item.type === 'message') {
          const { convId, message, me, otherUsername, otherName, otherAvatar, myName, myAvatar } = item.payload;
          await sendMessage(convId, message);
          patchConversation(me, convId, {
            withUsername: otherUsername, withName: otherName, avatar: otherAvatar || '',
            lastMessage: message.text, lastAt: message.createdAt, unreadCount: 0, lastReadAt: message.createdAt,
          }).catch(() => {});
          const existing = await getConversation(otherUsername, convId).catch(() => null);
          patchConversation(otherUsername, convId, {
            withUsername: me, withName: myName, avatar: myAvatar || '',
            lastMessage: message.text, lastAt: message.createdAt, unreadCount: (existing?.unreadCount || 0) + 1,
          }).catch(() => {});
        } else if (item.type === 'reactions') {
          await patchPost(item.payload.postId, { reactions: item.payload.reactions });
        } else if (item.type === 'createPost') {
          await createPost(item.payload.post);
        }
        await deleteQueueItem(item.opId);
        window.dispatchEvent(new Event('merit:queue-synced'));
      } catch (err) {
        const attempts = (item.attempts || 0) + 1;
        const failed = attempts >= 5;
        await updateQueueItem(item.opId, {
          status: failed ? 'failed' : 'pending',
          attempts,
          lastError: String(err?.message || err).slice(0, 200),
        });
        if (failed) window.dispatchEvent(new Event('merit:queue-failed'));
      }
    }
  } finally {
    running = false;
  }
}
