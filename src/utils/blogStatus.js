/**
 * Display status for a blog post.
 *
 * There is no `scheduled` status in the database — a scheduled post is a
 * published one with a future `published_at`, which every public read filters
 * on (`status='published' AND published_at <= now()`). The distinction exists
 * only for display, so it is derived here rather than stored.
 *
 * Shared by the blog list and the editor header.
 */
export const blogStatus = (post) => {
  if (!post || post.status === 'draft') return 'draft';
  if (post.status === 'archived') return 'archived';
  return post.published_at && new Date(post.published_at) > new Date() ? 'scheduled' : 'live';
};
