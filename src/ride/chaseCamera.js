// Kamera orang ketiga di belakang & atas naga. Pegas teredam-kritis pada SUDUT (arah pandang mengelilingi
// naga) dan tinggi, bukan pada posisi dunia — jadi kamera tidak tertinggal saat naga melaju kencang, tapi
// tetap sedikit terlambat saat naga berbelok (terasa berat). Seret mouse = memutar pandangan (`look`).

const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

/** Pegas teredam kritis 1D: x mengejar target dengan frekuensi ω. */
function spring(x, v, target, w, dt) {
  const d = x - target;
  const e = Math.exp(-w * dt);
  const nx = (d + (v + w * d) * dt) * e;
  const nv = (v - w * (v + w * d) * dt) * e;
  return [target + nx, nv];
}

export function createChaseCamera({ distance = 14, height = 4.5, stiffness = 4, baseFov = 50, fastFov = 62, cruise = 12, maxSpeed = 26 } = {}) {
  let yaw = null, yawV = 0, rise = 0, riseV = 0, fov = baseFov;
  const out = { position: [0, 0, 0], target: [0, 0, 0], fov };

  function update(s, look = { yaw: 0, pitch: 0 }, dt = 1 / 60) {
    // arah kamera: di belakang naga (heading + π) diputar oleh seretan
    const want = s.heading + (look.yaw ?? 0);
    if (yaw === null) yaw = want;
    // kejar lewat jalan terpendek
    const [ny, nv] = spring(0, yawV, wrap(want - yaw), stiffness, dt);
    yaw += ny; yawV = nv;
    yaw = wrap(yaw);
    // seretan vertikal + sedikit mengikuti hidung naga (naik → kamera sedikit lebih rendah)
    const wantRise = clamp((look.pitch ?? 0) - (s.pitch ?? 0) * 0.35, -0.35, 0.7);
    [rise, riseV] = spring(rise, riseV, wantRise, stiffness, dt);
    const fx = Math.sin(yaw), fz = Math.cos(yaw);
    const h = distance * Math.cos(rise), up = height + distance * Math.sin(rise);
    const p = s.position;
    out.position[0] = p.x - fx * h; out.position[1] = p.y + up; out.position[2] = p.z - fz * h;
    // titik pandang sedikit di depan naga
    const ahead = 4;
    out.target[0] = p.x + Math.sin(s.heading) * ahead; out.target[1] = p.y + 1; out.target[2] = p.z + Math.cos(s.heading) * ahead;
    // pandangan melebar saat melaju
    const k = clamp((s.speed - cruise) / (maxSpeed - cruise), 0, 1);
    fov += (baseFov + (fastFov - baseFov) * k - fov) * (1 - Math.exp(-2 * dt));
    out.fov = fov;
    return out;
  }
  return { update, reset() { yaw = null; yawV = 0; rise = 0; riseV = 0; fov = baseFov; } };
}
