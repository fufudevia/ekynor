import { useQuery } from '@tanstack/react-query'
import { getJobStatus } from '../api/jobs'

export function useJobStatus(jobId, options = {}) {
  return useQuery({
    queryKey: ['job', jobId],
    queryFn: () => getJobStatus(jobId),
    enabled: !!jobId,
    refetchInterval: (query) => {
      const status = query.state.data?.status
      // Arrêter le polling dès que le job est terminé
      if (status === 'done' || status === 'failed') return false
      return 1500
    },
    ...options,
  })
}
