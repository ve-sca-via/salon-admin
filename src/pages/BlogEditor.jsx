/**
 * BlogEditor.jsx - Write / Preview / SEO editor for a blog post
 *
 * Routes: /blog/new  and  /blog/:postId/edit
 *
 * Three tabs, which is what "control over the article" actually means here:
 *   Write   — TipTap body editor (RichTextEditor)
 *   Preview — the post rendered in the real published typography (prose.css)
 *   SEO     — explicit metadata fields with live counters and a SERP preview
 *
 * Drafts autosave; published posts never do — an accidental keystroke must not
 * push a half-finished edit onto a page that is already in search results.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  useGetBlogPostByIdQuery,
  useGetBlogTagsQuery,
  useCreateBlogPostMutation,
  useUpdateBlogPostMutation,
  useUploadBlogImageMutation,
} from '../services/api/blogApi';
import RichTextEditor from '../components/blog/RichTextEditor';
import SerpPreview from '../components/blog/SerpPreview';
import { Card } from '../components/common/Card';
import { Button } from '../components/common/Button';
import { Input, Textarea } from '../components/common/FormElements';
import { StatusBadge } from '../components/common/Badge';
import { blogStatus } from '../utils/blogStatus';
import { isEmptyHtml, readingMinutes, slugify, stripHtml } from '../utils/blogContent';
import { getApiErrorMessage } from '../utils/apiErrorMessage';
import { formatDateTime } from '../utils/format';
import { toast } from 'react-toastify';
import { useConfirm } from '../hooks/useConfirm';
import { useUnsavedChanges } from '../hooks/useUnsavedChanges';
import '../components/blog/prose.css';

// Mirrors the caps in app/schemas/request/blog.py — the API rejects anything
// longer, so the counters and the validation agree.
const META_TITLE_MAX = 70;
const META_DESCRIPTION_MAX = 160;
const EXCERPT_MAX = 500;
const FAQ_QUESTION_MAX = 300;
const FAQ_ANSWER_MAX = 2000;
const FAQS_MAX_ITEMS = 20;
const AUTOSAVE_DELAY_MS = 2500;

const EMPTY_FORM = {
  title: '',
  slug: '',
  excerpt: '',
  content: '',
  cover_image_url: '',
  cover_image_alt: '',
  meta_title: '',
  meta_description: '',
  focus_keyword: '',
  tags: [],
  author_name: '',
  faqs: [],
  status: 'draft',
  published_at: '',
};

// =====================================================
// HELPERS
// =====================================================

/** ISO datetime <-> <input type="datetime-local"> value. */
const isoToLocalInput = (iso) => {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
};
const localInputToIso = (val) => (val ? new Date(val).toISOString() : '');

/** Colour the counter as it approaches the limit the API enforces. */
const counterClass = (length, max) => {
  if (length > max) return 'text-red-600 font-medium';
  if (length > max * 0.9) return 'text-amber-600';
  return 'text-gray-500';
};

const formatClock = (date) =>
  date.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });

