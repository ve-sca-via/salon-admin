/**
 * Blog.jsx - Admin Blog Post Management
 *
 * The list screen for the SEO blog:
 * - Table of every post including drafts, scheduled and archived
 * - Status / search filters and server-side pagination
 * - Archive (keeps the slug reserved) and restore-to-draft
 *
 * Authoring happens in BlogEditor.jsx (/blog/new, /blog/:postId/edit).
 * Follows the same patterns as Coupons.jsx (Card, Table, Badge, Button, toast).
 */

import { useState } from 'react';
import { Archive, RotateCcw } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import {
  useGetAllBlogPostsQuery,
  useUpdateBlogPostMutation,
  useDeleteBlogPostMutation,
} from '../services/api/blogApi';
import { Card } from '../components/common/Card';
import { PageHeader } from '../components/common/PageHeader';
import { Button } from '../components/common/Button';
import { Select } from '../components/common/FormElements';
import { Table } from '../components/common/Table';
import { StatusBadge } from '../components/common/Badge';
import { Dropdown, DropdownItem, DropdownTrigger } from '../components/common/Dropdown';
import { SearchInput } from '../components/common/SearchInput';
import { blogStatus } from '../utils/blogStatus';
import { toast } from 'react-toastify';
import { useConfirm } from '../hooks/useConfirm';
import { getApiErrorMessage } from '../utils/apiErrorMessage';
import { formatDate } from '../utils/format';
import { listState } from '../utils/listState';

const FRONTEND_URL = import.meta.env.VITE_FRONTEND_URL || 'http://localhost:3000';
const PAGE_SIZE = 25;

const STATUS_OPTIONS = [
  { value: '', label: 'All statuses' },
  { value: 'draft', label: 'Draft' },
  { value: 'published', label: 'Published' },
  { value: 'archived', label: 'Archived' },
];

