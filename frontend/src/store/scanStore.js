import { create } from 'zustand'
import { persist } from 'zustand/middleware'

const useScanStore = create(
  persist(
    (set) => ({
      // Config du scan
      directories: [],
      config: {
        similarity_threshold: 10,
        strict_mode: false,
        use_cache: true,
        recursive: true,
      },

      // Job courant — contexte partagé entre /scan et /results
      currentJobId: null,
      // True quand l'user a quitté la vue scan (clic "Voir les résultats" ou
      // "Annuler"). /scan affiche IdleState dans ce cas, même si currentJobId
      // pointe encore vers le job (pour que /results le lise toujours).
      scanDismissed: false,

      // Historique local (50 derniers, à des fins UX rapides — la source de
      // vérité reste la DB côté backend, exposée via GET /api/jobs)
      jobHistory: [],

      // Sélection dans les résultats (chemins cochés pour suppression)
      selectedDuplicates: new Set(),

      // ── Actions ────────────────────────────────────────────

      addDirectory: (dir) =>
        set((s) => {
          if (!dir) return s
          return {
            directories: s.directories.includes(dir)
              ? s.directories
              : [...s.directories, dir],
          }
        }),

      removeDirectory: (dir) =>
        set((s) => ({ directories: s.directories.filter((d) => d !== dir) })),

      clearDirectories: () => set({ directories: [] }),

      setConfig: (patch) =>
        set((s) => ({ config: { ...s.config, ...patch } })),

      setCurrentJob: (jobId) =>
        set((s) => {
          if (!jobId) return { currentJobId: null, scanDismissed: false }
          const entry = { id: jobId, createdAt: new Date().toISOString(), status: 'pending' }
          const history = [entry, ...s.jobHistory.filter((j) => j.id !== jobId)].slice(0, 50)
          return {
            currentJobId: jobId,
            scanDismissed: false,
            jobHistory: history,
            selectedDuplicates: new Set(),
          }
        }),

      // Naviguer vers /results pour un job existant (ex: clic activité récente).
      // On met currentJobId pour /results mais on garde scanDismissed=true
      // pour que /scan reste en IdleState.
      viewJobResults: (jobId) =>
        set({ currentJobId: jobId, scanDismissed: true, selectedDuplicates: new Set() }),

      dismissScanView: () => set({ scanDismissed: true }),

      // Reset complet (utilisé sur logout ou avant un nouveau scan vierge)
      clearCurrentJob: () => set({ currentJobId: null, scanDismissed: false }),

      updateJobInHistory: (jobId, patch) =>
        set((s) => ({
          jobHistory: s.jobHistory.map((j) => (j.id === jobId ? { ...j, ...patch } : j)),
        })),

      // Retirer un job de l'historique local (suit une suppression backend)
      removeJobFromHistory: (jobId) =>
        set((s) => ({
          jobHistory: s.jobHistory.filter((j) => j.id !== jobId),
          currentJobId: s.currentJobId === jobId ? null : s.currentJobId,
        })),

      clearJobHistory: () =>
        set({ jobHistory: [], currentJobId: null, selectedDuplicates: new Set() }),

      toggleDuplicate: (path) =>
        set((s) => {
          const next = new Set(s.selectedDuplicates)
          next.has(path) ? next.delete(path) : next.add(path)
          return { selectedDuplicates: next }
        }),

      selectAllDuplicates: (paths) =>
        set({ selectedDuplicates: new Set(paths) }),

      clearSelection: () => set({ selectedDuplicates: new Set() }),
    }),
    {
      name: 'ekynor-scan-store',
      // Ne pas persister la sélection (éphémère)
      partialize: (s) => ({
        directories: s.directories,
        config: s.config,
        currentJobId: s.currentJobId,
        scanDismissed: s.scanDismissed,
        jobHistory: s.jobHistory,
      }),
    }
  )
)

export default useScanStore
