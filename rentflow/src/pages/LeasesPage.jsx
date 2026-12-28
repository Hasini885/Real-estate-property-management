import { useState, useEffect } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { leaseAPI, propAPI } from '../api/client'
import { useAuth } from '../context/AuthContext'
import { Modal, Alert, DocLink, Spinner, EmptyState, FileInput } from '../components/UI'

function fmtDate(d) { return d ? new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '—' }

function CreateLeaseModal({ prefillPropertyId, onClose, onCreated }) {
  const [form, setForm] = useState({ tenantEmail: '', propertyId: prefillPropertyId || '', startDate: '', endDate: '' })
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [properties, setProperties] = useState([])
  const set = (k, v) => setForm(f => ({ ...f, [k]: v }))

  useEffect(() => {
    propAPI.list().then(r => setProperties(r.data || [])).catch(e => setError(e.message))
  }, [])

  const submit = async () => {
    setError(''); setLoading(true)
    try {
      const res = await leaseAPI.create(form)
      onCreated(res.data)
    } catch (e) { setError(e.message) }
    finally { setLoading(false) }
  }

  return (
    <Modal title="Create Lease" onClose={onClose}
      footer={<>
        <button className="btn btn-secondary btn-sm" onClick={onClose}>Cancel</button>
        <button className="btn btn-primary btn-sm" onClick={submit} disabled={loading}>
          {loading ? <Spinner size={14} /> : 'Create Lease'}
        </button>
      </>}>
      <div className="form-group"><label className="form-label" htmlFor="f-tenant-email">Tenant email *</label>
        <input id="f-tenant-email" className="form-input" type="email" value={form.tenantEmail} onChange={e => set('tenantEmail', e.target.value)} placeholder="The email they registered with" /></div>
      <div className="form-group"><label className="form-label" htmlFor="f-property">Property *</label>
        <select id="f-property" className="form-input" value={form.propertyId} onChange={e => set('propertyId', e.target.value)}>
          <option value="">Select property…</option>
          {properties.map(p => <option key={p._id} value={p._id}>{p.title}</option>)}
        </select></div>
      <div className="form-group"><label className="form-label" htmlFor="f-start-date">Start Date *</label>
        <input id="f-start-date" className="form-input" type="date" value={form.startDate} onChange={e => set('startDate', e.target.value)} /></div>
      <div className="form-group"><label className="form-label" htmlFor="f-end-date">End Date *</label>
        <input id="f-end-date" className="form-input" type="date" value={form.endDate} onChange={e => set('endDate', e.target.value)} /></div>
      <Alert>{error}</Alert>
    </Modal>
  )
}

function UploadDocModal({ lease, onClose, onUploaded }) {
  const [file, setFile] = useState(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const submit = async () => {
    if (!file) { setError('Please select a PDF file.'); return }
    setError(''); setLoading(true)
    try {
      const res = await leaseAPI.uploadDoc(lease._id, file)
      onUploaded(res.data)
    } catch (e) { setError(e.message) }
    finally { setLoading(false) }
  }

  return (
    <Modal title="Upload Lease Document" onClose={onClose}
      footer={<>
        <button className="btn btn-secondary btn-sm" onClick={onClose}>Cancel</button>
        <button className="btn btn-primary btn-sm" onClick={submit} disabled={loading || !file}>
          {loading ? <Spinner size={14} /> : 'Upload'}
        </button>
      </>}>
      <p style={{ fontSize: 13, color: 'var(--text3)' }}>Lease: <strong style={{ color: 'var(--text)' }}>{lease.property?.title || lease._id}</strong></p>
      <div className="form-group"><label className="form-label">PDF Document</label>
        <FileInput onChange={setFile} /></div>
      <Alert>{error}</Alert>
    </Modal>
  )
}

export default function LeasesPage() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const prefillPropertyId = searchParams.get('propertyId')
  const [leases, setLeases] = useState([])
  const [loading, setLoading] = useState(true)
  const [showCreate, setShowCreate] = useState(!!prefillPropertyId)
  const [uploadLease, setUploadLease] = useState(null)
  const [error, setError] = useState('')

  useEffect(() => {
    leaseAPI.list().then(r => setLeases(r.data || [])).catch(e => setError(e.message)).finally(() => setLoading(false))
  }, [])

  return (
    <div>
      <div className="page-header page-header-row">
        <div>
          <h1 className="page-title">Leases</h1>
          <p className="page-subtitle">{leases.length} lease agreement{leases.length !== 1 ? 's' : ''}</p>
        </div>
        {user?.role === 'owner' && (
          <button className="btn btn-primary" onClick={() => setShowCreate(true)}>+ New Lease</button>
        )}
      </div>

      <Alert>{error}</Alert>

      {loading ? (
        <div style={{ display: 'flex', justifyContent: 'center', padding: 60 }}><Spinner size={32} /></div>
      ) : leases.length === 0 ? (
        <EmptyState icon="📋" title="No leases found" subtitle={user?.role === 'owner' ? 'Create a lease agreement to get started.' : 'Your leases appear here once an owner adds you.'} action={
          user?.role === 'owner' && <button className="btn btn-primary" onClick={() => setShowCreate(true)}>New Lease</button>
        } />
      ) : (
        <div className="card" style={{ padding: 0 }}>
          <div className="table-wrap">
            <table>
              <thead><tr>
                <th>Property</th>
                <th>Tenant</th>
                <th>Start</th>
                <th>End</th>
                <th>Document</th>
                {user?.role === 'owner' && <th>Actions</th>}
              </tr></thead>
              <tbody>
                {leases.map(l => (
                  <tr key={l._id} onClick={() => navigate(`/leases/${l._id}`)}>
                    <td style={{ color: 'var(--text)', fontWeight: 500 }}>{l.property?.title || '—'}</td>
                    <td>
                      <div style={{ fontSize: 14, color: 'var(--text)' }}>{l.tenant?.name || '—'}</div>
                      <div style={{ fontSize: 12, color: 'var(--text3)' }}>{l.tenant?.email || ''}</div>
                    </td>
                    <td>{fmtDate(l.startDate)}</td>
                    <td>{fmtDate(l.endDate)}</td>
                    <td>
                      <DocLink lease={l} onError={setError} />
                    </td>
                    {user?.role === 'owner' && (
                      <td onClick={e => e.stopPropagation()}>
                        <button className="btn btn-ghost btn-sm" onClick={() => setUploadLease(l)} style={{ fontSize: 12 }}>
                          {l.document ? '↑ Re-upload' : '↑ Upload'}
                        </button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {showCreate && (
        <CreateLeaseModal
          prefillPropertyId={prefillPropertyId}
          onClose={() => setShowCreate(false)}
          onCreated={l => { setLeases(prev => [l, ...prev]); setShowCreate(false) }}
        />
      )}

      {uploadLease && (
        <UploadDocModal
          lease={uploadLease}
          onClose={() => setUploadLease(null)}
          onUploaded={updated => {
            setLeases(prev => prev.map(l => l._id === updated._id ? updated : l))
            setUploadLease(null)
          }}
        />
      )}
    </div>
  )
}
