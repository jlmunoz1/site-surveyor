import { useMemo, useState } from 'react'
import { updateSurveyDetails } from '../lib/supabase'
import { compareSurveys, parseNameParts, suggestName } from '../lib/surveyOrder'

// Dashboard screen for renaming a project's surveys and giving each a
// Building and Floor, without opening any floor plan. Rows are kept in
// building -> floor order; the order refreshes when you leave a Building
// or Floor box (not on every keystroke, so rows don't jump while typing).

const input = {
  width: '100%', boxSizing: 'border-box', fontSize: 12.5, padding: '6px 8px',
  border: '0.5px solid #ccc', borderRadius: 6, background: '#fff', color: '#1a1a18', outline: 'none',
}

export default function OrganizeSurveys({ project, surveys, canEdit, ownerLabel, onClose, onSaved }) {
  const [drafts, setDrafts] = useState(() => {
    const d = {}
    surveys.forEach(s => { d[s.id] = { name: s.name || '', building: s.building || '', floor: s.floor || '' } })
    return d
  })
  const [order, setOrder] = useState(() => [...surveys].sort(compareSurveys).map(s => s.id))
  const [saving, setSaving] = useState(false)
  const [rowErrors, setRowErrors] = useState({})
  const [message, setMessage] = useState(null) // { ok, text }

  const byId = useMemo(() => {
    const m = {}
    surveys.forEach(s => { m[s.id] = s })
    return m
  }, [surveys])

  function isChanged(id) {
    const s = byId[id], d = drafts[id]
    return d.name.trim() !== (s.name || '') || d.building.trim() !== (s.building || '') || d.floor.trim() !== (s.floor || '')
  }
  const changedIds = order.filter(id => canEdit(byId[id]) && isChanged(id))

  function setField(id, field, value) {
    setDrafts(d => ({ ...d, [id]: { ...d[id], [field]: value } }))
    setMessage(null)
  }

  function resort() {
    const list = surveys.map(s => ({ ...s, ...drafts[s.id] }))
    setOrder(list.sort(compareSurveys).map(s => s.id))
  }

  // Fills each row's name from its Building and Floor ("200 Building —
  // Floor 2"). Only changes the drafts - nothing is saved until Save.
  function nameFromBuildingAndFloor() {
    setDrafts(d => {
      const next = { ...d }
      order.forEach(id => {
        if (!canEdit(byId[id])) return
        const { building, floor } = next[id]
        const n = suggestName(building, floor)
        if (n) next[id] = { ...next[id], name: n }
      })
      return next
    })
    setMessage(null)
  }

  async function handleSave() {
    setSaving(true); setMessage(null); setRowErrors({})
    const saved = []
    const errors = {}
    for (const id of changedIds) {
      const d = drafts[id]
      const payload = { name: d.name.trim() || byId[id].name, building: d.building.trim(), floor: d.floor.trim() }
      const { error } = await updateSurveyDetails(id, payload)
      if (error) errors[id] = error.message || String(error)
      else saved.push({ id, ...payload })
    }
    if (saved.length) onSaved(saved)
    setRowErrors(errors)
    setSaving(false)

    const errCount = Object.keys(errors).length
    const needsMigration = Object.values(errors).some(m => /column|schema cache/i.test(m) && /(building|floor)/i.test(m))
    if (errCount === 0) {
      setMessage({ ok: true, text: `Saved ${saved.length} survey${saved.length !== 1 ? 's' : ''}.` })
      // Reset drafts to what was saved so the Save button counts correctly.
      setDrafts(d => {
        const next = { ...d }
        saved.forEach(s => { next[s.id] = { name: s.name, building: s.building, floor: s.floor } })
        return next
      })
      resort()
    } else if (needsMigration) {
      setMessage({ ok: false, text: 'The database is missing the Building / Floor columns. Run supabase-survey-building-floor-migration.sql in the Supabase SQL Editor, then try again.' })
    } else {
      setMessage({ ok: false, text: `${saved.length} saved, ${errCount} could not be saved — see the red notes below.` })
    }
  }

  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.35)', zIndex: 200, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 }}
      onClick={onClose}>
      <div style={{ background: '#fff', borderRadius: 12, width: 'min(860px, 100%)', maxHeight: '88vh', display: 'flex', flexDirection: 'column', boxShadow: '0 10px 40px rgba(0,0,0,0.25)' }}
        onClick={e => e.stopPropagation()}>
        <div style={{ padding: '16px 20px 10px', borderBottom: '0.5px solid #e8e7e0' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <i className="ti ti-list-numbers" style={{ fontSize: 18, color: '#534AB7' }} />
            <span style={{ fontSize: 15, fontWeight: 600, color: '#1a1a18' }}>Organize surveys</span>
            <span style={{ fontSize: 12, color: '#888' }}>{project.name}</span>
            <span style={{ flex: 1 }} />
            <button onClick={onClose} style={{ background: 'none', border: 'none', cursor: 'pointer', fontSize: 18, color: '#999' }} aria-label="Close">
              <i className="ti ti-x" />
            </button>
          </div>
          <p style={{ margin: '6px 0 0', fontSize: 12, color: '#777', lineHeight: 1.5 }}>
            Give each floor a Building and a Floor, and rename it if you like. The list is ordered by building, then floor number
            (B1, G, 1, 2 … Roof) and shows in that order on the Dashboard and in bulk exports. Nothing here opens the plan.
          </p>
          <div style={{ marginTop: 8 }}>
            <button onClick={nameFromBuildingAndFloor} style={{ fontSize: 11.5, padding: '5px 10px', background: '#fff', border: '0.5px solid #ccc', borderRadius: 7, cursor: 'pointer', color: '#444' }}
              title='Fills each name from Building and Floor, e.g. "200 Building — Floor 2". You can still edit before saving.'>
              <i className="ti ti-wand" style={{ marginRight: 4 }} />Name from Building &amp; Floor
            </button>
          </div>
        </div>

        <div style={{ overflowY: 'auto', padding: '8px 20px' }}>
          <div style={{ display: 'grid', gridTemplateColumns: '170px 90px 1fr', gap: 8, fontSize: 10.5, color: '#999', textTransform: 'uppercase', letterSpacing: 0.4, padding: '4px 0' }}>
            <span>Building</span><span>Floor</span><span>Survey name</span>
          </div>
          {order.map(id => {
            const s = byId[id]
            const d = drafts[id]
            const editable = canEdit(s)
            const guess = parseNameParts(s.name)
            return (
              <div key={id} style={{ padding: '5px 0', borderBottom: '0.5px solid #f2f1ec' }}>
                <div style={{ display: 'grid', gridTemplateColumns: '170px 90px 1fr', gap: 8, alignItems: 'center' }}>
                  <input style={{ ...input, opacity: editable ? 1 : 0.6 }} disabled={!editable} value={d.building} placeholder={guess.building || 'Building'}
                    onChange={e => setField(id, 'building', e.target.value)} onBlur={resort} />
                  <input style={{ ...input, opacity: editable ? 1 : 0.6 }} disabled={!editable} value={d.floor} placeholder={guess.floor || 'e.g. 2, B1'}
                    onChange={e => setField(id, 'floor', e.target.value)} onBlur={resort} />
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <input style={{ ...input, opacity: editable ? 1 : 0.6, borderColor: editable && isChanged(id) ? '#378ADD' : '#ccc' }} disabled={!editable} value={d.name}
                      onChange={e => setField(id, 'name', e.target.value)} />
                    {!editable && ownerLabel && (
                      <span style={{ fontSize: 10, color: '#888', background: '#eeede7', padding: '2px 7px', borderRadius: 5, whiteSpace: 'nowrap' }} title="Only the owner (or an admin) can edit this survey">
                        {ownerLabel(s.user_id) || 'read-only'}
                      </span>
                    )}
                  </div>
                </div>
                {rowErrors[id] && <div style={{ fontSize: 11, color: '#A32D2D', marginTop: 3 }}>{rowErrors[id]}</div>}
              </div>
            )
          })}
        </div>

        <div style={{ padding: '12px 20px', borderTop: '0.5px solid #e8e7e0', display: 'flex', alignItems: 'center', gap: 10 }}>
          <span style={{ fontSize: 12, color: message ? (message.ok ? '#3B6D11' : '#A32D2D') : '#888', flex: 1 }}>
            {message ? message.text : (changedIds.length ? `${changedIds.length} unsaved change${changedIds.length !== 1 ? 's' : ''}` : 'No changes yet')}
          </span>
          <button onClick={onClose} style={{ padding: '6px 14px', background: '#fff', color: '#444', border: '0.5px solid #ccc', borderRadius: 7, fontSize: 12, cursor: 'pointer' }}>
            {changedIds.length ? 'Cancel' : 'Close'}
          </button>
          <button onClick={handleSave} disabled={saving || changedIds.length === 0}
            style={{ padding: '6px 14px', background: '#378ADD', color: '#fff', border: 'none', borderRadius: 7, fontSize: 12, fontWeight: 500, cursor: saving || changedIds.length === 0 ? 'default' : 'pointer', opacity: saving || changedIds.length === 0 ? 0.5 : 1 }}>
            {saving ? 'Saving…' : `Save${changedIds.length ? ` ${changedIds.length}` : ''}`}
          </button>
        </div>
      </div>
    </div>
  )
}
