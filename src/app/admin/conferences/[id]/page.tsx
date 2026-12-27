'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import toast from 'react-hot-toast';
import { ArrowLeft, Users, Upload, FileText, MapPin, Calendar, Library, Trash2 } from 'lucide-react';
import { conferencesApi } from '@/lib/api';
import { Conference, Registration, REGISTRANT_CATEGORIES } from '@/types';
import { formatDate, getErrorMessage } from '@/lib/utils';
import BulkBar, { BulkButton, BulkFailures, BulkSelect, SelectBox } from '@/components/admin/BulkBar';
import { confirmBulk, useBulk } from '@/lib/use-bulk';

const CATEGORY_LABEL = Object.fromEntries(
  REGISTRANT_CATEGORIES.map((c) => [c.value, c.label]),
) as Record<string, string>;

const PAYMENT_STYLE: Record<string, string> = {
  paid: 'bg-green-100 text-green-700',
  unpaid: 'bg-amber-100 text-amber-700',
  waived: 'bg-navy-100 text-navy-600',
};

export default function ConferenceRegistrationsPage() {
  const params = useParams();
  const id = parseInt(params.id as string);

  const [conference, setConference] = useState<Conference | null>(null);
  const [registrations, setRegistrations] = useState<Registration[]>([]);
  const [loading, setLoading] = useState(true);
  const [file, setFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);

  const load = () =>
    Promise.allSettled([conferencesApi.get(id), conferencesApi.registrations(id)])
      .then(([c, r]) => {
        if (c.status === 'fulfilled') setConference(c.value.data);
        if (r.status === 'fulfilled') setRegistrations(r.value.data);
      })
      .finally(() => setLoading(false));

  useEffect(() => { load(); }, [id]);

  // Recording payment is how an administrator confirms a place, since proof of
  // payment arrives by email rather than through the platform.
  const setPayment = async (reg: Registration, payment_status: string) => {
    setRegistrations((rows) =>
      rows.map((r) => (r.id === reg.id ? { ...r, payment_status } : r)),
    );
    try {
      await conferencesApi.updateRegistration(reg.id, { payment_status });
      toast.success(`Marked ${payment_status}`);
    } catch (err) {
      setRegistrations((rows) =>
        rows.map((r) => (r.id === reg.id ? { ...r, payment_status: reg.payment_status } : r)),
      );
      toast.error(getErrorMessage(err));
    }
  };

  const uploadProceedings = async () => {
    if (!file) return;
    setUploading(true);
    try {
      await conferencesApi.uploadProceedings(id, file);
      toast.success('Proceedings uploaded');
      setFile(null);
      load();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setUploading(false);
    }
  };

  const bulk = useBulk(registrations.map((r) => r.id), load);

  const removeRegistration = async (reg: Registration) => {
    if (!confirm(`Delete the registration for ${reg.full_name} (${reg.email})?\n\n${
      reg.payment_status === 'paid' ? 'It is marked as PAID. ' : ''
    }This cannot be undone, and they are not notified.`)) return;
    try {
      await conferencesApi.removeRegistration(reg.id);
      toast.success('Registration deleted');
      load();
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  };

  const bulkDelete = () => {
    const chosen = registrations.filter((r) => bulk.isSelected(r.id));
    const paid = chosen.filter((r) => r.payment_status === 'paid').length;
    if (!confirmBulk(`Delete ${bulk.count} registration(s)?`, chosen.map((r) => `${r.full_name} (${r.email})`),
      `${paid ? `${paid} of these are marked as PAID. ` : ''}This cannot be undone, and they are not notified.`)) return;
    bulk.run((ids) => conferencesApi.bulkRegistrations(ids, 'delete'), 'deleted');
  };

  if (loading) return <div className="p-10 text-navy-400 font-sans text-sm">Loading</div>;

  if (!conference) {
    return (
      <div className="p-10">
        <p className="font-sans text-navy-600">Conference not found.</p>
        <Link href="/admin/conferences" className="btn-outline mt-4 inline-flex">Back</Link>
      </div>
    );
  }

  return (
    <div className="p-6 lg:p-10 max-w-5xl">
      <Link href="/admin/conferences" className="inline-flex items-center gap-2 text-sm text-navy-500 hover:text-navy-800 font-sans mb-6 transition-colors">
        <ArrowLeft className="w-4 h-4" /> All conferences
      </Link>

      <header className="mb-8">
        <span className="badge bg-parchment-200 text-navy-600 capitalize mb-3 inline-block">{conference.status}</span>
        <h1 className="font-serif text-2xl lg:text-3xl text-navy-900 leading-snug mb-3">{conference.title}</h1>
        <div className="flex flex-wrap gap-4 font-sans text-sm text-navy-500">
          {conference.venue && <span className="inline-flex items-center gap-1.5"><MapPin className="w-4 h-4" /> {conference.venue}</span>}
          {conference.start_date && <span className="inline-flex items-center gap-1.5"><Calendar className="w-4 h-4" /> {formatDate(conference.start_date)}</span>}
        </div>
      </header>

      <section className="card p-6 mb-6">
        <h2 className="font-serif text-lg text-navy-900 mb-1">Proceedings</h2>
        <p className="font-sans text-sm text-navy-500 mb-4">
          To publish a titled book of proceedings for this conference, with its own public page,
          reader and downloads, use{' '}
          <Link href="/admin/proceedings" className="text-gold-700 underline inline-flex items-center gap-1">
            <Library className="w-3.5 h-3.5" /> Book of Proceedings
          </Link>{' '}
          in the main menu.
        </p>
        {conference.proceedings_url ? (
          <a href={conference.proceedings_url} target="_blank" rel="noopener noreferrer"
             className="inline-flex items-center gap-3 p-4 rounded-xl bg-parchment-100 border border-parchment-300 hover:border-gold-400 transition-colors">
            <FileText className="w-5 h-5 text-navy-700" />
            <span className="font-sans text-sm text-navy-800">Proceedings published, open the PDF</span>
          </a>
        ) : (
          <div className="flex flex-wrap items-center gap-3">
            <input
              type="file"
              accept="application/pdf"
              onChange={(e) => setFile(e.target.files?.[0] || null)}
              className="font-sans text-sm text-navy-600 file:mr-3 file:py-2 file:px-4 file:rounded-lg file:border-0 file:bg-navy-900 file:text-parchment-50 file:text-sm"
            />
            <button onClick={uploadProceedings} disabled={!file || uploading} className="btn-primary py-2 disabled:opacity-50">
              <Upload className="w-4 h-4" /> {uploading ? 'Uploading' : 'Upload'}
            </button>
          </div>
        )}
      </section>

      <section>
        <div className="flex items-center gap-2 mb-4">
          <Users className="w-5 h-5 text-navy-700" />
          <h2 className="font-serif text-lg text-navy-900">
            Registrations <span className="text-navy-400 font-sans text-sm">({registrations.length})</span>
          </h2>
        </div>

        <BulkFailures bulk={bulk} />

        {registrations.length === 0 ? (
          <div className="card p-10 text-center text-navy-500 font-sans">No registrations yet.</div>
        ) : (
          <div className="card overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[980px] text-sm font-sans">
                <thead className="bg-parchment-100 border-b border-parchment-200">
                  <tr className="text-left text-navy-500">
                    <th className="pl-3 py-1 w-12">
                      <SelectBox label="Select all" checked={bulk.allSelected} onChange={bulk.toggleAll} />
                    </th>
                    <th className="px-3 py-3 font-medium">Name</th>
                    <th className="px-5 py-3 font-medium">Category</th>
                    <th className="px-5 py-3 font-medium">Institution</th>
                    <th className="px-5 py-3 font-medium">Fee</th>
                    <th className="px-5 py-3 font-medium">Payment</th>
                    <th className="px-5 py-3 font-medium">Reference</th>
                    <th className="px-5 py-3 font-medium">Registered</th>
                    <th className="px-3 py-3" aria-label="Actions" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-parchment-200">
                  {registrations.map((reg) => (
                    <tr key={reg.id} className="hover:bg-parchment-50">
                      <td className="pl-3 w-12">
                        <SelectBox label={`Select ${reg.full_name}`} checked={bulk.isSelected(reg.id)} onChange={() => bulk.toggle(reg.id)} />
                      </td>
                      <td className="px-3 py-3">
                        <p className="text-navy-900 font-medium whitespace-nowrap">
                          {[reg.title, reg.full_name].filter(Boolean).join(' ')}
                        </p>
                        <p className="text-navy-400 text-xs">{reg.email}</p>
                        {!reg.user_id && (
                          <span className="badge bg-parchment-200 text-navy-500 mt-1 inline-block">Guest</span>
                        )}
                      </td>
                      <td className="px-5 py-3 text-navy-600">
                        {CATEGORY_LABEL[reg.category] || reg.category}
                      </td>
                      <td className="px-5 py-3 text-navy-600">{reg.institution || '-'}</td>
                      <td className="px-5 py-3 text-navy-700 whitespace-nowrap">
                        {reg.fee_amount ? `${reg.currency || 'NGN'} ${reg.fee_amount}` : '-'}
                      </td>
                      <td className="px-5 py-3">
                        <select
                          value={reg.payment_status}
                          onChange={(e) => setPayment(reg, e.target.value)}
                          className={`badge cursor-pointer border-0 appearance-none ${
                            PAYMENT_STYLE[reg.payment_status] || 'bg-parchment-200 text-navy-600'
                          }`}
                        >
                          <option value="unpaid">Unpaid</option>
                          <option value="paid">Paid</option>
                          <option value="waived">Waived</option>
                        </select>
                      </td>
                      <td className="px-5 py-3 font-mono text-xs text-navy-600 whitespace-nowrap">{reg.registration_number || '-'}</td>
                      <td className="px-5 py-3 text-navy-500 whitespace-nowrap">{formatDate(reg.created_at)}</td>
                      <td className="px-3 py-3">
                        <button onClick={() => removeRegistration(reg)} title="Delete registration" aria-label={`Delete registration for ${reg.full_name}`}
                          className="p-3 rounded-lg text-red-600 hover:bg-red-50 transition-colors">
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </section>

      <BulkBar bulk={bulk}>
        <BulkSelect label="Set payment"
          onPick={(status) => bulk.run((ids) => conferencesApi.bulkRegistrations(ids, 'set_payment', status), `marked ${status}`)}
          options={[{ value: 'paid', label: 'Paid' }, { value: 'unpaid', label: 'Unpaid' }, { value: 'waived', label: 'Waived' }]} />
        <BulkButton icon={Trash2} danger onClick={bulkDelete}>Delete</BulkButton>
      </BulkBar>
    </div>
  );
}
