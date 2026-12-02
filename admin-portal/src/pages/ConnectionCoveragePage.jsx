import { useEffect, useRef } from 'react';
import { ArrowLeft, ArrowRight, Check, CircleAlert, MapPin, Router } from 'lucide-react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { CityMark } from '../components/CityMark.jsx';
import { ConnectionLayout } from '../components/ConnectionLayout.jsx';
import { connectionPath, coverageCities, firstBill, rupees, speed, useConnectionOptions } from '../lib/publicConnections.js';

export function ConnectionCoveragePage() {
  const { packageId } = useParams();
  const [search, setSearch] = useSearchParams();
  const heading = useRef(null);
  const options = useConnectionOptions();
  const areas = options.data?.areas ?? [];
  const packages = options.data?.packages ?? [];
  const requestedArea = areas.find((item) => String(item.id) === search.get('area'));
  const requestedCity = search.get('city') ?? requestedArea?.city;
  const city = coverageCities.includes(requestedCity) ? requestedCity : '';
  const cityAreas = areas.filter((item) => item.city === city);
  const area = requestedArea?.city === city ? requestedArea : null;
  const plan = packages.find((item) => String(item.id) === packageId);
  const loadingError = options.isError && !options.data;
  const ready = Boolean(area && (packageId ? plan : packages.length));

  useEffect(() => { heading.current?.focus(); }, []);

  function chooseCity(nextCity) {
    if (nextCity === city) return;
    setSearch({ city: nextCity }, { replace: true, preventScrollReset: true });
  }

  return <ConnectionLayout>
    <section className="connection-apply-page connection-coverage-page">
      <Link className="connection-apply-back" to="/"><ArrowLeft size={17} aria-hidden="true"/> Back to home</Link>
      <ol className="connection-steps" aria-label="Application progress">
        <li aria-current="step"><span>1</span> Coverage</li>
        <li><span>2</span> Application details</li>
      </ol>
      <div className="connection-application">
        <div className="connection-form connection-city-form">
          <h1 ref={heading} tabIndex={-1}>Where do you need internet?</h1>
          <p className="connection-apply-intro">Choose your city and area. You can pin your installation address in the next step.</p>
          {options.isPending ? <p role="status">Loading coverage…</p> : null}
          {loadingError ? <div className="connection-notice" role="alert">
            <CircleAlert size={20} aria-hidden="true"/>
            <div>Coverage couldn’t be loaded.<button className="connection-text-button" type="button" onClick={() => options.refetch()}>Try again</button></div>
          </div> : null}
          {options.data ? <>
            <fieldset className="connection-city-fieldset">
              <legend>City</legend>
              <div className="connection-city-grid">
                {coverageCities.map((name) => {
                  const hasCoverage = areas.some((item) => item.city === name);
                  return <label className="connection-city-option" key={name}>
                    <input type="radio" name="connection-city" value={name} checked={city === name} onChange={() => chooseCity(name)}/>
                    <CityMark city={name} plain />
                    <strong>{name}</strong>
                    <small>{hasCoverage ? 'Areas available' : 'No listed areas'}</small>
                  </label>;
                })}
              </div>
            </fieldset>
            {cityAreas.length ? <label className="connection-area-field">Area / sector
              <select className="connection-control" value={area?.id ?? ''} onChange={(event) => {
                const areaId = event.target.value;
                setSearch(areaId ? { city, area: areaId } : { city }, { replace: true, preventScrollReset: true });
              }}>
                <option value="">Select your area / sector</option>
                {cityAreas.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
              </select>
            </label> : city ? <div className="connection-notice" role="status">
              <MapPin size={20} aria-hidden="true"/>
              <div><strong>No areas are accepting online applications in {city} yet.</strong>
                <button className="connection-text-button" type="button" disabled={options.isFetching} onClick={() => options.refetch()}>
                  {options.isFetching ? 'Checking coverage…' : 'Check again'}
                </button>
              </div>
            </div> : null}
            {area ? <p className="connection-area-confirmed" role="status"><Check size={17} aria-hidden="true"/> {area.name} is in the service area.</p> : null}
            {packageId && !plan ? <p className="connection-error" role="status">This plan is unavailable. <Link className="connection-inline-link" to="/#packages">Choose another plan</Link>.</p>
              : !packages.length ? <p role="status">No internet plans are available for new connections right now.</p> : null}
          </> : null}
          {plan ? <div className="connection-chosen-plan">
            <Router size={21} aria-hidden="true"/>
            <div><strong>{plan.name}</strong><p>{speed(plan.downloadKbps)} Mbps download · {rupees(firstBill(plan))} first invoice</p></div>
          </div> : null}
          <div className="connection-city-actions">
            {ready ? <Link className="connection-button" to={connectionPath({ packageId, areaId: area.id, details: true })}>Continue <ArrowRight size={18} aria-hidden="true"/></Link>
              : <button className="connection-button" type="button" disabled>Continue <ArrowRight size={18} aria-hidden="true"/></button>}
          </div>
        </div>
      </div>
    </section>
  </ConnectionLayout>;
}
