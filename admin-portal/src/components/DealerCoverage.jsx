import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { api } from '../lib/api.js';
import { CoverageMap, pinFromFields } from './CoverageMap.jsx';

const cityCenters = {
  Islamabad: [33.6938, 73.0652],
  Rawalpindi: [33.5651, 73.0169],
  Karachi: [24.8607, 67.0011],
};

function CoverageEditor({ dealerId, area, branches, onSave }) {
  const initialPin = pinFromFields(area.coverageLatitude, area.coverageLongitude);
  const [center] = useState(() => initialPin ? [initialPin.latitude, initialPin.longitude] : cityCenters[area.city]);
  const [latitude, setLatitude] = useState(area.coverageLatitude ?? '');
  const [longitude, setLongitude] = useState(area.coverageLongitude ?? '');
  const [radius, setRadius] = useState(area.coverageRadiusMeters ?? 750);
  const [branchId, setBranchId] = useState(area.branchId ?? '');
  const [active, setActive] = useState(area.isActive);
  const pin = pinFromFields(latitude, longitude);
  const availableBranches = branches.filter((item) => item.isActive && item.city === area.city);
  const result = useMutation({
    mutationFn: () => api.patch(`/dealers/${dealerId}/areas/${area.id}/coverage`, {
      branchId: Number(branchId), coverageLatitude: pin.latitude, coverageLongitude: pin.longitude,
      coverageRadiusMeters: Number(radius), isActive: active,
    }),
    onSuccess: onSave,
  });

  return <form className="stack" onSubmit={(event) => {
    event.preventDefault();
    if (pin && !result.isPending) result.mutate();
  }}>
    <p>Set the coverage centre and radius for this area. The selected branch serves this dealer area.</p>
    {center ? <CoverageMap center={center} radiusMeters={Number(radius)} pin={pin} circleAtPin
      onChange={(point) => { setLatitude(point.latitude); setLongitude(point.longitude); }} label={`Set coverage centre for ${area.name}`}/> : null}
    <div className="form-grid">
      <label>Centre latitude<input type="number" min="-90" max="90" step="any" required value={latitude} onChange={(event) => setLatitude(event.target.value)}/></label>
      <label>Centre longitude<input type="number" min="-180" max="180" step="any" required value={longitude} onChange={(event) => setLongitude(event.target.value)}/></label>
      <label>Coverage radius (metres)<input type="number" min="50" max="20000" step="1" required value={radius} onChange={(event) => setRadius(event.target.value)}/></label>
      <label>Serving branch<select required value={branchId} onChange={(event) => setBranchId(event.target.value)}>
        <option value="">Select a branch in {area.city}</option>
        {availableBranches.map((branch) => <option value={branch.id} key={branch.id}>{branch.name}</option>)}
      </select></label>
      <label>Service area status<select value={String(active)} onChange={(event) => setActive(event.target.value === 'true')}>
        <option value="true">Open</option><option value="false">Closed</option>
      </select></label>
    </div>
    {!availableBranches.length ? <p role="status">Create an active branch in {area.city} before saving coverage.</p> : null}
    {result.isError ? <p role="alert" className="form-error">{result.error.response?.data?.message || 'Coverage could not be saved.'}</p> : null}
    {result.isSuccess ? <p role="status">Coverage saved.</p> : null}
    <button className="primary" disabled={!pin || !availableBranches.length || result.isPending}>Save coverage</button>
  </form>;
}

export function DealerCoverage({ dealerId, areas, branches, onSave }) {
  const [openId, setOpenId] = useState(null);
  return <section className="dealer-coverage" aria-labelledby="dealer-coverage-title">
    <h3 id="dealer-coverage-title">Dealer coverage</h3>
    {areas.length ? areas.map((area) => <details key={area.id} open={openId === area.id}
      onToggle={(event) => {
        const isOpen = event.currentTarget.open;
        setOpenId((previous) => isOpen ? area.id : previous === area.id ? null : previous);
      }}>
      <summary>{area.name}, {area.city} · {area.coverageRadiusMeters ? (area.isActive ? `${area.coverageRadiusMeters} m` : 'Closed') : 'Coverage not configured'}</summary>
      {openId === area.id ? <CoverageEditor dealerId={dealerId} area={area} branches={branches} onSave={onSave}/> : null}
    </details>) : <p>Create an area to set geographic coverage.</p>}
  </section>;
}
