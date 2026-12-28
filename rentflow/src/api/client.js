import axios from 'axios'

const BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000'

const api = axios.create({ baseURL: BASE_URL })

api.interceptors.request.use(cfg => {
  const token = localStorage.getItem('rf_token')
  if (token) cfg.headers.Authorization = `Bearer ${token}`
  return cfg
})

api.interceptors.response.use(
  res => res.data,
  err => {
    // Session expired: sign out and go back to the login page
    if (err.response?.status === 401 && localStorage.getItem('rf_token')) {
      localStorage.removeItem('rf_token')
      localStorage.removeItem('rf_user')
      window.location.assign('/login')
    }
    const msg = err.response?.data?.message || 'Network error'
    return Promise.reject(new Error(msg))
  }
)

// Auth
export const authAPI = {
  register: (data) => api.post('/api/auth/register', data),
  login: (data) => api.post('/api/auth/login', data),
}

// Properties
export const propAPI = {
  list: () => api.get('/api/properties'),
  get: (id) => api.get(`/api/properties/${id}`),
  create: (data) => api.post('/api/properties', data),
  update: (id, data) => api.put(`/api/properties/${id}`, data),
  delete: (id) => api.delete(`/api/properties/${id}`),
  assignTenant: (id, data) => api.put(`/api/properties/assign/${id}`, data),
}

// Leases
export const leaseAPI = {
  list: () => api.get('/api/leases'),
  get: (id) => api.get(`/api/leases/${id}`),
  create: (data) => api.post('/api/leases', data),
  uploadDoc: (leaseId, file) => {
    const fd = new FormData()
    fd.append('leaseId', leaseId)
    fd.append('file', file)
    return api.post('/api/leases/upload', fd, {
      headers: { 'Content-Type': 'multipart/form-data' }
    })
  },
  // The PDF is private, so it is fetched with the token and then opened
  openDoc: async (leaseId) => {
    const tab = window.open('', '_blank')
    try {
      const pdf = await api.get(`/api/leases/${leaseId}/document`, { responseType: 'blob' })
      const url = URL.createObjectURL(pdf)
      if (tab) tab.location = url
      else window.location.assign(url)
      setTimeout(() => URL.revokeObjectURL(url), 60_000)
    } catch {
      tab?.close()
      throw new Error('Could not open the document')
    }
  },
}

// Payments
export const paymentAPI = {
  list: () => api.get('/api/payments'),
  createOrder: (data) => api.post('/api/payments/create-order', data),
  verify: (data) => api.post('/api/payments/verify', data),
  add: (data) => api.post('/api/payments', data),
  confirm: (id) => api.put(`/api/payments/${id}/confirm`),
}

export default api
