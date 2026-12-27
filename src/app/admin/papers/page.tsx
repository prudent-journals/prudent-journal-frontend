'use client';

import { useEffect, useState, useCallback } from 'react';
import Link from 'next/link';
import { Search, FileText, ChevronLeft, ChevronRight, Trash2 } from 'lucide-react';
import { papersApi, usersApi } from '@/lib/api';
import { Paper, PaperStatus, User as UserType } from '@/types';
import { getStatusColor, getStatusLabel, formatDate, getErrorMessage } from '@/lib/utils';
import BulkBar, { BulkButton, BulkFailures, BulkSelect, SelectBox } from '@/components/admin/BulkBar';
import { confirmBulk, useBulk } from '@/lib/use-bulk';
import toast from 'react-hot-toast';

const STATUSES: PaperStatus[] = [
  'submitted', 'under_review', 'reviewed', 'revision_requested',
  'resubmitted', 'accepted', 'rejected', 'published'
];

// "published" is deliberately excluded here - it requires a typeset PDF and
// creates the public Publication record, so it's reachable only through the
// dedicated Publish control on the paper detail page, never this quick
// status dropdown. The backend rejects it through this path too.
const EDITABLE_STATUSES = STATUSES.filter(s => s !== 'published');

// A revision request also needs minor or major and has its own form on the
// paper page, so it cannot be applied in bulk.
const BULK_STATUSES = EDITABLE_STATUSES.filter(s => s !== 'revision_requested');

const PAGE_SIZE = 50;