// =====================================================
// COMPONENT
// =====================================================
const Blog = () => {
  const navigate = useNavigate();

  // ---- Filters / paging ----
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [page, setPage] = useState(1);

  const confirm = useConfirm();
  const { data, tableProps } = listState(useGetAllBlogPostsQuery({
    status: statusFilter || undefined,
    search: search || undefined,
    limit: PAGE_SIZE,
    offset: (page - 1) * PAGE_SIZE,
  }));

  const [updatePost, { isLoading: isRestoring }] = useUpdateBlogPostMutation();
  const [deletePost, { isLoading: isArchiving }] = useDeleteBlogPostMutation();

  const posts = data?.posts || [];
  const total = data?.total ?? posts.length;

  const changeSearch = (text) => {
    setSearch(text);
    setPage(1);
  };

  const isFiltered = Boolean(search || statusFilter);
  const clearFilters = () => {
    setSearch('');
    setStatusFilter('');
    setPage(1);
  };

  const changeStatus = (value) => {
    setStatusFilter(value);
    setPage(1);
  };

  // ---- Archive (soft delete) ----
  const handleArchive = async (post) => {
    const confirmed = await confirm({
      title: 'Archive this post?',
      message:
        post.status === 'published'
          ? `"${post.title}" is live. Archiving removes it from the site and from search results.`
          : `"${post.title}" will be archived. You can restore it as a draft later.`,
      details: ['The slug stays reserved so the URL can never be reused by a different article.'],
      confirmLabel: 'Archive post',
      tone: 'danger',
    });
    if (!confirmed) return;
    try {
      await deletePost({ postId: post.id }).unwrap();
      toast.success('Post archived');
    } catch (error) {
      toast.error(getApiErrorMessage(error, 'Failed to archive post'));
    }
  };

  // ---- Restore ----
  const handleRestore = async (post) => {
    try {
      await updatePost({ postId: post.id, data: { status: 'draft' } }).unwrap();
      toast.success('Post restored as a draft');
    } catch (error) {
      toast.error(getApiErrorMessage(error, 'Failed to restore post'));
    }
  };

  // =====================================================
  // TABLE COLUMNS
  // =====================================================
  const columns = [
    {
      header: 'Title',
      mobile: 'title',
      accessor: 'title',
      cell: (post) => (
        <div className="lg:max-w-md lg:min-w-60 lg:whitespace-normal">
          <Link
            to={`/blog/${post.id}/edit`}
            className="font-medium text-gray-900 hover:text-blue-600 line-clamp-2"
          >
            {post.title}
          </Link>
          <p className="text-xs text-gray-500 mt-0.5 line-clamp-2 break-all">/blog/{post.slug}</p>
        </div>
      ),
    },
    {
      header: 'Status',
      mobile: 'corner',
      accessor: 'status',
      cell: (post) => <StatusBadge status={blogStatus(post)} />,
    },
    {
      header: 'Published',
      accessor: 'published_at',
      cell: (post) => (
        <span className="text-gray-600">{formatDate(post.published_at)}</span>
      ),
    },
    {
      header: 'Focus keyword',
      accessor: 'focus_keyword',
      cell: (post) =>
        post.focus_keyword ? (
          <span className="text-gray-700">{post.focus_keyword}</span>
        ) : (
          <span className="text-amber-800" title="Set a focus keyword on the SEO tab">
            Not set
          </span>
        ),
    },
    {
      header: 'Read time',
      mobile: 'hidden',
      accessor: 'reading_minutes',
      cell: (post) => <span className="text-gray-500">{post.reading_minutes || 1} min</span>,
    },
    {
      header: 'Actions',
      mobile: 'actions',
      accessor: 'actions',
      cell: (post) => (
        <div className="flex items-center gap-2 max-lg:*:min-h-9">
          <Button size="sm" variant="outline" onClick={() => navigate(`/blog/${post.id}/edit`)}>
            Edit
          </Button>

          {blogStatus(post) === 'live' && (
            <a
              href={`${FRONTEND_URL}/blog/${post.slug}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center justify-center max-lg:flex-1 px-3 py-1.5 text-sm font-medium rounded-lg border-2 border-gray-300 text-gray-700 hover:border-gray-400"
            >
              View
            </a>
          )}

          <Dropdown trigger={<DropdownTrigger label={`Actions for ${post.title}`} />}>
            {post.status === 'archived' ? (
              <DropdownItem icon={RotateCcw} label="Restore as draft" disabled={isRestoring} onClick={() => handleRestore(post)} />
            ) : (
              <DropdownItem icon={Archive} label="Archive" variant="error" disabled={isArchiving} onClick={() => handleArchive(post)} />
            )}
          </Dropdown>
        </div>
      ),
    },
  ];

  // =====================================================
  // RENDER
  // =====================================================
  return (
    <div className="space-y-4 lg:space-y-6">
      <PageHeader
        title="Blog"
        subtitle={`Write and publish articles that bring search traffic to Lubist${data ? ` (${total} post${total !== 1 ? 's' : ''})` : ''}.`}
        actions={
          <Button variant="primary" onClick={() => navigate('/blog/new')}>
            + New Post
          </Button>
        }
      />

      {/* Filters */}
      <Card>
        <div className="flex gap-2 sm:gap-3">
          <SearchInput
            label="Search posts"
            placeholder="Title, excerpt or focus keyword"
            value={search}
            onChange={changeSearch}
            className="flex-1"
          />
          <div className="w-32 shrink-0 sm:w-52">
            <Select
              aria-label="Status"
              value={statusFilter}
              onChange={(e) => changeStatus(e.target.value)}
              options={STATUS_OPTIONS}
            />
          </div>
        </div>
      </Card>

      {/* Table */}
      <Card flush>
        <Table
          columns={columns}
          data={posts}
          {...tableProps}
          pagination={{ currentPage: page, pageSize: PAGE_SIZE, totalCount: total }}
          onPageChange={setPage}
          emptyText={isFiltered ? 'No posts match these filters.' : 'No posts yet. Use "+ New Post" to write the first one.'}
          onClearFilters={isFiltered ? clearFilters : undefined}
        />
      </Card>
    </div>
  );
};

export default Blog;
