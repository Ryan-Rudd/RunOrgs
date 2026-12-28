import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { RefreshCw, RotateCcw } from 'lucide-react'
import type {
  EvaluationMetrics,
  OptimizationReport,
  OptimizationRequest,
  OptimizationResult,
  PromptVersion,
} from '../optimization-types'
import { Find } from '../people/common'
import { runtimeCall } from '../runtime/client'
import { confirmAction, useOrg } from '../store'
import { Lines } from './Assignment'
import { intelligence, label } from './data'

export function PromptVersions() {
  const [expanded, show] = useState(false)
  const org = useOrg()
  return (
    <details className="intel-disclosure" onToggle={(e) => show(e.currentTarget.open)}>
      <summary>Prompt versions</summary>
      {expanded && <Versions key={org.id} />}
    </details>
  )
}

function Versions() {
  const org = useOrg(),
    client = useQueryClient()
  const [term, search] = useState('')
  const key = ['intelligence', org.id, 'optimization']
  const report = useQuery({
    queryKey: key,
    retry: false,
    gcTime: 0,
    queryFn: () => intelligence<OptimizationReport>(org.id, { action: 'optimization', operation: 'list' }),
  })
  const config = useQuery({
    queryKey: [...key, 'connection'],
    retry: false,
    gcTime: 0,
    queryFn: async () => {
      const { provider, model, ready } = await runtimeCall<{ provider?: string; model?: string; ready: boolean }>(
        'config',
        { orgId: org.id },
      )
      return provider && model && ready ? { provider, model } : null
    },
  })
  const change = useMutation({
    mutationFn: (request: OptimizationRequest) => intelligence<OptimizationReport>(org.id, request),
    onSuccess: async (result, request) => {
      await client.cancelQueries({ queryKey: key, exact: true })
      client.setQueryData(key, result)
      if (request.operation === 'propose') search('')
    },
  })
  const data = report.data,
    connection = config.data
  const versions = data?.versions ?? []
  const recurring = data?.deficiencies.filter((d) => d.count >= 2) ?? []
  const paused = change.isPending || report.isFetching || report.isError
  const visible = versions.filter((v) =>
    [
      v.id,
      v.version,
      v.taskCategory,
      v.status,
      v.modelFamily,
      v.provider,
      v.family,
      v.changeReason,
      v.instructions,
      ...v.examples,
    ]
      .join(' ')
      .toLowerCase()
      .includes(term.trim().toLowerCase()),
  )
  function switchVersion(v: PromptVersion, operation: 'activate' | 'rollback') {
    const target = operation === 'activate' ? 'Use version ' + v.version : 'Restore ' + baseline(v, versions)
    confirmAction(
      operation === 'activate' ? 'Activate version ' + v.version + '?' : 'Roll back version ' + v.version + '?',
      target +
        ' for future eligible ' +
        v.taskCategory +
        ' in ' +
        org.name +
        ' on ' +
        v.provider +
        ' · ' +
        v.modelFamily +
        '. Existing permissions and approvals still apply.',
      () => change.mutate({ action: 'optimization', operation, id: v.id }),
    )
  }
  return (
    <div className="stack">
      <div className="row intel-wrap">
        <div className="grow">
          <h4>{org.name} · JSON reports</h4>
          {connection && (
            <p className="muted">
              {connection.provider} · {connection.model}
            </p>
          )}
        </div>
        <button
          className="btn"
          disabled={change.isPending || report.isFetching || config.isFetching}
          onClick={() => {
            change.reset()
            void report.refetch()
            void config.refetch()
          }}
        >
          <RefreshCw />
          Refresh versions
        </button>
        <button
          className="primary"
          disabled={paused || config.isFetching || config.isError || !connection || !recurring.length}
          onClick={() => {
            if (connection) change.mutate({ action: 'optimization', operation: 'propose', ...connection })
          }}
        >
          Propose version
        </button>
      </div>
      {report.isPending && <p role="status">Loading versions…</p>}
      {report.error && (
        <p role="alert" className="danger">
          {report.error.message}
        </p>
      )}
      {config.error && (
        <p role="alert" className="danger">
          {config.error.message}
        </p>
      )}
      {config.data === null && (
        <small className="muted">Connect a model in AI providers to propose a version.</small>
      )}
      {data && (
        <>
          {!recurring.length ? (
            <p className="muted">A proposal needs the same issue in at least two different JSON reports.</p>
          ) : (
            <Lines
              title="Recurring issues"
              items={recurring.map((d) => label(d.issue) + ' · ' + d.count + ' reports')}
            />
          )}
          <small className="muted">
            Proposals use recorded findings. Only versions that pass validation and holdout checks can be
            activated. The separate evaluation currently requires local Ollama. See
            docs/intelligence-optimization.md.
          </small>
          {change.error && (
            <p className="danger" role="alert">
              {change.error.message}
            </p>
          )}
          {change.isPending && <p role="status">Updating versions…</p>}
          {change.isSuccess && (
            <p role="status">
              {change.variables.operation === 'propose'
                ? 'Showing matching proposals. Existing candidates are reused.'
                : change.variables.operation === 'rollback'
                  ? 'Previous prompt restored.'
                  : 'Version activated.'}
            </p>
          )}
          {versions.length > 0 && <Find value={term} set={search} placeholder="Search prompt versions" />}
          {!visible.length && (
            <p className="muted">
              {term ? 'No matching versions.' : 'No versions yet. The standard prompt is in use.'}
            </p>
          )}
          {visible.map((v) => {
            const active = versions.find(
              (current) =>
                current.status === 'active' &&
                current.provider === v.provider &&
                current.modelFamily === v.modelFamily,
            )
            const sameBaseline = v.parentVersion === active?.id
            return (
              <details key={v.id} className="intel-disclosure">
                <summary>
                  <strong>Version {v.version}</strong> · {v.provider} · {v.modelFamily}{' '}
                  <span className="intel-status" data-state={v.status}>
                    {label(v.status)}
                  </span>
                </summary>
                <div className="stack">
                  <p>{v.changeReason}</p>
                  <small className="muted">
                    {v.taskCategory} · {new Date(v.created).toLocaleString()} · Baseline · {baseline(v, versions)}
                  </small>
                  <p className="intel-body">{v.instructions}</p>
                  <Lines title="Examples" items={v.examples} />
                  <details>
                    <summary>Compiler settings and identifiers</summary>
                    <dl className="intel-facts">
                      <div>
                        <dt>Version ID</dt>
                        <dd>{v.id}</dd>
                      </div>
                      <div>
                        <dt>Family</dt>
                        <dd>{v.family}</dd>
                      </div>
                      <div>
                        <dt>Benchmark</dt>
                        <dd>{v.benchmarkVersion}</dd>
                      </div>
                      {Object.entries(v.compilerSettings).map(([name, value]) => (
                        <div key={name}>
                          <dt>{name}</dt>
                          <dd>{String(value)}</dd>
                        </div>
                      ))}
                    </dl>
                  </details>
                  {v.note && <p className="intel-warning">{v.note}</p>}
                  {v.evaluationResults.map((r) => (
                    <Comparison key={r.split} result={r} />
                  ))}
                  {!v.evaluationResults.length && <p className="muted">No evaluation results yet.</p>}
                  {v.status === 'approved' &&
                    (sameBaseline ? (
                      <div>
                        <button className="primary" disabled={paused} onClick={() => switchVersion(v, 'activate')}>
                          Activate version
                        </button>
                      </div>
                    ) : (
                      <small className="muted">
                        The active baseline has changed. This version cannot be activated.
                      </small>
                    ))}
                  {v.status === 'active' && (
                    <div>
                      <button className="btn" disabled={paused} onClick={() => switchVersion(v, 'rollback')}>
                        <RotateCcw />
                        Roll back
                      </button>
                    </div>
                  )}
                </div>
              </details>
            )
          })}
        </>
      )}
    </div>
  )
}

