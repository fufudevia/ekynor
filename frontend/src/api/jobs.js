import client from './client'

export const createScan = (directories, config) =>
  client.post('/scan', { directories, config }).then((r) => r.data)

export const getJobStatus = (jobId) =>
  client.get(`/jobs/${jobId}`).then((r) => r.data)

export const listJobs = ({ limit = 20, offset = 0 } = {}) =>
  client.get('/jobs', { params: { limit, offset } }).then((r) => r.data)

// Annule un scan en cours (pending/running). Le job reste dans l'historique
// avec status='failed'.
export const cancelJob = (jobId) =>
  client.post(`/jobs/${jobId}/cancel`).then((r) => r.data)

// Supprime définitivement un job (avec ses groupes et stats associés).
export const deleteJob = (jobId) =>
  client.delete(`/jobs/${jobId}`).then((r) => r.data)

// Purge tout l'historique de l'utilisateur (sauf scans en cours).
export const deleteAllJobs = () =>
  client.delete('/jobs').then((r) => r.data)

export const getHealth = () =>
  client.get('/health', { timeout: 5000 }).then((r) => r.data).catch(() => ({ status: 'unavailable' }))
