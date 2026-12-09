// Pure-JS solar elevation, sunrise, and sunset calculator (NOAA simplified algorithm).

const DEG2RAD = Math.PI / 180;
const RAD2DEG = 180 / Math.PI;

function dayOfYear(date) {
  const start = new Date(date.getFullYear(), 0, 0);
  const diff = date - start + (start.getTimezoneOffset() - date.getTimezoneOffset()) * 60000;
  return Math.floor(diff / 86400000);
}

function formatClock(hoursDecimal) {
  if (hoursDecimal == null || Number.isNaN(hoursDecimal)) return "--:--";
  const totalMins = Math.round(((hoursDecimal % 24) + 24) % 24 * 60);
  const h24 = Math.floor(totalMins / 60) % 24;
  const m = totalMins % 60;
  const period = h24 >= 12 ? "PM" : "AM";
  const h12 = h24 % 12 || 12;
  return `${h12}:${String(m).padStart(2, "0")} ${period}`;
}

export function estimateFallbackCoords() {
  // Approximate longitude from timezone offset; default mid-northern latitude.
  const offsetHours = -new Date().getTimezoneOffset() / 60;
  return {
    lat: 40.7,
    lon: Math.max(-180, Math.min(180, offsetHours * 15)),
    source: "timezone",
  };
}

export function computeSunState(date, lat, lon) {
  const n = dayOfYear(date);
  const utcHours =
    date.getUTCHours() +
    date.getUTCMinutes() / 60 +
    date.getUTCSeconds() / 3600;

  // Fractional year (radians)
  const gamma = ((2 * Math.PI) / 365) * (n - 1 + (utcHours - 12) / 24);

  // Equation of time (minutes) and solar declination (radians)
  const eqTime =
    229.18 *
    (0.000075 +
      0.001868 * Math.cos(gamma) -
      0.032077 * Math.sin(gamma) -
      0.014615 * Math.cos(2 * gamma) -
      0.040849 * Math.sin(2 * gamma));

  const decl =
    0.006918 -
    0.399912 * Math.cos(gamma) +
    0.070257 * Math.sin(gamma) -
    0.006758 * Math.cos(2 * gamma) +
    0.000907 * Math.sin(2 * gamma) -
    0.002697 * Math.cos(3 * gamma) +
    0.00148 * Math.sin(3 * gamma);

  const tzOffsetMin = -date.getTimezoneOffset();
  const localSolarTimeMin =
    ((utcHours * 60 + eqTime + 4 * lon + 1440) % 1440);
  const hourAngleDeg = localSolarTimeMin / 4 - 180;
  const hourAngle = hourAngleDeg * DEG2RAD;
  const latRad = lat * DEG2RAD;

  const cosZenith = Math.max(
    -1,
    Math.min(
      1,
      Math.sin(latRad) * Math.sin(decl) +
        Math.cos(latRad) * Math.cos(decl) * Math.cos(hourAngle)
    )
  );
  const zenithDeg = Math.acos(cosZenith) * RAD2DEG;
  const elevationDeg = 90 - zenithDeg;

  // Sunrise / sunset hour angle for -0.833 deg (refraction + solar disc)
  const cosHa =
    Math.cos(90.833 * DEG2RAD) / (Math.cos(latRad) * Math.cos(decl)) -
    Math.tan(latRad) * Math.tan(decl);

  let sunriseLocalHours = null;
  let sunsetLocalHours = null;
  if (cosHa >= -1 && cosHa <= 1) {
    const haDeg = Math.acos(cosHa) * RAD2DEG;
    const sunriseUtcMin = 720 - 4 * (lon + haDeg) - eqTime;
    const sunsetUtcMin = 720 - 4 * (lon - haDeg) - eqTime;
    sunriseLocalHours = (sunriseUtcMin + tzOffsetMin) / 60;
    sunsetLocalHours = (sunsetUtcMin + tzOffsetMin) / 60;
  }

  // Smooth continuous factors for lighting:
  // daylight: 0 at <= -8 deg, 1 at >= +15 deg
  const tDay = Math.max(0, Math.min(1, (elevationDeg + 8) / 23));
  const daylight = tDay * tDay * (3 - 2 * tDay);

  // goldenHour peaks around 0..+8 deg elevation
  const goldenDist = Math.abs(elevationDeg - 2.5) / 9.5;
  const goldenHour = Math.max(0, 1 - goldenDist * goldenDist);

  let phase = "Daylight";
  if (elevationDeg < -6) {
    phase = "Night";
  } else if (elevationDeg < 0) {
    phase = hourAngleDeg < 0 ? "Dawn Twilight" : "Dusk Twilight";
  } else if (elevationDeg < 10) {
    phase = hourAngleDeg < 0 ? "Sunrise" : "Golden Hour";
  }

  return {
    elevationDeg,
    daylight,
    goldenHour,
    phase,
    isDark: elevationDeg < 0,
    sunriseText: formatClock(sunriseLocalHours),
    sunsetText: formatClock(sunsetLocalHours),
  };
}