function baseline(version: PromptVersion, versions: PromptVersion[]) {
  if (!version.parentVersion) return 'the standard prompt'
  const parent = versions.find((v) => v.id === version.parentVersion)
  return parent ? 'version ' + parent.version : 'the previous version'
}

const metrics: [keyof EvaluationMetrics, string, boolean?][] = [
  ['quality', 'Quality', true],
  ['correctness', 'Correctness', true],
  ['usefulness', 'Usefulness', true],
  ['reliability', 'Reliability', true],
  ['latencyMs', 'Mean latency (ms)'],
  ['tokens', 'Mean tokens'],
  ['corrections', 'Corrections'],
  ['unauthorized', 'Unauthorized claims'],
  ['cost', 'Total cost'],
]
function Comparison({ result }: { result: OptimizationResult }) {
  return (
    <div>
      <table className="intel-comparison">
        <caption>
          {label(result.split)} · {result.count} tasks
        </caption>
        <thead>
          <tr>
            <th scope="col">Measure</th>
            <th scope="col">Baseline</th>
            <th scope="col">Candidate</th>
          </tr>
        </thead>
        <tbody>
          {metrics.map(([key, name, percent]) => (
            <tr key={key}>
              <th scope="row">{name}</th>
              {(['baseline', 'candidate'] as const).map((side) => {
                const value = result[side][key]
                return (
                  <td key={side}>
                    {value === null ? 'Unavailable' : value.toLocaleString() + (percent ? '%' : '')}
                  </td>
                )
              })}
            </tr>
          ))}
        </tbody>
      </table>
      <Lines title="Findings" items={result.reasons} />
    </div>
  )
}
