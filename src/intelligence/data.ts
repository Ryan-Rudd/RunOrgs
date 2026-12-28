import { useQuery, useQueryClient, useMutation } from '@tanstack/react-query'
import { useEffect } from 'react'
import type { IntelligenceRequest, IntelligenceResult, MemoryInput, MemoryKind } from '../intelligence-types'
import type { AssignmentDetails, LibraryItem } from '../assignment-types'
import type { OptimizationRequest } from '../optimization-types'
import type { Org } from '../model'
import { runtimeCall } from '../runtime/client'
import { useOrg, flush, useApp } from '../store'
import { threadName } from '../chat/threads'

type Request =
  | IntelligenceRequest
  | OptimizationRequest
  | { action: 'library' | 'rubrics' }
  | { action: 'inspect'; taskId: string }
  | { action: 'feedback'; taskId: string; text: string }

export async function intelligence<T>(organizationId: string, request: Request) {
  if (!['list', 'inspect', 'library', 'rubrics', 'history'].includes(request.action)) {
    await flush()
    if (useApp.getState().ws.active !== organizationId || useApp.getState().saveError)
      throw Error('Save this organization before continuing.')
  }
  return runtimeCall<T>('intelligence', { organizationId, ...request })
}

const queryOptions = { retry: false, gcTime: 0 } as const
const key = (orgId: string) => ['intelligence', orgId]
export function useRecords() {
  const org = useOrg()
  const id = org.id,
    client = useQueryClient()
  const eventId = org.events.find((ev) => ev.type === 'Learning' || ev.type === 'Feedback')?.id
  useEffect(() => {
    if (eventId) void client.invalidateQueries({ queryKey: key(id), exact: true })
  }, [eventId, id, client])
  return useQuery({
    ...queryOptions,
    queryKey: key(id),
    queryFn: () => intelligence<IntelligenceResult>(id, { action: 'list' }),
  })
}

export function useRecordAction() {
  const id = useOrg().id,
    client = useQueryClient()
  return useMutation({
    mutationFn: (request: IntelligenceRequest) => intelligence<IntelligenceResult>(id, request),
    onSuccess: async (result) => {
      await client.cancelQueries({ queryKey: key(id), exact: true })
      client.setQueryData<IntelligenceResult>(key(id), { records: result.records })
    },
  })
}

export function useLibrary() {
  const id = useOrg().id
  return useQuery({
    ...queryOptions,
    queryKey: [...key(id), 'library'],
    queryFn: () => intelligence<LibraryItem[]>(id, { action: 'library' }),
  })
}

export function useAssignment(taskId: string, version?: string | number) {
  const id = useOrg().id,
    client = useQueryClient()
  const queryKey = ['assignment', id, taskId, version]
  const data = useQuery({
    ...queryOptions,
    queryKey,
    queryFn: () => intelligence<AssignmentDetails | null>(id, { action: 'inspect', taskId }),
  })
  const feedback = useMutation({
    mutationFn: (text: string) => intelligence<AssignmentDetails>(id, { action: 'feedback', taskId, text }),
    onSuccess: (details) => {
      client.setQueryData(queryKey, details)
      void client.invalidateQueries({ queryKey: key(id) })
    },
  })
  return { data, feedback }
}

export const label = (value: string) => value.charAt(0).toUpperCase() + value.slice(1).replaceAll('-', ' ')
export const verifiedKinds: MemoryKind[] = ['fact', 'observation', 'result']
export function targets(org: Org, scope: MemoryInput['scope']) {
  switch (scope) {
    case 'employee':
      return org.employees.filter((e) => !e.archived).map((e) => ({ id: e.id, name: e.name }))
    case 'department':
      return [...new Set(org.employees.flatMap((e) => (e.department && !e.archived ? [e.department] : [])))]
        .sort()
        .map((name) => ({ id: name, name }))
    case 'conversation':
      return org.conversations
        .filter((c) => !c.archived && !c.sourceId && !c.relationId)
        .map((c) => ({ id: c.id, name: threadName(org, c) + ' · ' + c.id.slice(0, 8) }))
    default:
      return []
  }
}
export function audience(org: Org, r: MemoryInput) {
  if (r.scope === 'company') return 'Company'
  return label(r.scope) + ' · ' + (targets(org, r.scope).find((t) => t.id === r.target)?.name || 'Unavailable')
}
export function stringList(value: unknown) {
  return Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string') : []
}
