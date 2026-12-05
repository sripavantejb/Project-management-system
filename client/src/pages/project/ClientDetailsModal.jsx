import { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { api } from '../../lib/api'
import { Button, Input, Modal, Select, toast } from '../../components/ui'
import { COUNTRY_CODES, buildPhone, splitPhone } from '../../lib/phone'

const isValidEmail = (email) => !email || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)

const formFromProject = (project) => {
  const { code, number } = splitPhone(project.clientPhone)
  return {
    clientName: project.clientName || '',
    phoneCode: code,
    phone: number,
    clientEmail: project.clientEmail || '',
    location: project.location || '',
  }
}

/** One place to see and edit the client's contact details for a project. */
export function ClientDetailsModal({ project, open, onClose, canEdit }) {
  const qc = useQueryClient()
  const [form, setForm] = useState(() => formFromProject(project))
  const email = form.clientEmail.trim()
  const emailError = isValidEmail(email) ? '' : 'Enter a valid email address'

  const save = useMutation({
    mutationFn: () =>
      api(`/projects/${project._id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          clientName: form.clientName.trim(),
          clientPhone: buildPhone(form.phoneCode, form.phone),
          clientEmail: email.toLowerCase(),
          location: form.location.trim(),
        }),
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['project', project._id] })
      qc.invalidateQueries({ queryKey: ['projects'] })
      qc.invalidateQueries({ queryKey: ['projects-nav'] })
      qc.invalidateQueries({ queryKey: ['portfolio'] })
      qc.invalidateQueries({ queryKey: ['company-admin-dashboard'] })
      toast('Client details saved', { type: 'success' })
      onClose()
    },
    onError: (e) => toast(e.message || 'Could not save client details', { type: 'error' }),
  })

  const set = (key) => (e) => setForm({ ...form, [key]: e.target.value })
  const canSave = form.clientName.trim() && !emailError && !save.isPending

  return (
    <Modal
      open={open}
      onClose={() => !save.isPending && onClose()}
      title={canEdit ? 'Edit client details' : 'Client details'}
      size="md"
    >
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault()
          if (canEdit && canSave) save.mutate()
        }}
      >
        <Input
          label="Client name"
          value={form.clientName}
          onChange={set('clientName')}
          disabled={!canEdit}
          required
        />
        <div className="grid grid-cols-[6.75rem_minmax(0,1fr)] items-end gap-2">
          <Select
            label="Code"
            value={form.phoneCode}
            onChange={set('phoneCode')}
            disabled={!canEdit}
            options={COUNTRY_CODES.map((c) => ({ value: c.code, label: c.code }))}
          />
          <Input
            label="Client phone"
            type="tel"
            inputMode="numeric"
            placeholder="98765 43210"
            value={form.phone}
            disabled={!canEdit}
            onChange={(e) => setForm({ ...form, phone: e.target.value.replace(/[^\d\s-]/g, '') })}
          />
        </div>
        <Input
          label="Client email"
          type="email"
          placeholder="client@example.com"
          value={form.clientEmail}
          onChange={set('clientEmail')}
          disabled={!canEdit}
          error={emailError}
        />
        <Input
          label="Site location"
          value={form.location}
          onChange={set('location')}
          disabled={!canEdit}
        />
        <div className="flex justify-end gap-2 pt-1">
          <Button type="button" variant="ghost" disabled={save.isPending} onClick={onClose}>
            {canEdit ? 'Cancel' : 'Close'}
          </Button>
          {canEdit && (
            <Button type="submit" loading={save.isPending} disabled={!canSave}>
              Save changes
            </Button>
          )}
        </div>
      </form>
    </Modal>
  )
}
