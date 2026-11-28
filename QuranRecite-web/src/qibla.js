// The Qibla: the initial great-circle bearing from the learner's place to the Ka'bah, computed on the device.
export const KAABA = { lat: 21.4225, lng: 39.8262 };

/** Degrees clockwise from true north. */
export function qiblaBearing(lat, lng) {
  const r = (d) => (d * Math.PI) / 180;
  const dLng = r(KAABA.lng - lng);
  const y = Math.sin(dLng);
  const x = Math.cos(r(lat)) * Math.tan(r(KAABA.lat)) - Math.sin(r(lat)) * Math.cos(dLng);
  return ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
}

/** Great-circle distance to the Ka'bah in km. */
export function distanceToKaaba(lat, lng) {
  const r = (d) => (d * Math.PI) / 180;
  const a = Math.sin(r(KAABA.lat - lat) / 2) ** 2 + Math.cos(r(lat)) * Math.cos(r(KAABA.lat)) * Math.sin(r(KAABA.lng - lng) / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(a));
}
