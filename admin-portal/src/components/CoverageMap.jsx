import { lazy, Suspense } from 'react';
import './coverage-map.css';

const LeafletCoverageMap = lazy(() => import('./LeafletCoverageMap.jsx'));

export function pinFromFields(lat, lng) {
  if (lat === '' || lng === '' || lat == null || lng == null) return null;
  const latitude = Number(lat);
  const longitude = Number(lng);
  return Number.isFinite(latitude) && Math.abs(latitude) <= 90 && Number.isFinite(longitude) && Math.abs(longitude) <= 180
    ? { latitude, longitude } : null;
}

export function isPinInCoverage(center, pin, radiusMeters) {
  const [latitude, longitude] = center;
  const radians = (degrees) => degrees * Math.PI / 180;
  const lat = radians(pin.latitude - latitude);
  const lng = radians(pin.longitude - longitude);
  const a = Math.sin(lat / 2) ** 2 +
    Math.cos(radians(latitude)) * Math.cos(radians(pin.latitude)) * Math.sin(lng / 2) ** 2;
  return 12742000 * Math.asin(Math.sqrt(Math.min(1, a))) <= radiusMeters;
}

export function CoverageMap(props) {
  return <Suspense fallback={<div className="coverage-map-canvas coverage-map-loading" role="status">Loading map…</div>}>
    <LeafletCoverageMap {...props}/>
  </Suspense>;
}
