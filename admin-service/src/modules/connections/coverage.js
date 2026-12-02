const radians = (degrees) => degrees * Math.PI / 180;

export function isWithinCoverage(area, latitude, longitude) {
  const { coverageLatitude, coverageLongitude, coverageRadiusMeters } = area;
  if (![coverageLatitude, coverageLongitude, coverageRadiusMeters, latitude, longitude].every(Number.isFinite)) return false;
  const lat = radians(latitude - coverageLatitude);
  const lng = radians(longitude - coverageLongitude);
  const a = Math.sin(lat / 2) ** 2 +
    Math.cos(radians(coverageLatitude)) * Math.cos(radians(latitude)) * Math.sin(lng / 2) ** 2;
  return 12742000 * Math.asin(Math.sqrt(Math.min(1, a))) <= coverageRadiusMeters;
}
