import { useState, useEffect } from 'react'
import { paymentAPI, propAPI } from '../api/client'
import { useAuth } from '../context/AuthContext'
import { Modal, Alert, Spinner, EmptyState, StatusBadge } from '../components/UI'

const RAZORPAY_KEY = import.meta.env.VITE_RAZORPAY_KEY_ID || ''

function fmt(n) { return new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(n) }
function fmtDate(d) { return d ? new Date(d).toLocaleString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—' }

function loadRazorpay() {
  return new Promise(res => {
    if (window.Razorpay) { res(true); return }
    const s = document.createElement('script')
    s.src = 'https://checkout.razorpay.com/v1/checkout.js'
    s.onload = () => res(true)
    s.onerror = () => res(false)
    document.body.appendChild(s)
  })
}

function PaymentModal({ onClose, onSuccess, user, properties }) {
  const [form, setForm] = useState({ propertyId: '', amount: '', mode: RAZORPAY_KEY ? 'razorpay' : 'manual' })
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const set = (k, v) => setForm(f => ({ ...f, [k]: v }))

  const handleRazorpay = async () => {
    if (!RAZORPAY_KEY) { setError('Online payments are not set up.'); return }
    if (!form.propertyId || !form.amount) { setError('Fill in property and amount.'); return }
    setError(''); setLoading(true)
    try {
      const ok = await loadRazorpay()
      if (!ok) throw new Error('Razorpay SDK failed to load')

      const orderRes = await paymentAPI.createOrder({ propertyId: form.propertyId, amount: Number(form.amount) })
      const order = orderRes.data

      await new Promise((resolve, reject) => {
        const rzp = new window.Razorpay({
          key: RAZORPAY_KEY,
          amount: order.amount,
          currency: order.currency,
          order_id: order.id,
          name: 'RentFlow',
          description: `Payment for property`,
          prefill: { name: user.name, email: user.email },
          theme: { color: '#6c63ff' },
          handler: async (response) => {
            try {
              const verRes = await paymentAPI.verify({
                order_id: response.razorpay_order_id,
                payment_id: response.razorpay_payment_id,
                signature: response.razorpay_signature,
              })
              resolve(verRes.data)
            } catch (e) { reject(e) }
          },
          modal: { ondismiss: () => reject(new Error('Payment cancelled')) }
        })
        rzp.open()
      }).then(payment => {
        onSuccess(payment)
      })
    } catch (e) {
      setError(e.message)
    } finally { setLoading(false) }
  }

  const handleManual = async () => {
    if (!form.propertyId || !form.amount) { setError('Fill in property and amount.'); return }
    setError(''); setLoading(true)
    try {
      const res = await paymentAPI.add({ propertyId: form.propertyId, amount: Number(form.amount) })
      onSuccess(res.data)
    } catch (e) { setError(e.message) }
    finally { setLoading(false) }
  }

  return (
    <Modal title="Add Payment" onClose={onClose}
      footer={<>
        <button className="btn btn-secondary btn-sm" onClick={onClose}>Cancel</button>
        {form.mode === 'razorpay'
          ? <button className="btn btn-primary btn-sm" onClick={handleRazorpay} disabled={loading}>{loading ? <Spinner size={14} /> : '💳 Pay via Razorpay'}</button>
          : <button className="btn btn-primary btn-sm" onClick={handleManual} disabled={loading}>{loading ? <Spinner size={14} /> : 'Add Payment'}</button>
        }
      </>}>

      <div style={{ display: 'flex', gap: 4, background: 'var(--bg3)', borderRadius: 8, padding: 4, marginBottom: 4 }}>
        {['razorpay', 'manual'].map(m => (
          <button key={m} onClick={() => set('mode', m)} style={{
            flex: 1, padding: '7px 12px', borderRadius: 6, border: 'none',
            background: form.mode === m ? 'var(--surface2)' : 'transparent',
            color: form.mode === m ? 'var(--text)' : 'var(--text2)',
            fontFamily: 'var(--font-body)', fontSize: 13, cursor: 'pointer',
            textTransform: 'capitalize', transition: 'var(--transition)'
          }}>
            {m === 'razorpay' ? '💳 Pay online' : '📝 Cash or bank'}
          </button>
        ))}
      </div>

      <div className="form-group"><label className="form-label" htmlFor="f-property">Property</label>
        <select id="f-property" className="form-input" value={form.propertyId} onChange={e => set('propertyId', e.target.value)}>
          <option value="">Select property…</option>
          {properties.map(p => <option key={p._id} value={p._id}>{p.title}</option>)}
        </select>
      </div>
      <div className="form-group"><label className="form-label" htmlFor="f-amount">Amount (₹)</label>
        <input id="f-amount" className="form-input" type="number" value={form.amount} onChange={e => set('amount', e.target.value)} placeholder="25000" /></div>
      {form.mode === 'manual' && (
        <p style={{ fontSize: 13, color: 'var(--text2)' }}>Saved as pending until the owner confirms they received it.</p>
      )}
      {form.mode === 'razorpay' && !RAZORPAY_KEY && (
        <p style={{ fontSize: 13, color: 'var(--warning)' }}>Online payments are not set up. Use Cash or bank instead.</p>
      )}
      <Alert>{error}</Alert>
    </Modal>
  )
}

export default function PaymentsPage() {
  const { user } = useAuth()
  const [payments, setPayments] = useState([])
  const [properties, setProperties] = useState([])
  const [loading, setLoading] = useState(true)
  const [showAdd, setShowAdd] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    Promise.all([
      paymentAPI.list(),
      propAPI.list(),
    ]).then(([p, pr]) => {
      setPayments(p.data || [])
      setProperties(pr.data || [])
    }).catch(e => setError(e.message)).finally(() => setLoading(false))
  }, [])

  const confirmPayment = async (id) => {
    setError('')
    try {
      const res = await paymentAPI.confirm(id)
      setPayments(prev => prev.map(p => p._id === id ? res.data : p))
    } catch (e) { setError(e.message) }
  }

  const totalPaid = payments.filter(p => p.status === 'paid').reduce((a, p) => a + (p.amount || 0), 0)
  const totalPending = payments.filter(p => p.status === 'pending').reduce((a, p) => a + (p.amount || 0), 0)

  return (
    <div>
      <div className="page-header page-header-row">
        <div>
          <h1 className="page-title">Payments</h1>
          <p className="page-subtitle">{payments.length} transaction{payments.length !== 1 ? 's' : ''}</p>
        </div>
        {user?.role === 'tenant' && (
          <button className="btn btn-primary" onClick={() => setShowAdd(true)}>+ Add Payment</button>
        )}
      </div>

      {/* Summary */}
      <div className="stats stats-3">
        <div className="stat-card" style={{ borderLeft: '3px solid var(--success)' }}>
          <div className="stat-label">Total Paid</div>
          <div className="stat-value" style={{ fontSize: 24 }}>{fmt(totalPaid)}</div>
        </div>
        <div className="stat-card" style={{ borderLeft: '3px solid var(--warning)' }}>
          <div className="stat-label">Pending</div>
          <div className="stat-value" style={{ fontSize: 24 }}>{fmt(totalPending)}</div>
        </div>
        <div className="stat-card" style={{ borderLeft: '3px solid var(--accent)' }}>
          <div className="stat-label">Transactions</div>
          <div className="stat-value">{payments.length}</div>
        </div>
      </div>

      <Alert>{error}</Alert>

      {loading ? (
        <div style={{ display: 'flex', justifyContent: 'center', padding: 60 }}><Spinner size={32} /></div>
      ) : payments.length === 0 ? (
        <EmptyState icon="💳" title="No payments yet" subtitle={user?.role === 'tenant' ? 'Add a payment to get started.' : 'Payments from your tenants appear here.'} action={
          user?.role === 'tenant' && <button className="btn btn-primary" onClick={() => setShowAdd(true)}>Add Payment</button>
        } />
      ) : (
        <div className="card" style={{ padding: 0 }}>
          <div className="table-wrap">
            <table>
              <thead><tr>
                <th>Property</th>
                <th>Tenant</th>
                <th>Amount</th>
                <th>Status</th>
                <th>Date</th>
                <th>Payment ID</th>
              </tr></thead>
              <tbody>
                {payments.map(p => (
                  <tr key={p._id} style={{ cursor: 'default' }}>
                    <td style={{ color: 'var(--text)', fontWeight: 500 }}>{p.property?.title || '—'}</td>
                    <td>{p.tenant?.name || '—'}</td>
                    <td style={{ fontFamily: 'var(--font-display)', fontWeight: 700, color: 'var(--accent2)' }}>{fmt(p.amount)}</td>
                    <td>
                      <StatusBadge status={p.status} />
                      {user?.role === 'owner' && p.status === 'pending' && (
                        <button className="btn btn-ghost btn-sm" onClick={() => confirmPayment(p._id)}>Confirm received</button>
                      )}
                    </td>
                    <td style={{ fontSize: 12 }}>{fmtDate(p.createdAt || p.date)}</td>
                    <td style={{ fontSize: 11, color: 'var(--text3)', fontFamily: 'monospace' }}>{p.razorpayPaymentId || p._id?.slice(-8)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {showAdd && (
        <PaymentModal
          user={user}
          properties={properties}
          onClose={() => setShowAdd(false)}
          onSuccess={p => { setPayments(prev => [p, ...prev.filter(x => x._id !== p._id)]); setShowAdd(false) }}
        />
      )}
    </div>
  )
}