export default function AdminPapersPage() {
  const [papers, setPapers] = useState<Paper[]>([]);
  const [reviewers, setReviewers] = useState<UserType[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('');
  const [pageNo, setPageNo] = useState(1);

  const fetchPapers = useCallback(async () => {
    setLoading(true);
    try {
      const { data } = await papersApi.adminAll({ search: search || undefined, status: statusFilter || undefined, page: pageNo, size: PAGE_SIZE });
      // Clearing out the last page leaves nothing on it, so step back one.
      if (!data.length && pageNo > 1) { setPageNo(pageNo - 1); return; }
      setPapers(data);
    } finally { setLoading(false); }
  }, [search, statusFilter, pageNo]);

  useEffect(() => {
    fetchPapers();
    usersApi.adminList({ role: 'reviewer', size: 100 })
      .then(r => setReviewers(r.data.items)).catch(() => {});
  }, [fetchPapers]);

  const assignReviewer = async (paperId: number, reviewerId: number) => {
    try {
      await papersApi.assignReviewer(paperId, reviewerId);
      toast.success('Reviewer assigned');
      fetchPapers();
    } catch (err) { toast.error(getErrorMessage(err)); }
  };

  const updateStatus = async (paperId: number, status: PaperStatus) => {
    try {
      await papersApi.adminUpdate(paperId, { status });
      toast.success('Status updated');
      fetchPapers();
    } catch { toast.error('Update failed'); }
  };

  const bulk = useBulk(papers.map(p => p.id), fetchPapers);
  const chosen = papers.filter(p => bulk.isSelected(p.id));

  const remove = async (paper: Paper) => {
    if (!window.confirm(`Delete "${paper.title}"?\n\nIts reviews and reviewer assignments go with it. This cannot be undone, and the author is not notified.`)) return;
    try {
      await papersApi.remove(paper.id);
      toast.success('Submission deleted');
      fetchPapers();
    } catch (err) { toast.error(getErrorMessage(err)); }
  };

  const bulkDelete = () => {
    if (!confirmBulk(`Delete ${bulk.count} submission(s)?`, chosen.map(p => p.title),
      'Their reviews and reviewer assignments go with them. This cannot be undone. Published papers are skipped.')) return;
    bulk.run(ids => papersApi.bulk(ids, 'delete'), 'deleted');
  };

  const bulkStatus = (status: string) => {
    let rejection_reason: string | undefined;
    if (status === 'rejected') {
      const reason = window.prompt(`Reject ${bulk.count} submission(s)? Each author is emailed this reason along with their reviews.`);
      if (reason === null) return;
      rejection_reason = reason.trim() || undefined;
    } else if (!confirmBulk(`Set ${bulk.count} submission(s) to ${getStatusLabel(status as PaperStatus)}?`, chosen.map(p => p.title),
      status === 'accepted' ? 'Each author is emailed that their paper was accepted.' : 'Published papers are skipped.')) return;
    bulk.run(ids => papersApi.bulk(ids, 'set_status', { status, rejection_reason }), 'updated');
  };

  const bulkAssign = (reviewerId: string) => {
    const name = reviewers.find(r => r.id === Number(reviewerId))?.full_name;
    if (!confirmBulk(`Assign ${name} to ${bulk.count} submission(s)?`, chosen.map(p => p.title),
      'They are emailed about each one.')) return;
    bulk.run(ids => papersApi.bulk(ids, 'assign_reviewer', { reviewer_id: Number(reviewerId) }), 'assigned');
  };

  return (
    <div className="p-8 max-w-7xl mx-auto">
      <div className="mb-6">
        <h1 className="font-serif text-3xl text-navy-900 mb-1">Submissions</h1>
        <p className="text-navy-500 text-sm font-sans">Manage all paper submissions and review assignments.</p>
      </div>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row gap-3 mb-6">
        <div className="relative flex-1 max-w-sm">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-navy-400" />
          <input
            type="text"
            placeholder="Search papers..."
            value={search}
            onChange={e => { setSearch(e.target.value); setPageNo(1); }}
            className="input-base pl-10"
          />
        </div>
        <select
          value={statusFilter}
          onChange={e => { setStatusFilter(e.target.value); setPageNo(1); }}
          className="input-base w-auto"
        >
          <option value="">All Statuses</option>
          {STATUSES.map(s => <option key={s} value={s}>{getStatusLabel(s)}</option>)}
        </select>
      </div>

      <BulkFailures bulk={bulk} />

      {/* Table */}
      <div className="card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[960px]">
            <thead className="bg-parchment-50 border-b border-parchment-200">
              <tr>
                <th className="pl-3 py-1 w-12">
                  <SelectBox label="Select all" checked={bulk.allSelected} onChange={bulk.toggleAll} />
                </th>
                <th className="text-left px-3 py-3 text-xs font-semibold text-navy-500 uppercase tracking-wider">Paper</th>
                <th className="text-left px-4 py-3 text-xs font-semibold text-navy-500 uppercase tracking-wider">Author</th>
                <th className="text-left px-4 py-3 text-xs font-semibold text-navy-500 uppercase tracking-wider">Type</th>
                <th className="text-left px-4 py-3 text-xs font-semibold text-navy-500 uppercase tracking-wider">Status</th>
                <th className="text-left px-4 py-3 text-xs font-semibold text-navy-500 uppercase tracking-wider">Reviewer</th>
                <th className="text-left px-4 py-3 text-xs font-semibold text-navy-500 uppercase tracking-wider">Submitted</th>
                <th className="px-4 py-3" />
              </tr>
            </thead>
            <tbody className="divide-y divide-parchment-100">
              {loading ? (
                Array.from({ length: 5 }).map((_, i) => (
                  <tr key={i} className="animate-pulse">
                    {Array.from({ length: 8 }).map((_, j) => (
                      <td key={j} className="px-4 py-4"><div className="h-4 bg-parchment-200 rounded" /></td>
                    ))}
                  </tr>
                ))
              ) : papers.length === 0 ? (
                <tr><td colSpan={8} className="text-center py-16 text-navy-400 font-sans">
                  <FileText className="w-10 h-10 mx-auto mb-3 opacity-30" />
                  No submissions found.
                </td></tr>
              ) : papers.map(paper => (
                <tr key={paper.id} className="hover:bg-parchment-50 transition-colors">
                  <td className="pl-3 w-12">
                    <SelectBox label={`Select ${paper.title}`} checked={bulk.isSelected(paper.id)} onChange={() => bulk.toggle(paper.id)} />
                  </td>
                  <td className="px-3 py-4 max-w-[260px]">
                    <p className="text-sm font-medium text-navy-900 truncate">{paper.title}</p>
                    <p className="text-xs text-navy-400 mt-0.5 capitalize">{paper.paper_type}</p>
                  </td>
                  <td className="px-4 py-4">
                    <div className="flex items-center gap-2">
                      <div className="w-6 h-6 rounded-full bg-navy-100 flex items-center justify-center text-xs">
                        {paper.author?.full_name.charAt(0) || '?'}
                      </div>
                      <span className="text-sm text-navy-700 truncate max-w-[120px]">
                        {paper.author?.full_name || 'Unknown'}
                      </span>
                    </div>
                  </td>
                  <td className="px-4 py-4">
                    <span className={`badge ${paper.paper_type === 'conference' ? 'bg-navy-100 text-navy-700' : 'bg-gold-100 text-gold-700'}`}>
                      {paper.paper_type}
                    </span>
                  </td>
                  <td className="px-4 py-4">
                    {paper.status === 'published' ? (
                      <span className={`badge ${getStatusColor(paper.status)}`}>{getStatusLabel(paper.status)}</span>
                    ) : (
                      <select
                        value={paper.status}
                        onChange={e => updateStatus(paper.id, e.target.value as PaperStatus)}
                        className={`badge cursor-pointer border-0 ${getStatusColor(paper.status)} appearance-none pr-1`}
                      >
                        {EDITABLE_STATUSES.map(s => <option key={s} value={s}>{getStatusLabel(s)}</option>)}
                      </select>
                    )}
                  </td>
                  <td className="px-4 py-4">
                    <div className="flex flex-col gap-1">
                      {paper.assigned_reviewers.length > 0 && (
                        <span className="text-xs text-navy-600 truncate max-w-[160px]">
                          {paper.assigned_reviewers.map(r => r.full_name).join(', ')}
                        </span>
                      )}
                      {(() => {
                        const assignedIds = new Set(paper.assigned_reviewers.map(r => r.id));
                        const available = reviewers.filter(r => !assignedIds.has(r.id));
                        return available.length > 0 ? (
                          <select
                            value=""
                            onChange={e => e.target.value && assignReviewer(paper.id, parseInt(e.target.value))}
                            className="text-xs text-navy-500 bg-transparent border-b border-parchment-300 focus:outline-none"
                          >
                            <option value="">{paper.assigned_reviewers.length > 0 ? '+ Add reviewer...' : 'Assign...'}</option>
                            {available.map(r => (
                              <option key={r.id} value={r.id}>{r.full_name}</option>
                            ))}
                          </select>
                        ) : paper.assigned_reviewers.length === 0 ? (
                          <span className="text-xs text-navy-400"> - </span>
                        ) : null;
                      })()}
                    </div>
                  </td>
                  <td className="px-4 py-4 text-xs text-navy-400 whitespace-nowrap">
                    {formatDate(paper.created_at)}
                  </td>
                  <td className="px-4 py-4">
                    <div className="flex items-center justify-end">
                      {/* A published paper is removed from Publications instead. */}
                      {paper.status !== 'published' && (
                        <button onClick={() => remove(paper)} title="Delete submission" aria-label={`Delete ${paper.title}`}
                          className="p-3 rounded-lg text-red-600 hover:bg-red-50 transition-colors">
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                      <Link href={`/admin/papers/${paper.id}`} aria-label={`Open ${paper.title}`} className="p-3 text-gold-600 hover:text-gold-700">
                        <ChevronRight className="w-4 h-4" />
                      </Link>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {(pageNo > 1 || papers.length === PAGE_SIZE) && (
        <nav aria-label="Pagination" className="flex items-center justify-between gap-4 mt-5">
          <p className="font-sans text-sm text-navy-500">Page {pageNo}</p>
          <div className="flex gap-2">
            <button onClick={() => setPageNo(n => n - 1)} disabled={pageNo === 1 || loading}
              className="btn-outline py-1.5 px-3 text-sm disabled:opacity-40 disabled:cursor-not-allowed">
              <ChevronLeft className="w-4 h-4" /> Previous
            </button>
            <button onClick={() => setPageNo(n => n + 1)} disabled={papers.length < PAGE_SIZE || loading}
              className="btn-outline py-1.5 px-3 text-sm disabled:opacity-40 disabled:cursor-not-allowed">
              Next <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </nav>
      )}

      <BulkBar bulk={bulk}>
        <BulkSelect label="Set status" onPick={bulkStatus}
          options={BULK_STATUSES.map(s => ({ value: s, label: getStatusLabel(s) }))} />
        {reviewers.length > 0 && (
          <BulkSelect label="Add reviewer" onPick={bulkAssign}
            options={reviewers.map(r => ({ value: String(r.id), label: r.full_name }))} />
        )}
        <BulkButton icon={Trash2} danger onClick={bulkDelete}>Delete</BulkButton>
      </BulkBar>
    </div>
  );
}
