import { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Pencil, Plus } from 'lucide-react'
import { api } from '../../lib/api'
import { Button, toast } from '../../components/ui'
import { cn } from '../../lib/utils'
import { stageLabel } from '../../lib/format'

const FIELDS = [
  { key: 'why', label: 'Why this project', hint: 'What the client wants and why', tone: 'border-[#7a573b]' },
  { key: 'todo', label: 'What to do', hint: 'Priorities and next actions', tone: 'border-[#16a34a]' },
  { key: 'ignore', label: 'What to ignore', hint: 'Out of scope, not needed', tone: 'border-[#dc2626]' },
]

const TYPE_LABELS = {
  residential: 'Residential',
  commercial: 'Commercial',
  renovation: 'Renovation',
  custom: 'Custom',
  blank: 'Custom',
}

/** Always-visible summary under the project name, so nobody has to open notes. */
export function ProjectBrief({ project, canEdit }) {
  const qc = useQueryClient()
  const [draft, setDraft] = useState(null)
  const brief = project.brief || {}
  const filled = FIELDS.some((f) => brief[f.key])
  const latestNote = [...(project.meetingNotes || [])].sort(
    (a, b) => new Date(b.createdAt) - new Date(a.createdAt),
  )[0]

  const save = useMutation({
    mutationFn: (body) =>
      api(`/projects/${project._id}`, { method: 'PATCH', body: JSON.stringify({ brief: body }) }),
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ['project', project._id] })
      setDraft(null)
      toast('Project brief saved', { type: 'success' })
    },
    onError: (e) => toast(e.message || 'Could not save brief', { type: 'error' }),
  })

  const startEdit = () =>
    setDraft({ why: brief.why || '', todo: brief.todo || '', ignore: brief.ignore || '' })

  return (
    <section className="mt-4 rounded-lg border border-border bg-surface p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[#44474a]">
          Project brief
          <span className="ml-2 normal-case tracking-normal text-[#7a573b]">
            {TYPE_LABELS[project.type] || 'Project'} · {stageLabel(project.currentStage)} stage
          </span>
        </p>
        {canEdit && !draft && (
          <button
            type="button"
            onClick={startEdit}
            className="inline-flex h-7 items-center gap-1.5 rounded-full border border-border px-3 text-[12px] font-semibold text-secondary hover:bg-black/[0.03] hover:text-primary"
          >
            {filled ? <Pencil className="h-3 w-3" /> : <Plus className="h-3 w-3" />}
            {filled ? 'Edit' : 'Add brief'}
          </button>
        )}
      </div>

      <div className="mt-2 grid gap-3 md:grid-cols-3">
        {FIELDS.map((f) => (
          <div key={f.key} className={cn('min-w-0 border-l-2 pl-2.5', f.tone)}>
            <p className="text-[12px] font-semibold text-primary">{f.label}</p>
            {draft ? (
              <textarea
                rows={3}
                maxLength={1000}
                aria-label={f.label}
                placeholder={f.hint}
                value={draft[f.key]}
                onChange={(e) => setDraft({ ...draft, [f.key]: e.target.value })}
                className="mt-1 w-full resize-y rounded-lg border border-border bg-surface-raised px-2.5 py-2 text-[13px] text-primary outline-none focus:border-accent/40"
              />
            ) : (
              <p
                className={cn(
                  'mt-0.5 whitespace-pre-wrap break-words text-[13px] leading-relaxed',
                  brief[f.key] ? 'text-[#1a1c1b]' : 'text-secondary',
                )}
              >
                {brief[f.key] || 'Not added yet'}
              </p>
            )}
          </div>
        ))}
      </div>

      {draft && (
        <div className="mt-2 flex justify-end gap-2">
          <Button variant="ghost" disabled={save.isPending} onClick={() => setDraft(null)}>
            Cancel
          </Button>
          <Button loading={save.isPending} onClick={() => save.mutate(draft)}>
            Save brief
          </Button>
        </div>
      )}

      {latestNote && (
        <p className="mt-3 whitespace-pre-wrap break-words border-t border-border pt-2 text-[13px] text-[#44474a]">
          <span className="font-semibold text-primary">
            Latest note ({latestNote.createdByName || 'Team'}):
          </span>{' '}
          {latestNote.text}
        </p>
      )}
    </section>
  )
}
