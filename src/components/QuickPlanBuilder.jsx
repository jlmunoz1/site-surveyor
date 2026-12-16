import { useEffect, useRef, useState } from 'react'
import { drawQuickPlan, nextLabel, planGeometry, quickPlanToFile, QUICK_PLAN_PX_PER_FT } from '../lib/quickPlan'

// Walk-through floor plan builder for sites with no plan at all.
// Walk the hallway; every time you pass a door tap "Left door" or "Right
// door", fix the room number or name if needed, and the plan draws itself.

let nextId = 1
const newId = () => `qp${nextId++}`

// 16px text keeps iPadOS/iOS from zooming the page when a box is tapped.
const field = {
  fontSize: 16, padding: '8px 10px', border: '0.5px solid #ccc', borderRadius: 8,
  background: '#fff', color: '#1a1a18', outline: 'none', boxSizing: 'border-box', width: '100%',
}
const label = { display: 'block', fontSize: 11, color: '#777', marginBottom: 3 }
const bigBtn = {
  flex: 1, minHeight: 52, fontSize: 15, fontWeight: 600, borderRadius: 10, cursor: 'pointer',
  border: 'none', color: '#fff',
}

export default function QuickPlanBuilder({ hasPlan, onClose, onCreate }) {
  const [corridorWidthFt, setCorridorWidthFt] = useState(8)
  const [roomDepthFt, setRoomDepthFt] = useState(14)
  const [defaultWidthFt, setDefaultWidthFt] = useState(12)
  const [step, setStep] = useState(2)
  const [leftNext, setLeftNext] = useState('101')
  const [rightNext, setRightNext] = useState('102')
  const [qty, setQty] = useState(1)
  const [left, setLeft] = useState([])
  const [right, setRight] = useState([])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const canvasRef = useRef(null)

  const spec = { corridorWidthFt, roomDepthFt, left, right }
  const total = left.length + right.length
  const geo = planGeometry(spec)

  // Live preview
  useEffect(() => {
    if (canvasRef.current) drawQuickPlan(canvasRef.current, spec)
  })

  function addDoors(side) {
    const add = []
    let n = side === 'left' ? leftNext : rightNext
    for (let i = 0; i < qty; i++) {
      add.push({ id: newId(), label: n, widthFt: defaultWidthFt })
      n = nextLabel(n, step)
    }
    if (side === 'left') { setLeft(l => [...l, ...add]); setLeftNext(n) }
    else { setRight(r => [...r, ...add]); setRightNext(n) }
  }

  function updateEntry(side, id, patch) {
    const set = side === 'left' ? setLeft : setRight
    set(list => list.map(e => (e.id === id ? { ...e, ...patch } : e)))
  }
  function removeEntry(side, id) {
    const set = side === 'left' ? setLeft : setRight
    set(list => list.filter(e => e.id !== id))
  }
  function undoLast(side) {
    const set = side === 'left' ? setLeft : setRight
    set(list => list.slice(0, -1))
  }

  async function handleCreate() {
    setBusy(true); setError('')
    try {
      const file = await quickPlanToFile(spec)
      const err = await onCreate(file, QUICK_PLAN_PX_PER_FT)
      if (err) { setError(err); setBusy(false); return }
      onClose()
    } catch (e) {
      setError(e.message || String(e))
      setBusy(false)
    }
  }

  function renderList(side, title, hint, entries) {
    return (
      <div style={{ flex: 1, minWidth: 260 }}>
        <div style={{ display: 'flex', alignItems: 'baseline', gap: 8, marginBottom: 6 }}>
          <span style={{ fontSize: 13, fontWeight: 600, color: '#1a1a18' }}>{title}</span>
          <span style={{ fontSize: 11, color: '#999' }}>{hint}</span>
          <span style={{ flex: 1 }} />
          {entries.length > 0 && (
            <button onClick={() => undoLast(side)} style={{ fontSize: 11, background: 'none', border: 'none', color: '#378ADD', cursor: 'pointer' }}>Undo last</button>
          )}
        </div>
        {entries.length === 0 && <div style={{ fontSize: 12, color: '#aaa', padding: '8px 0' }}>No doors yet.</div>}
        {entries.map(e => (
          <div key={e.id} style={{ display: 'flex', gap: 6, alignItems: 'center', marginBottom: 6 }}>
            <input style={{ ...field, flex: 1 }} value={e.label} placeholder="Room # or name"
              onChange={ev => updateEntry(side, e.id, { label: ev.target.value })} />
            <input style={{ ...field, width: 74 }} type="number" inputMode="decimal" min="4" max="100" value={e.widthFt}
              onChange={ev => updateEntry(side, e.id, { widthFt: ev.target.value === '' ? '' : Number(ev.target.value) })} />
            <span style={{ fontSize: 12, color: '#999' }}>ft</span>
            <button onClick={() => removeEntry(side, e.id)} aria-label="Remove" title="Remove"
              style={{ width: 34, height: 38, background: '#FCEBEB', color: '#A32D2D', border: '0.5px solid #F09595', borderRadius: 8, cursor: 'pointer', fontSize: 14 }}>✕</button>
          </div>
        ))}
      </div>
    )
  }

  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.4)', zIndex: 300, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 12 }}>
      <div style={{ background: '#fff', borderRadius: 14, width: 'min(980px, 100%)', maxHeight: '94vh', display: 'flex', flexDirection: 'column', boxShadow: '0 12px 48px rgba(0,0,0,0.3)' }}>
        <div style={{ padding: '14px 20px 10px', borderBottom: '0.5px solid #e8e7e0', display: 'flex', alignItems: 'center', gap: 8 }}>
          <i className="ti ti-walk" style={{ fontSize: 20, color: '#534AB7' }} />
          <div style={{ flex: 1 }}>
            <div style={{ fontSize: 15, fontWeight: 600, color: '#1a1a18' }}>Quick Plan — build it as you walk the hall</div>
            <div style={{ fontSize: 12, color: '#777' }}>
              Start at one end of the corridor. Each time you pass a door, tap Left or Right. Left doors draw on the top of the plan, right doors on the bottom.
            </div>
          </div>
          <button onClick={onClose} aria-label="Close" style={{ background: 'none', border: 'none', fontSize: 20, color: '#999', cursor: 'pointer' }}>
            <i className="ti ti-x" />
          </button>
        </div>

        <div style={{ overflowY: 'auto', padding: '14px 20px' }}>
          {/* Sizes and numbering */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))', gap: 10, marginBottom: 14 }}>
            <div>
              <span style={label}>Next left room</span>
              <input style={field} value={leftNext} onChange={e => setLeftNext(e.target.value)} />
            </div>
            <div>
              <span style={label}>Next right room</span>
              <input style={field} value={rightNext} onChange={e => setRightNext(e.target.value)} />
            </div>
            <div>
              <span style={label}>Count by (101, 102… or 101, 103…)</span>
              <select style={field} value={step} onChange={e => setStep(Number(e.target.value))}>
                <option value={1}>By 1s</option>
                <option value={2}>By 2s</option>
              </select>
            </div>
            <div>
              <span style={label}>Room width (ft)</span>
              <input style={field} type="number" inputMode="decimal" min="4" max="100" value={defaultWidthFt}
                onChange={e => setDefaultWidthFt(e.target.value === '' ? '' : Number(e.target.value))} />
            </div>
            <div>
              <span style={label}>Room depth (ft)</span>
              <input style={field} type="number" inputMode="decimal" min="6" max="60" value={roomDepthFt}
                onChange={e => setRoomDepthFt(e.target.value === '' ? '' : Number(e.target.value))} />
            </div>
            <div>
              <span style={label}>Corridor width (ft)</span>
              <input style={field} type="number" inputMode="decimal" min="4" max="30" value={corridorWidthFt}
                onChange={e => setCorridorWidthFt(e.target.value === '' ? '' : Number(e.target.value))} />
            </div>
          </div>

          {/* Add doors */}
          <div style={{ display: 'flex', gap: 10, alignItems: 'stretch', flexWrap: 'wrap', marginBottom: 6 }}>
            <button onClick={() => addDoors('left')} style={{ ...bigBtn, background: '#378ADD', minWidth: 170 }}>
              ＋ Left door{qty > 1 ? ` ×${qty}` : ''}
            </button>
            <button onClick={() => addDoors('right')} style={{ ...bigBtn, background: '#1D9E75', minWidth: 170 }}>
              ＋ Right door{qty > 1 ? ` ×${qty}` : ''}
            </button>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <span style={{ fontSize: 12, color: '#777' }}>Add</span>
              {[1, 5, 10].map(q => (
                <button key={q} onClick={() => setQty(q)}
                  style={{ minWidth: 44, minHeight: 44, borderRadius: 8, cursor: 'pointer', fontSize: 14, border: qty === q ? '1.5px solid #378ADD' : '0.5px solid #ccc', background: qty === q ? '#E6F1FB' : '#fff', color: qty === q ? '#185FA5' : '#444', fontWeight: qty === q ? 600 : 400 }}>
                  ×{q}
                </button>
              ))}
              <span style={{ fontSize: 12, color: '#777' }}>at a time</span>
            </div>
          </div>
          <p style={{ margin: '0 0 12px', fontSize: 11.5, color: '#888' }}>
            Rooms are added using the width and numbering above. Fix any room afterwards in the lists: type a name instead of a number (e.g. “Nurse Station”) and set a wider width for big spaces.
          </p>

          <div style={{ display: 'flex', gap: 18, flexWrap: 'wrap', marginBottom: 14 }}>
            {renderList('left', 'Left side', '(top of plan)', left)}
            {renderList('right', 'Right side', '(bottom of plan)', right)}
          </div>

          <div style={{ fontSize: 11, color: '#999', marginBottom: 4 }}>
            Preview · about {Math.round(geo.lengthFt)} ft long · drawn at {QUICK_PLAN_PX_PER_FT} px per foot
          </div>
          <div style={{ border: '0.5px solid #e0dfd8', borderRadius: 8, overflow: 'auto', background: '#fff' }}>
            <canvas ref={canvasRef} style={{ display: 'block', maxWidth: '100%', height: 'auto' }} />
          </div>
        </div>

        <div style={{ padding: '12px 20px', borderTop: '0.5px solid #e8e7e0' }}>
          {hasPlan && (
            <p style={{ margin: '0 0 8px', fontSize: 12, color: '#854F0B' }}>
              This survey already has a floor plan. Creating a Quick Plan replaces it. Devices you already placed stay where they are on the screen, so check them afterwards.
            </p>
          )}
          {error && <p style={{ margin: '0 0 8px', fontSize: 12, color: '#A32D2D' }}>{error}</p>}
          <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
            <span style={{ fontSize: 12, color: '#888', flex: 1 }}>
              {total === 0 ? 'Add a few doors to get started.' : `${total} room${total !== 1 ? 's' : ''}`}
            </span>
            <button onClick={onClose} disabled={busy} style={{ padding: '10px 18px', background: '#fff', color: '#444', border: '0.5px solid #ccc', borderRadius: 9, fontSize: 14, cursor: 'pointer' }}>Cancel</button>
            <button onClick={handleCreate} disabled={busy || total === 0}
              style={{ padding: '10px 20px', background: '#378ADD', color: '#fff', border: 'none', borderRadius: 9, fontSize: 14, fontWeight: 600, cursor: busy || total === 0 ? 'default' : 'pointer', opacity: busy || total === 0 ? 0.5 : 1 }}>
              {busy ? 'Creating…' : 'Create plan'}
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
