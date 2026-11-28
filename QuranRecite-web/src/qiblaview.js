// The Qibla tab: the bearing from the saved location, and a live compass where the phone has one.
import { qiblaBearing, distanceToKaaba } from './qibla.js';
import { savedLocation, requestLocation, onLocation } from './location.js';

const $ = (id) => document.getElementById(id);

export function initQibla() {
  let bearing = null;
  let heading = null;
  let roseAngle = 0; // unwrapped, so the dial always turns the short way (359° -> 1° is a 2° turn, not 358°)

  function render() {
    const loc = savedLocation();
    if (!loc) {
      bearing = null;
      $('qiblaInfo').textContent = 'Tap “Use my location” to find the Qibla.';
      $('needle').style.transform = 'rotate(180deg)';
      return;
    }
    bearing = qiblaBearing(loc.lat, loc.lng);
    const km = Math.round(distanceToKaaba(loc.lat, loc.lng));
    $('qiblaInfo').textContent = `Qibla: ${bearing.toFixed(1)}° from true north · ${km.toLocaleString()} km to the Ka'bah`;
    draw();
  }

  // The needle points to the Qibla on the dial (its 0° is straight down, so +180°); the dial turns with the phone.
  function draw() {
    if (bearing === null) return;
    $('needle').style.transform = `rotate(${bearing + 180}deg)`;
    if (heading !== null) {
      roseAngle += ((((-heading - roseAngle) % 360) + 540) % 360) - 180;
      $('rose').style.transform = `rotate(${roseAngle}deg)`;
    }
    if (heading !== null) {
      const off = ((bearing - heading + 540) % 360) - 180;
      $('dial').classList.toggle('aligned', Math.abs(off) < 5);
      $('compassNote').textContent = Math.abs(off) < 5 ? '✓ You are facing the Qibla.' : `Turn ${off > 0 ? 'right' : 'left'} ${Math.abs(Math.round(off))}°.`;
    }
  }

  function onOrientation(e) {
    let h = null;
    if (typeof e.webkitCompassHeading === 'number') h = e.webkitCompassHeading; // iOS: degrees from north
    else if (e.absolute && typeof e.alpha === 'number') h = (360 - e.alpha) % 360; // Android: absolute orientation
    if (h === null) return;
    heading = h;
    draw();
  }

  $('startCompass').onclick = async () => {
    try {
      if (typeof DeviceOrientationEvent !== 'undefined' && typeof DeviceOrientationEvent.requestPermission === 'function') {
        const answer = await DeviceOrientationEvent.requestPermission(); // iOS asks, inside the tap
        if (answer !== 'granted') { $('compassNote').textContent = 'Motion access was not allowed, so only the bearing is shown.'; return; }
      }
      window.addEventListener('deviceorientationabsolute', onOrientation);
      window.addEventListener('deviceorientation', onOrientation);
      $('compassNote').textContent = 'Compass on. Hold the phone flat.';
      setTimeout(() => { if (heading === null) $('compassNote').textContent = 'This device gave no compass reading: use the bearing above with a compass.'; }, 3000);
    } catch {
      $('compassNote').textContent = 'This browser has no compass: use the bearing above with a compass.';
    }
  };
  $('qiblaLocation').onclick = async () => {
    try { await requestLocation(); } catch (e) { $('qiblaInfo').textContent = e.message; }
  };
  onLocation(render);
  render();
}
