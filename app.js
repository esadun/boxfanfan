(() => {
  "use strict";

  const SPEEDS = ["off", "low", "medium", "high"];
  const LABEL = { off: "Off", low: "Low", medium: "Medium", high: "High" };
  const SPIN = { off: 0, low: 1.6, medium: 2.5, high: 3.6 }; // visual rev/s
  const KNOB = { off: 180, low: 270, medium: 360, high: 450 };
  const STATUS = {
    off: "Fan is off. Jim is awake. Somewhere, he is uneasy.",
    low: "Speed 1. A gentle breeze. Like a hotel fan that's trying its best.",
    medium: "Speed 2. The sweet spot. Jim's eyelids are getting heavy.",
    high: "Speed 3. Full Jim. Neighbors can't hear you. You can't hear neighbors.",
  };

  const $ = (s) => document.querySelector(s);
  const audio = $("#audio");
  const wrap = $("#fanToggle");
  const statusEl = $("#status");
  const buttons = [...document.querySelectorAll(".speeds button")];
  const knob = $("#knob");

  let speed = "off";
  let lastOnSpeed = "medium";

  // ---------- grille spokes ----------
  const spokes = $("#spokes");
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    const l = document.createElementNS("http://www.w3.org/2000/svg", "line");
    l.setAttribute("x1", 200 + Math.cos(a) * 42);
    l.setAttribute("y1", 222 + Math.sin(a) * 42);
    l.setAttribute("x2", 200 + Math.cos(a) * 166);
    l.setAttribute("y2", 222 + Math.sin(a) * 166);
    spokes.appendChild(l);
  }

  // ---------- blade animation (with spin-up / spin-down inertia) ----------
  const blades = $("#blades");
  const bladeSet = $("#bladeSet");
  const ghost = $("#ghost");
  const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
  let angle = 0, omega = 0, lastT = 0, rafId = 0;

  function frame(t) {
    const dt = Math.min(0.05, (t - (lastT || t)) / 1000);
    lastT = t;
    const target = reduceMotion ? 0 : SPIN[speed];
    // spin up briskly, coast down slowly like a real fan
    const k = target > omega ? 1.6 : 0.55;
    omega += (target - omega) * (1 - Math.exp(-k * dt));
    if (Math.abs(target - omega) < 0.002) omega = target;
    angle = (angle + omega * 360 * dt) % 360;
    blades.setAttribute("transform", `rotate(${angle.toFixed(2)} 200 222)`);
    const blur = Math.min(1, omega / 3.6);
    bladeSet.setAttribute("opacity", (1 - blur * 0.55).toFixed(3));
    ghost.setAttribute("opacity", (blur * 0.22).toFixed(3));
    if (omega === 0 && target === 0) { rafId = 0; lastT = 0; return; }
    rafId = requestAnimationFrame(frame);
  }
  const kick = () => { if (!rafId) rafId = requestAnimationFrame(frame); };

  // ---------- audio ----------
  function srcFor(s) { return `audio/fan-${s}.wav`; }

  function setSpeed(next, { fromSystem = false } = {}) {
    speed = next;
    if (next !== "off") lastOnSpeed = next;

    buttons.forEach((b) => b.setAttribute("aria-checked", String(b.dataset.speed === next)));
    knob.style.transform = `rotate(${KNOB[next]}deg)`;
    document.body.classList.toggle("is-on", next !== "off");
    statusEl.textContent = STATUS[next];
    kick();

    if (next === "off") {
      if (!fromSystem) audio.pause();
      endsAt = 0; renderTimer();
      updateSession();
      return;
    }
    const want = new URL(srcFor(next), location.href).href;
    if (audio.src !== want) audio.src = want;
    const p = audio.play();
    if (p && p.catch) p.catch((err) => {
      if (err && err.name === "AbortError") return; // superseded by a newer speed change
      statusEl.textContent = "Your browser blocked the fan. Tap a speed again to start it.";
      console.warn(err);
      setSpeedUIOnly("off");
    });
    if (!endsAt) armTimer();
    updateSession();
  }

  function setSpeedUIOnly(s) {
    speed = s;
    buttons.forEach((b) => b.setAttribute("aria-checked", String(b.dataset.speed === s)));
    knob.style.transform = `rotate(${KNOB[s]}deg)`;
    document.body.classList.toggle("is-on", s !== "off");
    kick();
  }

  buttons.forEach((b) => b.addEventListener("click", () => setSpeed(b.dataset.speed)));
  wrap.addEventListener("click", () => setSpeed(speed === "off" ? lastOnSpeed : "off"));

  // Keep UI honest if the OS pauses us (phone call, headphones unplugged, etc.)
  audio.addEventListener("pause", () => {
    if (speed !== "off" && !audio.ended) {
      setSpeedUIOnly("off");
      statusEl.textContent = "The fan was paused. Jim felt that disturbance in his sleep.";
      updateSession();
    }
  });
  audio.addEventListener("play", () => {
    if (speed === "off") { setSpeedUIOnly(lastOnSpeed); statusEl.textContent = STATUS[lastOnSpeed]; }
    updateSession();
  });

  // ---------- Media Session (lock screen controls) ----------
  const ms = "mediaSession" in navigator ? navigator.mediaSession : null;
  function updateSession() {
    if (!ms) return;
    const s = speed === "off" ? lastOnSpeed : speed;
    try {
      ms.metadata = new MediaMetadata({
        title: `Box Fan · Speed ${SPEEDS.indexOf(s)} (${LABEL[s]})`,
        artist: "OnlyBoxFan.com",
        album: "Jim's Sleep Sessions",
        artwork: [
          { src: "img/icon-512.png", sizes: "512x512", type: "image/png" },
          { src: "img/icon-192.png", sizes: "192x192", type: "image/png" },
        ],
      });
      ms.playbackState = speed === "off" ? "paused" : "playing";
    } catch (e) { /* older browsers */ }
  }
  if (ms) {
    const h = (a, fn) => { try { ms.setActionHandler(a, fn); } catch (e) {} };
    h("play", () => setSpeed(lastOnSpeed));
    h("pause", () => setSpeed("off"));
    h("stop", () => setSpeed("off"));
    h("nexttrack", () => {
      const i = Math.max(1, SPEEDS.indexOf(speed === "off" ? lastOnSpeed : speed));
      setSpeed(SPEEDS[Math.min(3, i + 1)]);
    });
    h("previoustrack", () => {
      const i = Math.max(1, SPEEDS.indexOf(speed === "off" ? lastOnSpeed : speed));
      setSpeed(SPEEDS[Math.max(1, i - 1)]);
    });
    // A fan has no timeline. Seeking is meaningless. Disable it.
    h("seekto", null); h("seekbackward", null); h("seekforward", null);
  }

  // ---------- Fan Death Safety Timer ----------
  const timerSel = $("#timer");
  const timerLeft = $("#timerLeft");
  let endsAt = 0;

  function armTimer() {
    const mins = Number(timerSel.value);
    endsAt = mins && speed !== "off" ? Date.now() + mins * 60000 : 0;
    renderTimer();
  }
  function renderTimer() {
    if (!endsAt) {
      timerLeft.textContent = Number(timerSel.value) ? "Starts when the fan does." : "";
      return;
    }
    const left = Math.max(0, endsAt - Date.now());
    const m = Math.floor(left / 60000), s = Math.floor((left % 60000) / 1000);
    timerLeft.textContent = `Off in ${m}:${String(s).padStart(2, "0")}`;
  }
  function checkTimer() {
    if (endsAt && Date.now() >= endsAt) {
      endsAt = 0;
      setSpeed("off");
      statusEl.textContent = "Safety timer engaged. You have survived Fan Death. Congratulations.";
    }
    renderTimer();
  }
  timerSel.addEventListener("change", () => {
    armTimer();
    if (timerSel.value === "0") statusEl.textContent = "Jim Mode: the fan runs until sunrise, or the heat death of the universe.";
  });
  setInterval(checkTimer, 1000);
  audio.addEventListener("timeupdate", checkTimer); // fires even when timers are throttled
  renderTimer();

  // ---------- Odometer ----------
  const odo = $("#odo");
  const KEY = "bff-odometer-seconds";
  const load = () => { try { return Number(localStorage.getItem(KEY)) || 0; } catch (e) { return 0; } };
  let total = load(), lastTick = 0;
  function fmt(sec) {
    const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60);
    return h ? `${h} hr ${m} min` : `${m} minute${m === 1 ? "" : "s"}`;
  }
  odo.textContent = fmt(total);
  audio.addEventListener("timeupdate", () => {
    const now = Date.now();
    if (lastTick && !audio.paused) total += Math.min(5, (now - lastTick) / 1000);
    lastTick = now;
    odo.textContent = fmt(total);
    try { localStorage.setItem(KEY, String(Math.floor(total))); } catch (e) {}
  });
  audio.addEventListener("pause", () => { lastTick = 0; });

  // ---------- Fan Death risk assessment ----------
  $("#riskForm").addEventListener("submit", (e) => {
    e.preventDefault();
    const boxes = [...e.target.querySelectorAll("input")];
    const n = boxes.filter((b) => b.checked).length;
    const isJim = boxes[4].checked;
    const out = $("#riskOut");
    const lines = [
      "Risk: <strong>0%</strong>. Also, why do you have a fan if it's off?",
      "Risk: <strong>0%</strong>. Sleep well.",
      "Risk: <strong>0%</strong>. Your grandmother in Seoul may disagree.",
      "Risk: <strong>0%</strong>, scientifically. Emotionally? Turn on the timer.",
      "Risk: <strong>0%</strong>. But your hair will look incredible in the morning.",
      "Risk: <strong>0%</strong>. You are a legend.",
    ];
    out.innerHTML = isJim
      ? "Risk: <strong>0%</strong>. Jim is immune. Jim has been immune for years. The only real risk is leaving the fan at the hotel."
      : lines[n];
  });

  // ---------- Emergency Box Fan Locator ----------
  const threat = $("#threat");
  const levels = ["LOW", "GUARDED", "ELEVATED", "HIGH", "SEVERE"];
  let lvl = 2;
  setInterval(() => {
    if (threat.classList.contains("calm")) return;
    lvl = Math.max(1, Math.min(4, lvl + (Math.random() < 0.5 ? -1 : 1)));
    threat.textContent = levels[lvl];
  }, 4000);

  $("#locate").addEventListener("click", () => {
    const note = $("#locateNote");
    const open = (url) => { window.location.href = url; };
    const fallback = "https://www.google.com/maps/search/box+fan+near+me";
    if (!navigator.geolocation) return open(fallback);
    note.textContent = "Triangulating the nearest box fan…";
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const { latitude: la, longitude: lo } = pos.coords;
        threat.textContent = "HELP IS ON THE WAY";
        threat.classList.add("calm");
        note.textContent = "Box fans located. Opening the map…";
        open(`https://www.google.com/maps/search/box+fan/@${la.toFixed(4)},${lo.toFixed(4)},13z`);
      },
      () => {
        note.textContent = "No location? No problem. Opening a map anyway.";
        open(fallback);
      },
      { enableHighAccuracy: false, timeout: 8000, maximumAge: 600000 }
    );
  });

  // ---------- Subscribe (free, forever, to a fan) ----------
  const subBtn = $("#subBtn"), subNote = $("#subNote");
  const subMsgs = [
    "Subscribed. You now have exclusive access to: the fan. Scroll up.",
    "Unsubscribed. The fan doesn't mind. The fan is still on.",
  ];
  subBtn.addEventListener("click", () => {
    const on = subBtn.getAttribute("aria-pressed") !== "true";
    subBtn.setAttribute("aria-pressed", String(on));
    subBtn.textContent = on ? "Subscribed ✓" : "Subscribe · $0.00/month";
    subNote.textContent = subMsgs[on ? 0 : 1];
    if (on && speed === "off") setSpeed("high");
  });

  // ---------- The box fan cannot be unchecked ----------
  const fanCheck = $("#fanCheck");
  const nopes = [
    "Nice try.",
    "Absolutely not.",
    "Jim would sooner forget his pants.",
    "The fan is non-negotiable.",
    "We've been over this.",
  ];
  let nopeIdx = 0;
  fanCheck.addEventListener("change", () => {
    fanCheck.checked = true;
    const li = fanCheck.closest("li");
    li.classList.remove("shake"); void li.offsetWidth; li.classList.add("shake");
    let msg = li.querySelector(".nope");
    if (!msg) { msg = document.createElement("span"); msg.className = "nope"; li.appendChild(msg); }
    msg.textContent = nopes[nopeIdx++ % nopes.length];
  });
})();
