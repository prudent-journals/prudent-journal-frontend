'use client';

import { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import { ArrowLeft, FileText, Upload, Eye, CheckCircle, XCircle, RefreshCw, Loader2, Trash2, X } from 'lucide-react';
import { useDropzone } from 'react-dropzone';
import { papersApi, usersApi } from '@/lib/api';
import { Paper, Review, User } from '@/types';
import { getStatusColor, getStatusLabel, formatDate, getErrorMessage, previewUrl } from '@/lib/utils';
import toast from 'react-hot-toast';
import { MANUSCRIPT_ACCEPT_ATTR, PDF_ACCEPT, MAX_DOCUMENT_SIZE } from '@/lib/uploads';
import ReviewerGuideDetail from '@/components/reviews/ReviewerGuideDetail';
import ReviewerAssignmentPanel from '@/components/reviews/ReviewerAssignmentPanel';
import ReviewAnalyticsPanel from '@/components/reviews/ReviewAnalyticsPanel';

export default function AdminPaperDetailPage() {
  const params = useParams();
  const router = useRouter();
  const [paper, setPaper] = useState<Paper | null>(null);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [reviewers, setReviewers] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);
  const [publishFile, setPublishFile] = useState<File | null>(null);
  const [pubMeta, setPubMeta] = useState({ volume: '', issue: '', pages: '', doi: '' });
  const [replaceFile, setReplaceFile] = useState<File | null>(null);
  const [replacing, setReplacing] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [notes, setNotes] = useState('');
  const [rejection, setRejection] = useState('');
  const [revisionNotes, setRevisionNotes] = useState('');
  const [revisionFile, setRevisionFile] = useState<File | null>(null);
  const [deciding, setDeciding] = useState(false);
  const [analyticsKey, setAnalyticsKey] = useState(0);

  const id = parseInt(params.id as string);

  useEffect(() => {
    Promise.all([
      papersApi.get(id),
      papersApi.getReviews(id),
      usersApi.adminList({ role: 'reviewer', size: 100 }),
    ]).then(([p, r, u]) => {
      setPaper(p.data);
      setReviews(r.data);
      setReviewers(u.data.items);
      setNotes(p.data.admin_notes || '');
      setRejection(p.data.rejection_reason || '');
    }).finally(() => setLoading(false));
  }, [id]);

  const { getRootProps, getInputProps } = useDropzone({
    onDrop: (files) => files[0] && setPublishFile(files[0]),
    accept: PDF_ACCEPT,
    maxFiles: 1,
    maxSize: MAX_DOCUMENT_SIZE,
  });

  const handleStatusChange = async (status: string, extra?: object) => {
    try {
      const { data } = await papersApi.adminUpdate(id, { status, admin_notes: notes, rejection_reason: rejection, ...extra });
      setPaper(data);
      setAnalyticsKey((k) => k + 1);
      toast.success('Paper updated');
    } catch (err) { toast.error(getErrorMessage(err)); }
  };

  const handleReviewersUpdate = (updated: Paper) => {
    setPaper(updated);
    setAnalyticsKey((k) => k + 1);
  };

  const handleRequestRevision = async (type: 'minor' | 'major') => {
    setDeciding(true);
    try {
      const { data } = await papersApi.requestRevision(id, type, revisionNotes, revisionFile);
      setPaper(data);
      setRevisionFile(null);
      setAnalyticsKey((k) => k + 1);
      toast.success('Revision requested - the author has been emailed');
      const { data: freshReviews } = await papersApi.getReviews(id);
      setReviews(freshReviews);
    } catch (err) { toast.error(getErrorMessage(err)); }
    finally { setDeciding(false); }
  };

  const handlePublish = async () => {
    // Manuscripts are Word documents, so only an uploaded PDF or a PDF already
    // on the paper can be published. Mirrors the check the backend enforces.
    const existing = paper?.revised_file_url || paper?.submission_file_url;
    const hasPdf = publishFile || existing?.toLowerCase().endsWith('.pdf');
    if (!hasPdf) {
      toast.error('Upload the final typeset PDF to publish');
      return;
    }
    setPublishing(true);
    try {
      await papersApi.publish(id, publishFile, pubMeta);
      toast.success('Paper published');
      router.push('/admin/papers');
    } catch (err) { toast.error(getErrorMessage(err)); }
    finally { setPublishing(false); }
  };

  const handleDelete = async () => {
    if (!paper || !window.confirm(`Delete "${paper.title}"?\n\nIts reviews and reviewer assignments go with it. This cannot be undone, and the author is not notified.`)) return;
    try {
      await papersApi.remove(id);
      toast.success('Submission deleted');
      router.push('/admin/papers');
    } catch (err) { toast.error(getErrorMessage(err)); }
  };

  const handleReplaceDocument = async () => {
    if (!replaceFile) return;
    setReplacing(true);
    try {
      const { data } = await papersApi.replaceDocument(id, replaceFile);
      setPaper(data);
      setReplaceFile(null);
      toast.success('Document replaced with the final version');
    } catch (err) { toast.error(getErrorMessage(err)); }
    finally { setReplacing(false); }
  };

  if (loading) return <div className="p-8 text-center"><Loader2 className="w-8 h-8 animate-spin text-navy-400 mx-auto" /></div>;
  if (!paper) return <div className="p-8 text-center text-navy-500">Paper not found.</div>;

  return (
    <div className="p-8 max-w-6xl mx-auto">
      <Link href="/admin/papers" className="inline-flex items-center gap-2 text-navy-500 hover:text-navy-900 mb-6 text-sm">
        <ArrowLeft className="w-4 h-4" /> Back to Submissions
      </Link>

      <div className="flex items-start justify-between gap-4 mb-8">
        <div>
          <h1 className="font-serif text-2xl text-navy-900 mb-2">{paper.title}</h1>
          <div className="flex flex-wrap items-center gap-3 text-sm text-navy-500">
            <span>by {paper.author?.full_name}</span>
            <span>·</span>
            <span className="capitalize">{paper.paper_type} paper</span>
            <span>·</span>
            <span>Submitted {formatDate(paper.created_at)}</span>
          </div>
        </div>
        <div className="flex flex-col items-end gap-1.5 flex-shrink-0">
          <span className={`badge text-sm px-3 py-1 ${getStatusColor(paper.status)}`}>
            {getStatusLabel(paper.status)}
          </span>
          {paper.status === 'revision_requested' && paper.revision_type && (
            <span className="badge text-xs bg-orange-50 text-orange-700 capitalize">
              {paper.revision_type} revision
            </span>
          )}
          {/* A published paper is removed from Publications instead. */}
          {paper.status !== 'published' && (
            <button onClick={handleDelete}
              className="inline-flex items-center gap-2 px-3 min-h-[2.75rem] rounded-xl text-sm font-medium text-red-600 hover:bg-red-50 transition-colors">
              <Trash2 className="w-4 h-4" /> Delete
            </button>
          )}
        </div>
      </div>

      <div className="grid lg:grid-cols-3 gap-6">
        {/* Left: Paper content */}
        <div className="lg:col-span-2 space-y-6">
          <ReviewAnalyticsPanel paperId={id} refreshKey={analyticsKey} />

          {/* Abstract */}
          <div className="card p-6">
            <h2 className="font-serif text-lg text-navy-900 mb-3">Abstract</h2>
            <p className="text-navy-600 font-sans text-sm leading-relaxed">
              {paper.abstract || <span className="italic text-navy-400">No abstract was provided.</span>}
            </p>
            {paper.keywords && (
              <div className="mt-4 flex flex-wrap gap-2">
                {paper.keywords.split(',').map(k => (
                  <span key={k} className="badge bg-parchment-200 text-navy-600">{k.trim()}</span>
                ))}
              </div>
            )}
          </div>

          {/* Files */}
          <div className="card p-6">
            <h2 className="font-serif text-lg text-navy-900 mb-4">Manuscript Files</h2>
            <div className="space-y-3">
              {paper.submission_file_url && (
                <a href={previewUrl(paper.submission_file_url, paper.title)} target="_blank" rel="noopener"
                  className="flex items-center gap-3 p-3 rounded-xl border border-parchment-200 hover:bg-parchment-50 transition-colors">
                  <FileText className="w-5 h-5 text-navy-600" />
                  <span className="text-sm text-navy-700">Original Submission</span>
                  <Eye className="w-4 h-4 text-navy-400 ml-auto" />
                </a>
              )}
              {paper.revised_file_url && (
                <a href={previewUrl(paper.revised_file_url, paper.title)} target="_blank" rel="noopener"
                  className="flex items-center gap-3 p-3 rounded-xl border border-green-200 bg-green-50 hover:bg-green-100 transition-colors">
                  <FileText className="w-5 h-5 text-green-600" />
                  <span className="text-sm text-green-700">Final Version (current)</span>
                  <Eye className="w-4 h-4 text-green-500 ml-auto" />
                </a>
              )}
            </div>

            {/* Replace the working document with the final agreed version. */}
            {paper.status !== 'published' && (
              <div className="mt-4 pt-4 border-t border-parchment-200">
                <p className="font-sans text-xs text-navy-500 mb-2">
                  Replace with the final agreed document
                </p>
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="file"
                    accept={MANUSCRIPT_ACCEPT_ATTR}
                    onChange={(e) => setReplaceFile(e.target.files?.[0] || null)}
                    className="font-sans text-xs text-navy-600 file:mr-2 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:bg-navy-900 file:text-parchment-50 file:text-xs file:cursor-pointer"
                  />
                  <button
                    onClick={handleReplaceDocument}
                    disabled={!replaceFile || replacing}
                    className="btn-outline py-1.5 text-xs disabled:opacity-50"
                  >
                    {replacing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />}
                    Replace
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Reviews */}
          <div className="card p-6">
            <h2 className="font-serif text-lg text-navy-900 mb-4">
              Reviews ({reviews.length})
            </h2>
            {reviews.length === 0 ? (
              <p className="text-navy-400 text-sm font-sans">No reviews submitted yet.</p>
            ) : reviews.map(review => (
              <div key={review.id} className="border border-parchment-200 rounded-xl p-4 mb-4">
                <div className="flex items-center justify-between mb-3">
                  <div className="flex items-center gap-2">
                    <span className="font-medium text-sm text-navy-800">{review.reviewer?.full_name}</span>
                    <span className={`badge ${
                      review.decision === 'accept' ? 'bg-green-100 text-green-700' :
                      review.decision === 'reject' ? 'bg-red-100 text-red-700' :
                      'bg-orange-100 text-orange-700'
                    }`}>
                      {review.decision}
                    </span>
                  </div>
                  {review.is_visible_to_author && (
                    <span className="text-xs text-green-600 flex items-center gap-1">
                      <CheckCircle className="w-3 h-3" /> Shared with author
                    </span>
                  )}
                </div>

                {/* Scores */}
                {(review.originality_score || review.methodology_score) && (
                  <div className="grid grid-cols-4 gap-2 mb-3">
                    {[
                      ['Originality', review.originality_score],
                      ['Methodology', review.methodology_score],
                      ['Clarity', review.clarity_score],
                      ['Relevance', review.relevance_score],
                    ].map(([label, score]) => score && (
                      <div key={label as string} className="text-center bg-parchment-50 rounded-lg p-2">
                        <div className="font-semibold text-navy-900">{score}/10</div>
                        <div className="text-xs text-navy-400">{label}</div>
                      </div>
                    ))}
                  </div>
                )}

                <p className="text-sm text-navy-600 leading-relaxed">{review.content}</p>
                <ReviewerGuideDetail guide={review.guide} />
              </div>
            ))}
          </div>
        </div>

        {/* Right: Actions */}
        <div className="space-y-6">
          {/* Assign reviewers */}
          <div className="card p-5">
            <h3 className="font-serif text-base text-navy-900 mb-3">
              Assigned Reviewers {paper.assigned_reviewers.length > 0 && `(${paper.assigned_reviewers.length})`}
            </h3>
            <ReviewerAssignmentPanel paper={paper} reviewers={reviewers} onUpdate={handleReviewersUpdate} />
          </div>

          {/* Status actions */}
          <div className="card p-5 space-y-4">
            <h3 className="font-serif text-base text-navy-900">Update Status</h3>

            <div className="space-y-2">
              <label className="text-xs text-navy-500 block">Admin Notes (internal)</label>
              <textarea value={notes} onChange={e => setNotes(e.target.value)}
                rows={2} className="input-base text-sm resize-none" placeholder="Internal notes, not sent to the author..." />
              <button onClick={() => handleStatusChange('accepted')}
                className="w-full flex items-center justify-center gap-1.5 p-2.5 rounded-xl bg-green-100 text-green-700 text-sm font-medium hover:bg-green-200 transition-colors">
                <CheckCircle className="w-4 h-4" /> Accept
              </button>
            </div>

            <div className="space-y-2 pt-3 border-t border-parchment-200">
              <label className="text-xs text-navy-500 block">
                Notes for the Author <span className="text-navy-400 font-normal">(sent in the revision email)</span>
              </label>
              <textarea value={revisionNotes} onChange={(e) => setRevisionNotes(e.target.value)}
                rows={3} className="input-base text-sm resize-none" placeholder="What the author needs to address..." />

              <label className="text-xs text-navy-500 block pt-1">
                Revision Guide <span className="text-navy-400 font-normal">(optional, PDF or Word)</span>
              </label>
              {revisionFile ? (
                <div className="flex items-center gap-2 p-2 rounded-lg border border-parchment-200 bg-parchment-50">
                  <FileText className="w-4 h-4 text-navy-500 flex-shrink-0" />
                  <span className="text-xs text-navy-700 truncate flex-1">{revisionFile.name}</span>
                  <button onClick={() => setRevisionFile(null)} aria-label="Remove file" className="p-1 text-navy-400 hover:text-navy-700">
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              ) : (
                <label className="flex items-center justify-center gap-1.5 p-2 rounded-lg border border-dashed border-parchment-300 text-xs text-navy-500 hover:border-gold-400 hover:text-gold-700 cursor-pointer transition-colors">
                  <Upload className="w-3.5 h-3.5" /> Attach a guide document
                  <input type="file" accept=".pdf,.doc,.docx,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                    className="hidden" onChange={(e) => setRevisionFile(e.target.files?.[0] || null)} />
                </label>
              )}

              <div className="grid grid-cols-2 gap-2 pt-1">
                <button onClick={() => handleRequestRevision('minor')} disabled={deciding}
                  className="flex items-center justify-center gap-1.5 p-2.5 rounded-xl bg-orange-100 text-orange-700 text-sm font-medium hover:bg-orange-200 transition-colors disabled:opacity-50">
                  <RefreshCw className="w-4 h-4" /> Minor Revision
                </button>
                <button onClick={() => handleRequestRevision('major')} disabled={deciding}
                  className="flex items-center justify-center gap-1.5 p-2.5 rounded-xl bg-orange-200 text-orange-800 text-sm font-medium hover:bg-orange-300 transition-colors disabled:opacity-50">
                  <RefreshCw className="w-4 h-4" /> Major Revision
                </button>
              </div>
              <p className="text-xs text-navy-400 font-sans">
                Any reviews already submitted are shared with the author automatically along with this.
              </p>
            </div>

            <div className="space-y-2 pt-3 border-t border-parchment-200">
              <label className="text-xs text-navy-500 block">Rejection Reason</label>
              <textarea value={rejection} onChange={e => setRejection(e.target.value)}
                rows={2} className="input-base text-sm resize-none" placeholder="Reason for rejection..." />
              <button onClick={() => handleStatusChange('rejected')}
                className="w-full flex items-center justify-center gap-1.5 p-2.5 rounded-xl bg-red-100 text-red-700 text-sm font-medium hover:bg-red-200 transition-colors">
                <XCircle className="w-4 h-4" /> Reject Paper
              </button>
            </div>
          </div>

          {/* Publish */}
          {paper.status === 'accepted' && (
            <div className="card p-5 border-2 border-gold-200">
              <h3 className="font-serif text-base text-navy-900 mb-3 flex items-center gap-2">
                <Upload className="w-4 h-4 text-gold-600" /> Publish Paper
              </h3>
              <p className="text-xs text-navy-500 mb-3">
                Upload the final typeset PDF. Manuscripts are submitted and reviewed as Word
                documents, so a PDF is required here unless one has already been put on the
                paper.
              </p>
              <div {...getRootProps()} className="border-2 border-dashed border-gold-300 rounded-xl p-4 text-center cursor-pointer hover:bg-gold-50 transition-colors mb-3">
                <input {...getInputProps()} />
                {publishFile ? (
                  <p className="text-xs text-green-700 font-medium">{publishFile.name}</p>
                ) : (
                  <p className="text-xs text-navy-500">Drop the final typeset PDF here</p>
                )}
              </div>

              <div className="grid grid-cols-2 gap-2 mb-3">
                {([
                  ['volume', 'Volume', 'e.g. 12'],
                  ['issue', 'Issue', 'e.g. 1'],
                  ['pages', 'Pages', 'e.g. 1-24'],
                  ['doi', 'DOI', 'optional'],
                ] as const).map(([key, label, placeholder]) => (
                  <div key={key}>
                    <label className="block text-[11px] font-sans text-navy-500 mb-1">{label}</label>
                    <input
                      value={pubMeta[key]}
                      onChange={(e) => setPubMeta((m) => ({ ...m, [key]: e.target.value }))}
                      placeholder={placeholder}
                      className="input-base py-1.5 text-sm"
                    />
                  </div>
                ))}
              </div>
              <button onClick={handlePublish} disabled={publishing}
                className="btn-gold w-full justify-center text-sm disabled:opacity-50">
                {publishing ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
                {publishing ? 'Publishing...' : 'Publish Now'}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