// =====================================================
// COMPONENT
// =====================================================
const BlogEditor = () => {
  const { postId } = useParams();
  const navigate = useNavigate();
  const isNew = !postId;

  const { data, isLoading, isError } = useGetBlogPostByIdQuery(postId, { skip: isNew });
  const { data: tagsData } = useGetBlogTagsQuery();
  const [createPost, { isLoading: isCreating }] = useCreateBlogPostMutation();
  const [updatePost, { isLoading: isUpdating }] = useUpdateBlogPostMutation();
  const [uploadImage] = useUploadBlogImageMutation();

  const confirm = useConfirm();
  const [activeTab, setActiveTab] = useState('write');
  const [form, setForm] = useState({ ...EMPTY_FORM });
  const [tagInput, setTagInput] = useState('');
  const [isUploadingCover, setIsUploadingCover] = useState(false);
  const [lastSavedAt, setLastSavedAt] = useState(null);
  const [isAutosaving, setIsAutosaving] = useState(false);
  const coverInputRef = useRef(null);
  const publishAtRef = useRef(null);

  // Snapshot of the last persisted form, used for the dirty check that drives
  // autosave and the leave-page guard.
  const savedSnapshot = useRef(JSON.stringify(EMPTY_FORM));
  // Whether the slug was manually edited — once it is, the title stops driving it.
  const slugTouched = useRef(false);
  // Whether this post has ever been published, which is when a slug change
  // becomes destructive (search engines have the old URL indexed).
  const wasPublished = useRef(false);

  const isSaving = isCreating || isUpdating;
  const post = data?.post;

  // ---- Load an existing post into the form ----
  useEffect(() => {
    if (!post) return;
    const loaded = {
      title: post.title || '',
      slug: post.slug || '',
      excerpt: post.excerpt || '',
      content: post.content || '',
      cover_image_url: post.cover_image_url || '',
      cover_image_alt: post.cover_image_alt || '',
      meta_title: post.meta_title || '',
      meta_description: post.meta_description || '',
      focus_keyword: post.focus_keyword || '',
      tags: post.tags || [],
      author_name: post.author_name || '',
      faqs: post.faqs || [],
      status: post.status || 'draft',
      published_at: isoToLocalInput(post.published_at),
    };
    setForm(loaded);
    savedSnapshot.current = JSON.stringify(loaded);
    slugTouched.current = true; // an existing slug is never regenerated from the title
    wasPublished.current = post.status === 'published';
  }, [post]);

  const isDirty = JSON.stringify(form) !== savedSnapshot.current;

  const updateField = (field, value) => setForm((prev) => ({ ...prev, [field]: value }));

  // Keep the slug in step with the title until the author takes it over.
  const handleTitleChange = (value) => {
    setForm((prev) => ({
      ...prev,
      title: value,
      slug: slugTouched.current ? prev.slug : slugify(value),
    }));
  };

  // ---- Derived display values ----
  const displayStatus = blogStatus({ status: form.status, published_at: localInputToIso(form.published_at) });
  const effectiveReadTime = useMemo(() => readingMinutes(form.content), [form.content]);
  const knownTags = tagsData?.tags || [];
  const tagSuggestions = knownTags.filter((t) => !form.tags.includes(t)).slice(0, 12);

  // =====================================================
  // VALIDATION
  // =====================================================
  /** Blocking problems, keyed to the tab that fixes them. */
  const validate = (targetStatus) => {
    const problems = [];
    if (!form.title.trim()) problems.push('A title is required.');
    if (form.cover_image_url && !form.cover_image_alt.trim()) {
      problems.push('Cover image alt text is required (SEO tab).');
    }
    if (form.meta_title.length > META_TITLE_MAX) problems.push('Meta title is over 70 characters.');
    if (form.meta_description.length > META_DESCRIPTION_MAX) {
      problems.push('Meta description is over 160 characters.');
    }
    if (targetStatus === 'published' && isEmptyHtml(form.content)) {
      problems.push('Cannot publish an empty article.');
    }
    if (form.faqs.length > FAQS_MAX_ITEMS) {
      problems.push(`No more than ${FAQS_MAX_ITEMS} FAQs are allowed.`);
    }
    form.faqs.forEach((faq, index) => {
      const hasQuestion = faq.question.trim().length > 0;
      const hasAnswer = faq.answer.trim().length > 0;
      if (hasQuestion !== hasAnswer) {
        problems.push(`FAQ #${index + 1} is missing its ${hasQuestion ? 'answer' : 'question'}.`);
      }
    });
    return problems;
  };

  /** Non-blocking SEO gaps, surfaced on the SEO tab and before publishing. */
  const seoWarnings = useMemo(() => {
    const warnings = [];
    if (!form.focus_keyword.trim()) warnings.push('No focus keyword set.');
    if (!form.meta_description.trim() && !form.excerpt.trim()) {
      warnings.push('No meta description or excerpt — Google will invent a snippet.');
    }
    if (!form.cover_image_url) warnings.push('No cover image — link previews will be bare.');
    if (form.focus_keyword.trim()) {
      const keyword = form.focus_keyword.trim().toLowerCase();
      if (!form.title.toLowerCase().includes(keyword)) {
        warnings.push('The focus keyword does not appear in the title.');
      }
      if (!stripHtml(form.content).toLowerCase().includes(keyword)) {
        warnings.push('The focus keyword does not appear in the article body.');
      }
    }
    if (!/<a\s/i.test(form.content)) {
      warnings.push('No links in the article — link to /salons or /products so the post passes SEO value on.');
    }
    return warnings;
  }, [form]);

  // =====================================================
  // SAVE
  // =====================================================
  const buildPayload = (targetStatus, publishedAtIso) => {
    const payload = {
      title: form.title.trim(),
      excerpt: form.excerpt.trim(),
      content: form.content,
      cover_image_url: form.cover_image_url.trim(),
      cover_image_alt: form.cover_image_alt.trim(),
      meta_title: form.meta_title.trim(),
      meta_description: form.meta_description.trim(),
      focus_keyword: form.focus_keyword.trim(),
      tags: form.tags,
      author_name: form.author_name.trim(),
      // Rows left fully blank (an added-then-abandoned FAQ) are dropped
      // silently; a half-filled one is caught earlier by validate().
      faqs: form.faqs
        .map((faq) => ({ question: faq.question.trim(), answer: faq.answer.trim() }))
        .filter((faq) => faq.question && faq.answer),
      status: targetStatus,
    };

    // Only send a slug the author actually chose; an empty one lets the backend
    // generate and de-duplicate it.
    const slug = form.slug.trim();
    if (slug) payload.slug = slug;

    if (publishedAtIso) payload.published_at = publishedAtIso;

    return payload;
  };

  /**
   * Persist the form.
   * @param targetStatus  status to save under (defaults to the current one)
   * @param options.silent  autosave — no toast, no navigation
   * @param options.publishedAt  ISO timestamp to set (schedule / publish now)
   */
  const save = useCallback(
    async (targetStatus, { silent = false, publishedAt } = {}) => {
      const status = targetStatus || form.status;
      const problems = validate(status);
      if (problems.length) {
        if (!silent) problems.forEach((p) => toast.error(p));
        return null;
      }

      const publishedAtIso =
        publishedAt !== undefined ? publishedAt : localInputToIso(form.published_at);
      const payload = buildPayload(status, publishedAtIso);

      try {
        let saved;
        if (isNew) {
          const result = await createPost(payload).unwrap();
          saved = result.post;
        } else {
          const result = await updatePost({ postId, data: payload }).unwrap();
          saved = result.post;
        }

        // Adopt whatever the server actually stored — the slug may have been
        // generated or de-duplicated, and published_at defaults to now on publish.
        const persisted = {
          ...form,
          status: saved?.status ?? status,
          slug: saved?.slug ?? form.slug,
          published_at: isoToLocalInput(saved?.published_at) || form.published_at,
        };
        setForm(persisted);
        savedSnapshot.current = JSON.stringify(persisted);
        setLastSavedAt(new Date());
        if (saved?.status === 'published') wasPublished.current = true;

        if (!silent) toast.success(isNew ? 'Post created' : 'Post saved');
        if (isNew && saved?.id) navigate(`/blog/${saved.id}/edit`, { replace: true });

        return saved;
      } catch (error) {
        // A failed autosave still has to be visible, or work is lost silently.
        toast.error(getApiErrorMessage(error, 'Failed to save post'));
        return null;
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [form, isNew, postId, createPost, updatePost, navigate]
  );

  // ---- Autosave (existing drafts only) ----
  const saveRef = useRef(save);
  useEffect(() => {
    saveRef.current = save;
  }, [save]);

  useEffect(() => {
    if (isNew || !isDirty || form.status !== 'draft' || isSaving) return;
    const timer = setTimeout(async () => {
      setIsAutosaving(true);
      await saveRef.current('draft', { silent: true });
      setIsAutosaving(false);
    }, AUTOSAVE_DELAY_MS);
    return () => clearTimeout(timer);
  }, [form, isNew, isDirty, isSaving]);

  useUnsavedChanges(isDirty);

  // =====================================================
  // PUBLISH ACTIONS
  // =====================================================
  const confirmSlugChange = () => {
    // Only destructive once the old URL is out in the world.
    if (!wasPublished.current) return true;
    if (post && form.slug.trim() === post.slug) return true;
    return confirm({
      title: "Change this article's URL?",
      message: 'Search engines have the old URL indexed. It will start returning 404.',
      details: [`Old: /blog/${post?.slug}`, `New: /blog/${form.slug.trim()}`],
      confirmLabel: 'Change URL',
      tone: 'danger',
    });
  };

  const handleSaveDraft = async () => {
    if (!(await confirmSlugChange())) return;
    await save('draft');
  };

  const handleSaveChanges = async () => {
    if (!(await confirmSlugChange())) return;
    await save(form.status);
  };

  const handlePublishNow = async () => {
    // Ask nothing about a post that cannot be published yet.
    const problems = validate('published');
    if (problems.length) {
      problems.forEach((p) => toast.error(p));
      return;
    }
    if (!(await confirmSlugChange())) return;
    const hasGaps = seoWarnings.length > 0;
    const proceed = await confirm({
      title: hasGaps ? 'Publish with SEO gaps?' : 'Publish this post now?',
      message: hasGaps
        ? 'This post will be live on the public site straight away, but these are missing:'
        : `"${form.title.trim()}" will be live on the public site straight away.`,
      details: seoWarnings,
      confirmLabel: hasGaps ? 'Publish anyway' : 'Publish post',
      cancelLabel: hasGaps ? 'Fix SEO first' : 'Cancel',
    });
    if (!proceed) {
      if (hasGaps) setActiveTab('seo');
      return;
    }
    const saved = await save('published', { publishedAt: new Date().toISOString() });
    if (saved) toast.success('Post is live');
  };

  const handleSchedule = async () => {
    if (!form.published_at) {
      toast.error('Pick a date and time to schedule for');
      flushSync(() => setActiveTab('seo'));
      publishAtRef.current?.focus();
      return;
    }
    const when = new Date(form.published_at);
    if (when <= new Date()) {
      toast.error('Scheduled time must be in the future — use Publish now instead');
      return;
    }
    if (!(await confirmSlugChange())) return;
    const saved = await save('published', { publishedAt: when.toISOString() });
    if (saved) toast.success(`Scheduled for ${formatDateTime(when)}`);
  };

  const handleUnpublish = async () => {
    const confirmed = await confirm({
      title: 'Move this post back to draft?',
      message: 'It will disappear from the public site. You can publish it again later.',
      confirmLabel: 'Move to draft',
      tone: 'danger',
    });
    if (!confirmed) return;
    const saved = await save('draft');
    if (saved) toast.info('Post moved to draft');
  };

  // =====================================================
  // COVER IMAGE
  // =====================================================
  const handleCoverSelect = async (e) => {
    const file = (e.target.files || [])[0];
    if (coverInputRef.current) coverInputRef.current.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      toast.error('Please select an image file');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      toast.error('Image exceeds the 5MB size limit');
      return;
    }

    setIsUploadingCover(true);
    try {
      const result = await uploadImage(file).unwrap();
      const url = result?.url;
      if (!url) throw new Error('Upload did not return a URL');
      updateField('cover_image_url', url);
      toast.success('Cover image uploaded — add alt text before saving');
    } catch (error) {
      toast.error(error?.data?.detail || error?.message || 'Failed to upload cover image');
    } finally {
      setIsUploadingCover(false);
    }
  };

  const handleBodyImageUpload = async (file) => {
    const result = await uploadImage(file).unwrap();
    return result?.url;
  };

  // =====================================================
  // TAGS
  // =====================================================
  const addTag = (raw) => {
    const tag = (raw || '').trim().toLowerCase();
    if (!tag) return;
    setForm((prev) => (prev.tags.includes(tag) ? prev : { ...prev, tags: [...prev.tags, tag] }));
    setTagInput('');
  };

  const removeTag = (tag) =>
    setForm((prev) => ({ ...prev, tags: prev.tags.filter((t) => t !== tag) }));

  const handleTagKeyDown = (e) => {
    if (e.key === 'Enter' || e.key === ',') {
      e.preventDefault();
      addTag(tagInput);
    } else if (e.key === 'Backspace' && !tagInput && form.tags.length) {
      removeTag(form.tags[form.tags.length - 1]);
    }
  };

  // =====================================================
  // FAQs
  // =====================================================
  const addFaq = () =>
    setForm((prev) => ({ ...prev, faqs: [...prev.faqs, { question: '', answer: '' }] }));

  const updateFaq = (index, field, value) =>
    setForm((prev) => ({
      ...prev,
      faqs: prev.faqs.map((faq, i) => (i === index ? { ...faq, [field]: value } : faq)),
    }));

  const removeFaq = (index) =>
    setForm((prev) => ({ ...prev, faqs: prev.faqs.filter((_, i) => i !== index) }));

  const moveFaq = (index, direction) =>
    setForm((prev) => {
      const target = index + direction;
      if (target < 0 || target >= prev.faqs.length) return prev;
      const faqs = [...prev.faqs];
      [faqs[index], faqs[target]] = [faqs[target], faqs[index]];
      return { ...prev, faqs };
    });

  // =====================================================
  // EARLY RETURNS
  // =====================================================
  if (!isNew && isLoading) {
    return <div className="py-16 text-center text-gray-500">Loading post…</div>;
  }

  if (!isNew && isError) {
    return (
      <div className="py-16 text-center space-y-4">
        <p className="text-gray-600">This post could not be loaded.</p>
        <Link to="/blog" className="inline-block p-2 text-blue-600 hover:underline">Back to Blog</Link>
      </div>
    );
  }

  // =====================================================
  // RENDER
  // =====================================================
  const TABS = [
    { id: 'write', label: 'Write' },
    { id: 'preview', label: 'Preview' },
    { id: 'seo', label: 'SEO', badge: seoWarnings.length || null },
  ];

  return (
    <div className="space-y-4 max-lg:pb-20 lg:space-y-6">
      {/* ---- Header ---- Stays at the top on desktop. On a phone only its
          buttons stay, in a bar along the bottom. */}
      <div className="flex items-center justify-between gap-3 lg:sticky lg:-top-6 lg:z-20 lg:border-b lg:border-gray-200 lg:bg-[#f5f8fe] lg:py-2">
        <div className="min-w-0 max-w-full">
          <Link
            to="/blog"
            className="inline-flex items-center text-sm text-gray-500 hover:text-gray-700 max-lg:min-h-9"
          >
            ← Back to Blog
          </Link>
          <h1 className="text-xl lg:text-2xl font-bold text-gray-900 max-lg:line-clamp-2 lg:truncate">
            {form.title || (isNew ? 'New post' : 'Untitled post')}
          </h1>
          <div className="mt-1 flex flex-wrap items-center gap-x-3 text-sm">
            <StatusBadge status={displayStatus} />
            <span className="text-gray-500">{effectiveReadTime} min read</span>
            <span className="text-gray-400">
              {isAutosaving
                ? 'Autosaving…'
                : isDirty
                  ? 'Unsaved changes'
                  : lastSavedAt
                    ? `Saved at ${formatClock(lastSavedAt)}`
                    : ''}
            </span>
          </div>
        </div>

        {/* ---- Publish controls ---- */}
        <div className="flex shrink-0 gap-2 max-lg:fixed max-lg:inset-x-0 max-lg:bottom-0 max-lg:z-20 max-lg:border-t max-lg:border-gray-200 max-lg:bg-white max-lg:p-3 max-lg:pb-[calc(0.75rem+env(safe-area-inset-bottom))] max-lg:*:flex-1 max-lg:*:whitespace-nowrap max-lg:*:px-2 max-lg:*:text-sm">
          {form.status === 'draft' ? (
            <>
              <Button variant="outline" onClick={handleSaveDraft} disabled={isSaving}>
                {isSaving ? 'Saving…' : 'Save draft'}
              </Button>
              <Button variant="secondary" onClick={handleSchedule} disabled={isSaving}>
                Schedule
              </Button>
              <Button variant="primary" onClick={handlePublishNow} disabled={isSaving}>
                Publish now
              </Button>
            </>
          ) : (
            <>
              <Button variant="outline" onClick={handleUnpublish} disabled={isSaving}>
                Move to draft
              </Button>
              {displayStatus === 'scheduled' && (
                <Button variant="secondary" onClick={handlePublishNow} disabled={isSaving}>
                  Publish now
                </Button>
              )}
              <Button variant="primary" onClick={handleSaveChanges} disabled={isSaving}>
                {isSaving ? 'Saving…' : 'Update post'}
              </Button>
            </>
          )}
        </div>
      </div>

      {/* ---- Tabs ---- */}
      <div className="border-b border-gray-200">
        <nav className="flex gap-4 lg:gap-6" role="tablist">
          {TABS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={activeTab === tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`pb-3 max-lg:px-2 max-lg:pt-2 text-sm font-medium border-b-2 transition-colors ${
                activeTab === tab.id
                  ? 'border-blue-600 text-blue-600'
                  : 'border-transparent text-gray-500 hover:text-gray-700'
              }`}
            >
              {tab.label}
              {tab.badge ? (
                <span className="ml-2 px-1.5 py-0.5 text-xs rounded-full bg-amber-100 text-amber-700">
                  {tab.badge}
                </span>
              ) : null}
            </button>
          ))}
        </nav>
      </div>

      {/* ================= WRITE ================= */}
      {activeTab === 'write' && (
        <div className="space-y-4">
          <Card>
            <div className="space-y-4">
              <Input
                label="Title"
                value={form.title}
                onChange={(e) => handleTitleChange(e.target.value)}
                placeholder="e.g. How Often Should You Get a Hair Spa?"
              />
              <Textarea
                label="Excerpt"
                rows={2}
                maxLength={EXCERPT_MAX}
                value={form.excerpt}
                onChange={(e) => updateField('excerpt', e.target.value)}
                placeholder="One or two lines shown on the blog index card. Falls back to the opening of the article."
              />
            </div>
          </Card>

          <RichTextEditor
            value={form.content}
            onChange={(html) => updateField('content', html)}
            onUploadImage={handleBodyImageUpload}
            placeholder="Write the article. Use H2 for sections, and link to /salons or /products where it helps the reader."
          />

          <Card title="FAQs">
            <div className="space-y-4">
              <p className="text-sm text-gray-500">
                Shown as a collapsible list at the bottom of the article, and included in the
                page&apos;s search-result rich snippet. Leave empty if this post has none.
              </p>

              {form.faqs.map((faq, index) => (
                <div key={index} className="space-y-3 rounded-lg border border-gray-200 p-3 lg:p-4">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-medium text-gray-400">FAQ #{index + 1}</span>
                    <div className="flex gap-1">
                      <button
                        type="button"
                        onClick={() => moveFaq(index, -1)}
                        disabled={index === 0}
                        aria-label="Move FAQ up"
                        className="rounded border border-gray-300 px-2 py-1 max-lg:min-h-9 max-lg:min-w-9 text-xs text-gray-600 hover:bg-gray-50 disabled:opacity-30"
                      >
                        ↑
                      </button>
                      <button
                        type="button"
                        onClick={() => moveFaq(index, 1)}
                        disabled={index === form.faqs.length - 1}
                        aria-label="Move FAQ down"
                        className="rounded border border-gray-300 px-2 py-1 max-lg:min-h-9 max-lg:min-w-9 text-xs text-gray-600 hover:bg-gray-50 disabled:opacity-30"
                      >
                        ↓
                      </button>
                      <button
                        type="button"
                        onClick={() => removeFaq(index)}
                        aria-label="Remove FAQ"
                        className="rounded border border-red-300 px-2 py-1 max-lg:min-h-9 text-xs text-red-600 hover:bg-red-50"
                      >
                        Remove
                      </button>
                    </div>
                  </div>
                  <Input
                    label="Question"
                    value={faq.question}
                    maxLength={FAQ_QUESTION_MAX}
                    onChange={(e) => updateFaq(index, 'question', e.target.value)}
                    placeholder="e.g. How often should I get a hair spa?"
                  />
                  <Textarea
                    label="Answer"
                    rows={3}
                    value={faq.answer}
                    maxLength={FAQ_ANSWER_MAX}
                    onChange={(e) => updateFaq(index, 'answer', e.target.value)}
                    placeholder="Answer shown when the question is expanded"
                  />
                </div>
              ))}

              <Button
                variant="outline"
                size="sm"
                onClick={addFaq}
                disabled={form.faqs.length >= FAQS_MAX_ITEMS}
              >
                + Add FAQ
              </Button>
            </div>
          </Card>
        </div>
      )}

      {/* ================= PREVIEW ================= */}
      {activeTab === 'preview' && (
        <Card>
          <div className="max-w-3xl mx-auto wrap-anywhere lg:py-4">
            {form.cover_image_url && (
              <img
                src={form.cover_image_url}
                alt={form.cover_image_alt || ''}
                className="w-full rounded-lg mb-4 lg:mb-8 object-cover max-h-96"
              />
            )}

            <h1 className="text-2xl lg:text-4xl leading-tight text-gray-900 font-[Marcellus,Georgia,serif]">
              {form.title || 'Untitled post'}
            </h1>

            <div className="mt-3 mb-5 lg:mb-8 flex flex-wrap items-center gap-3 text-sm text-gray-500">
              {form.author_name && <span>By {form.author_name}</span>}
              <span>{effectiveReadTime} min read</span>
              {form.tags.map((tag) => (
                <span key={tag} className="px-2 py-0.5 bg-gray-100 rounded-full text-xs">
                  {tag}
                </span>
              ))}
            </div>

            {isEmptyHtml(form.content) ? (
              <p className="text-gray-400 italic">Nothing written yet.</p>
            ) : (
              // Author's own draft, rendered locally in the same typography the
              // published page uses. The stored copy is sanitised server-side
              // before it is ever served to the public.
              <div className="blog-prose" dangerouslySetInnerHTML={{ __html: form.content }} />
            )}

            {form.faqs.some((faq) => faq.question.trim() && faq.answer.trim()) && (
              <div className="mt-10">
                <h2 className="text-2xl text-gray-900 font-[Marcellus,Georgia,serif]">
                  Frequently asked questions
                </h2>
                <div className="mt-4 divide-y divide-gray-200 border-y border-gray-200">
                  {form.faqs
                    .filter((faq) => faq.question.trim() && faq.answer.trim())
                    .map((faq, index) => (
                      <details key={index} className="group py-4">
                        <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-medium text-gray-900">
                          {faq.question}
                          <span className="shrink-0 text-gray-400 group-open:rotate-45">+</span>
                        </summary>
                        <p className="mt-3 text-sm leading-relaxed text-gray-600">{faq.answer}</p>
                      </details>
                    ))}
                </div>
              </div>
            )}
          </div>
        </Card>
      )}

      {/* ================= SEO ================= */}
      {activeTab === 'seo' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 lg:gap-6">
          {/* --- Left: fields --- */}
          <div className="min-w-0 lg:col-span-2 space-y-4 lg:space-y-6">
            <Card title="Search appearance">
              <div className="space-y-4">
                <div>
                  <Input
                    label="Meta title"
                    value={form.meta_title}
                    maxLength={META_TITLE_MAX}
                    onChange={(e) => updateField('meta_title', e.target.value)}
                    placeholder={form.title || 'Falls back to the post title'}
                  />
                  <p className={`mt-1 text-xs ${counterClass(form.meta_title.length, META_TITLE_MAX)}`}>
                    {form.meta_title.length}/{META_TITLE_MAX} characters · left empty, the post title is used
                  </p>
                </div>

                <div>
                  <Textarea
                    label="Meta description"
                    rows={3}
                    value={form.meta_description}
                    maxLength={META_DESCRIPTION_MAX}
                    onChange={(e) => updateField('meta_description', e.target.value)}
                    placeholder={form.excerpt || 'Falls back to the excerpt'}
                  />
                  <p className={`mt-1 text-xs ${counterClass(form.meta_description.length, META_DESCRIPTION_MAX)}`}>
                    {form.meta_description.length}/{META_DESCRIPTION_MAX} characters · left empty, the excerpt is used
                  </p>
                </div>

                <Input
                  label="Focus keyword"
                  value={form.focus_keyword}
                  onChange={(e) => updateField('focus_keyword', e.target.value)}
                  placeholder="e.g. hair spa in delhi"
                />
              </div>
            </Card>

            <Card title="URL">
              <div className="space-y-2">
                <Input
                  label="Slug"
                  value={form.slug}
                  onChange={(e) => {
                    slugTouched.current = true;
                    updateField('slug', e.target.value);
                  }}
                  placeholder={slugify(form.title) || 'generated-from-the-title'}
                />
                <p className="text-xs text-gray-500 break-all">
                  /blog/{form.slug || slugify(form.title) || 'generated-from-the-title'}
                </p>
                {wasPublished.current && post && form.slug.trim() !== post.slug && (
                  <p className="text-xs text-red-600">
                    This post is already published as <strong>/blog/{post.slug}</strong>. Changing the
                    slug breaks every link search engines have indexed.
                  </p>
                )}
              </div>
            </Card>

            <Card title="Cover image">
              <div className="space-y-3">
                {form.cover_image_url ? (
                  <img
                    src={form.cover_image_url}
                    alt={form.cover_image_alt || 'Cover preview'}
                    className="w-full max-h-56 object-cover rounded-lg border border-gray-200"
                  />
                ) : (
                  <div className="h-32 flex items-center justify-center rounded-lg border-2 border-dashed border-gray-300 text-sm text-gray-500">
                    No cover image
                  </div>
                )}

                <div className="flex gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={isUploadingCover}
                    onClick={() => coverInputRef.current?.click()}
                  >
                    {isUploadingCover ? 'Uploading…' : form.cover_image_url ? 'Replace image' : 'Upload image'}
                  </Button>
                  {form.cover_image_url && (
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => {
                        updateField('cover_image_url', '');
                        updateField('cover_image_alt', '');
                      }}
                    >
                      Remove
                    </Button>
                  )}
                </div>

                <input
                  ref={coverInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleCoverSelect}
                  className="hidden"
                  data-testid="blog-cover-input"
                />

                {form.cover_image_url && (
                  <div>
                    <Input
                      label="Cover image alt text *"
                      value={form.cover_image_alt}
                      onChange={(e) => updateField('cover_image_alt', e.target.value)}
                      placeholder="Describe the image, e.g. Woman receiving a hair spa treatment"
                      error={!form.cover_image_alt.trim() ? 'Required when a cover image is set' : ''}
                    />
                  </div>
                )}
              </div>
            </Card>

            <Card title="Tags & byline">
              <div className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Tags</label>
                  <div className="flex flex-wrap gap-2 mb-2">
                    {form.tags.map((tag) => (
                      <span
                        key={tag}
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-sm rounded-full bg-blue-100 text-blue-800"
                      >
                        {tag}
                        <button
                          type="button"
                          onClick={() => removeTag(tag)}
                          aria-label={`Remove tag ${tag}`}
                          className="max-lg:h-8 max-lg:w-8 max-lg:-my-1 max-lg:-mr-2 hover:text-blue-950"
                        >
                          ×
                        </button>
                      </span>
                    ))}
                  </div>
                  <input
                    value={tagInput}
                    onChange={(e) => setTagInput(e.target.value)}
                    onKeyDown={handleTagKeyDown}
                    onBlur={() => addTag(tagInput)}
                    placeholder="Type a tag and press Enter"
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                  {tagSuggestions.length > 0 && (
                    <div className="mt-2 flex flex-wrap gap-2">
                      <span className="text-xs text-gray-500 self-center">Existing:</span>
                      {tagSuggestions.map((tag) => (
                        <button
                          key={tag}
                          type="button"
                          onClick={() => addTag(tag)}
                          className="px-2 py-0.5 max-lg:min-h-8 max-lg:px-3 text-xs rounded-full border border-gray-300 text-gray-600 hover:bg-gray-100"
                        >
                          + {tag}
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                <Input
                  label="Author byline"
                  value={form.author_name}
                  onChange={(e) => updateField('author_name', e.target.value)}
                  placeholder="e.g. Team Lubist"
                />
              </div>
            </Card>

            <Card title="Publish date">
              <div className="space-y-2">
                <Input
                  ref={publishAtRef}
                  type="datetime-local"
                  label="Publish at"
                  value={form.published_at}
                  onChange={(e) => updateField('published_at', e.target.value)}
                />
                <p className="text-xs text-gray-500">
                  A future date schedules the post — it stays hidden until then, with no further
                  action needed. Leave empty and &ldquo;Publish now&rdquo; sets it to the current time.
                </p>
              </div>
            </Card>
          </div>

          {/* --- Right: preview + checks --- */}
          <div className="space-y-4 lg:space-y-6">
            <SerpPreview
              title={form.title}
              metaTitle={form.meta_title}
              excerpt={form.excerpt}
              metaDescription={form.meta_description}
              slug={form.slug || slugify(form.title)}
            />

            <Card title="SEO checks">
              {seoWarnings.length === 0 ? (
                <p className="text-sm text-green-700">Everything checks out.</p>
              ) : (
                <ul aria-label="SEO issues" className="space-y-2 text-sm text-amber-700">
                  {seoWarnings.map((warning) => (
                    <li key={warning} className="flex gap-2">
                      <span aria-hidden="true">⚠</span>
                      <span>{warning}</span>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          </div>
        </div>
      )}
    </div>
  );
};

export default BlogEditor;
