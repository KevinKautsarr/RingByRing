// Model terbang bergaya "menyetir": W/S mengatur laju, A/D membelok (naga memiring ke arah belokan),
// Space/Shift naik-turun. Arkade, bukan fisika: semua laju dihaluskan secara eksponensial supaya terasa
// berat dan lembut. Naga tidak pernah melayang diam (selalu ≥ minSpeed).
// Arah: heading radian mengelilingi +y, 0 = menghadap +z; maju = (sin h, 0, cos h).

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const ease = (rate, dt) => 1 - Math.exp(-rate * dt);

/**
 * @param {{position:{x,y,z}, heading?:number}} start
 * @param {{minSpeed?, cruise?, maxSpeed?, turnRate?, climbRate?, reducedMotion?}} opts
 */
export function createFlight({ position, heading = 0 }, {
  minSpeed = 6, cruise = 12, maxSpeed = 26, turnRate = 1.1, climbRate = 9, reducedMotion = false,
} = {}) {
  if (reducedMotion) maxSpeed = 16;
  const state = {
    position: { x: position.x, y: position.y, z: position.z },
    heading, pitch: 0, bank: 0, speed: cruise, flap: 0.35,
  };
  let vy = 0, yawRate = 0;
  const drift = { x: 0, y: 0, z: 0 }; // kecepatan tambahan dari dorongan batas, meluruh
  const pushAcc = { x: 0, y: 0, z: 0 };

  function step({ throttle = 0, turn = 0, climb = 0 }, dt, bounds) {
    if (!(dt > 0)) return state;
    dt = Math.min(dt, 0.1); // tab yang tertidur: jangan melompat jauh
    // laju: gas → maxSpeed, rem → minSpeed, lepas → kembali ke jelajah
    const want = throttle > 0 ? cruise + (maxSpeed - cruise) * throttle : cruise + (cruise - minSpeed) * throttle;
    state.speed += (want - state.speed) * ease(throttle ? 0.9 : 0.6, dt);
    state.speed = clamp(state.speed, minSpeed, maxSpeed);
    // belok & miring
    yawRate += (turn * turnRate - yawRate) * ease(4, dt);
    state.heading += yawRate * dt;
    const bankTo = clamp(turnRate * turn * state.speed / 20, -0.6, 0.6);
    state.bank += (bankTo - state.bank) * ease(3, dt);
    if (Math.abs(state.bank) < 1e-4 && !turn) state.bank = 0;
    // naik/turun; hidung mengikuti arah gerak
    vy += (climb * climbRate - vy) * ease(3, dt);
    state.pitch = Math.atan2(vy, state.speed);
    // kepakan: kuat saat menambah laju / naik, hampir nol saat meluncur turun
    const flapTo = clamp(0.35 + 0.5 * Math.max(0, throttle) + 0.5 * Math.max(0, climb) - 0.4 * Math.max(0, -climb), 0, 1);
    state.flap += (flapTo - state.flap) * ease(2.5, dt);

    // kecepatan: maju + vertikal + dorongan batas
    if (bounds) {
      bounds.push(state.position, pushAcc);
      drift.x += pushAcc.x * dt; drift.y += pushAcc.y * dt; drift.z += pushAcc.z * dt;
      // dorongan mendatar membelokkan naga dengan lembut menjauhi batas (bukan dinding yang menahan)
      const ph = Math.hypot(pushAcc.x, pushAcc.z);
      if (ph > 0.5) {
        let dh = Math.atan2(pushAcc.x, pushAcc.z) - state.heading;
        dh = Math.atan2(Math.sin(dh), Math.cos(dh));
        state.heading += dh * ease(Math.min(2.2, ph / 20), dt);
      }
    }
    const fx = Math.sin(state.heading), fz = Math.cos(state.heading);
    const k = Math.exp(-1.5 * dt);
    drift.x *= k; drift.y *= k; drift.z *= k;
    let vx = fx * state.speed + drift.x, vz = fz * state.speed + drift.z, v = vy + drift.y;
    const p = state.position;
    p.x += vx * dt; p.y += v * dt; p.z += vz * dt;
    if (!bounds) return state;
    bounds.resolve(p);
    const n = p.normal;
    delete p.normal;
    if (n) {
      // menyentuh: buang komponen kecepatan yang menembus permukaan, lalu luncurkan sepanjang permukaan
      const into = vx * n.x + v * n.y + vz * n.z;
      if (into < 0) {
        vx -= into * n.x; v -= into * n.y; vz -= into * n.z;
        if (n.y > 0.5 && vy < 0) vy = 0; // tanah: berhenti menukik
        if (n.y < -0.5 && vy > 0) vy = 0; // plafon
        for (const key of ['x', 'y', 'z']) { const d = drift[key] * n[key]; if (d < 0) drift[key] -= d; }
        // arah hadap berputar ke arah luncuran (sisa kecepatan mendatar)
        const h = Math.hypot(vx, vz);
        if (h > 0.5) {
          let dh = Math.atan2(vx, vz) - state.heading;
          dh = Math.atan2(Math.sin(dh), Math.cos(dh));
          state.heading += dh * ease(3, dt);
        }
        // gesekan kecil saat menggesek batu, tetap ≥ minSpeed
        state.speed = Math.max(minSpeed, state.speed - Math.min(1, -into / (state.speed || 1)) * 4 * dt);
      }
    }
    return state;
  }

  return { state, step, get maxSpeed() { return maxSpeed; } };
}
