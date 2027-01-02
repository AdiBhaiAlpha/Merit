-- Merit on Cloudflare D1.
-- One generic document table mirrors the old Firebase RTDB shapes exactly
-- (see app/api/db/[...path]/route.js):
--   collection = first path segment  (users, posts, messages, ...)
--   parent     = middle path segments joined with '/'
--                (postId for comments, conversationId for messages,
--                 username for conversations/notifications/presence, ...)
--   doc_id     = last path segment
--   data       = the JSON document, verbatim
-- List reads become one indexed SQL query ordered by created_at instead of
-- downloading a whole RTDB node and sorting on the client.
CREATE TABLE IF NOT EXISTS merit_docs (
  collection TEXT NOT NULL,
  parent TEXT NOT NULL DEFAULT '',
  doc_id TEXT NOT NULL,
  data TEXT NOT NULL,
  created_at INTEGER NOT NULL DEFAULT 0,
  updated_at INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (collection, parent, doc_id)
);
CREATE INDEX IF NOT EXISTS idx_docs_coll_parent_created ON merit_docs(collection, parent, created_at);
CREATE INDEX IF NOT EXISTS idx_docs_coll_created ON merit_docs(collection, created_at);
