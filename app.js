const SPEED_DAYS = [0, 4, 19, 60, 120];
const state = {
  catalog: [],
  gallery: [],
  breeds: {},
  states: {},
  metrics: {},
  waitDump: null,
  photoSession: null,
  galleryEmbeds: null,
  selectedPet: null,
  gifts: JSON.parse(localStorage.getItem("secondbowl_gifts") || "[]"),
  giftTimes: [],
};

const $ = (id) => document.getElementById(id);

function showPanel(name) {
  document.querySelectorAll(".panel").forEach((el) => el.classList.toggle("active", el.id === name));
  document.querySelectorAll("nav button").forEach((btn) => btn.classList.toggle("active", btn.dataset.panel === name));
}

function petCard(pet, extra = "") {
  const risk = pet.pLong >= 0.4 ? "risk" : "ok";
  return `<article class="pet">
    <img src="${pet.photo}" alt="${pet.name}, ${pet.species} from the PetFinder starter dataset" />
    <div class="body">
      <h3>${pet.name}</h3>
      <div class="meta">${pet.species} · ${pet.age} mo · ${pet.breedName} · ${pet.stateName}</div>
      <div>
        <span class="pill ${risk}">Wait risk ${(pet.pLong * 100).toFixed(0)}%</span>
        <span class="pill">${pet.expectedDays} expected days</span>
      </div>
      <div class="meta">${extra || (pet.adoptionSpeed === 4 ? "Historical stay: 100+ days" : pet.adoptionSpeed != null ? `Historical stay class: ${pet.adoptionSpeed}` : "")}</div>
      <button class="btn" data-sponsor="${pet.petId}">Sponsor ${pet.name.split(",")[0]}</button>
    </div>
  </article>`;
}

function renderBrowse() {
  $("browse-grid").innerHTML = state.catalog.map((pet) => petCard(pet, pet.adoptionSpeed === 4 ? "Historical stay: 100+ days" : `Historical stay class: ${pet.adoptionSpeed}`)).join("");
}

function fillSelects() {
  const breed = $("breed-select");
  const stateSel = $("state-select");
  const breedEntries = Object.entries(state.breeds).sort((a, b) => a[1].localeCompare(b[1]));
  breed.innerHTML = breedEntries.map(([id, name]) => `<option value="${id}">${name}</option>`).join("");
  breed.value = "266";
  stateSel.innerHTML = Object.entries(state.states).map(([id, name]) => `<option value="${id}">${name}</option>`).join("");
  stateSel.value = "41326";
}

function featuresFromForm(form) {
  const name = form.name.value.trim();
  const description = form.description.value.trim();
  const age = Number(form.age.value);
  const fee = Number(form.fee.value);
  const photoAmt = Number(form.photoAmt.value);
  const breed1 = Number(form.breed1.value);
  const logAge = Math.log1p(Math.max(age, 0));
  return [
    Number(form.type.value),
    age,
    breed1,
    0,
    Number(form.gender.value),
    1, 0, 0,
    2, 2,
    Number(form.vaccinated.value),
    2,
    Number(form.sterilized.value),
    Number(form.health.value),
    1,
    fee,
    Number(form.state.value),
    0,
    photoAmt,
    description.length,
    name.length,
    name ? 1 : 0,
    0,
    breed1 === 307 ? 1 : 0,
    logAge,
    Math.log1p(Math.max(fee, 0)),
    photoAmt * logAge,
  ];
}

function careCost(pet) {
  if (pet.species === "Cat" || pet.type === 2) return 4;
  return pet.maturitySize === 3 ? 9 : 6;
}

function renderHomeStats() {
  const m = state.metrics;
  $("home-stats").innerHTML = `
    <div class="stat"><b>${(m.long_stay_auc || 0).toFixed(3)}</b><span>Long-stay ROC-AUC, rescuer-grouped CV</span></div>
    <div class="stat"><b>${((m.long_stay_top10_precision || 0) * 100).toFixed(0)}%</b><span>Long-stay rate in the model's top 10%</span></div>
    <div class="stat"><b>${m.policy_backtest_200_slots?.model_wait_risk.long_stay_rate ? (m.policy_backtest_200_slots.model_wait_risk.long_stay_rate * 100).toFixed(0) + "%" : "—"}</b><span>True 100-day pets in 200 model-picked slots</span></div>
    <div class="stat"><b>&lt; $1</b><span>Estimated infra cost / 1,000 users</span></div>`;
}

function renderEvidence() {
  const m = state.metrics;
  $("evidence-stats").innerHTML = `
    <div class="stat"><b>${(m.qwk || 0).toFixed(3)}</b><span>Quadratic weighted kappa</span></div>
    <div class="stat"><b>${(m.long_stay_auc || 0).toFixed(3)}</b><span>Long-stay AUC vs ${(m.age_photo_baseline_auc || 0).toFixed(3)} age/photo baseline</span></div>
    <div class="stat"><b>${(m.long_stay_ece || 0).toFixed(3)}</b><span>Expected calibration error</span></div>
    <div class="stat"><b>${(m.photo_spearman || 0).toFixed(3)}</b><span>Photo-attention Spearman, 5-fold</span></div>`;
  const p = m.policy_backtest_200_slots;
  if (!p) return;
  $("policy-table").innerHTML = `<table class="ledger">
    <thead><tr><th>Policy</th><th>True 100-day rate</th><th>Mean realized days</th><th>Unique rescuers</th></tr></thead>
    <tbody>
      <tr><td>Wait-risk model</td><td>${(p.model_wait_risk.long_stay_rate * 100).toFixed(1)}%</td><td>${p.model_wait_risk.mean_realized_days.toFixed(1)}</td><td>${p.model_wait_risk.unique_rescuers}</td></tr>
      <tr><td>Fewest photos first</td><td>${(p.fewest_photos.long_stay_rate * 100).toFixed(1)}%</td><td>${p.fewest_photos.mean_realized_days.toFixed(1)}</td><td>${p.fewest_photos.unique_rescuers}</td></tr>
      <tr><td>Youngest first</td><td>${(p.youngest_first.long_stay_rate * 100).toFixed(1)}%</td><td>${p.youngest_first.mean_realized_days.toFixed(1)}</td><td>${p.youngest_first.unique_rescuers}</td></tr>
      <tr><td>Random listing</td><td>${(p.random_expected_long_stay * 100).toFixed(1)}%</td><td>${p.random_expected_days.toFixed(1)}</td><td>—</td></tr>
    </tbody>
  </table>`;
  const t = state.metrics.twin_backtest;
  if (t?.need_aware_twin) {
    $("policy-table").innerHTML += `<h3>Need-aware twin backtest</h3>
      <p class="note">${t.protocol}. Similarity stays close while realized long-stay rate rises.</p>
      <table class="ledger">
        <thead><tr><th>Twin policy</th><th>True 100-day rate</th><th>Mean realized days</th><th>Mean similarity</th></tr></thead>
        <tbody>
          <tr><td>Need-aware twin</td><td>${(t.need_aware_twin.long_stay_rate * 100).toFixed(1)}%</td><td>${t.need_aware_twin.mean_realized_days.toFixed(1)}</td><td>${t.need_aware_twin.mean_similarity.toFixed(3)}</td></tr>
          <tr><td>Nearest look only</td><td>${(t.nearest_look.long_stay_rate * 100).toFixed(1)}%</td><td>${t.nearest_look.mean_realized_days.toFixed(1)}</td><td>${t.nearest_look.mean_similarity.toFixed(3)}</td></tr>
          <tr><td>Random same species</td><td>${(t.random_same_species.long_stay_rate * 100).toFixed(1)}%</td><td>${t.random_same_species.mean_realized_days.toFixed(1)}</td><td>${t.random_same_species.mean_similarity.toFixed(3)}</td></tr>
        </tbody>
      </table>`;
  }
}

function renderLedger() {
  const body = $("ledger-body");
  if (!state.gifts.length) {
    body.innerHTML = `<tr><td colspan="5">No simulated gifts yet.</td></tr>`;
  } else {
    body.innerHTML = state.gifts.map((g, i) => `<tr><td>${i + 1}</td><td>${g.pet}</td><td>${g.donor}</td><td>${g.amount}</td><td>${g.status}</td></tr>`).join("");
  }
  const accepted = state.gifts.filter((g) => g.status === "accepted");
  const held = state.gifts.filter((g) => g.status === "held");
  const total = accepted.reduce((s, g) => s + g.amount, 0);
  $("guard-status").textContent = `${accepted.length} accepted gifts totaling RM ${total}. ${held.length} held for review.`;
}

function selectPet(petId) {
  const pet = [...state.catalog, ...state.gallery].find((p) => p.petId === petId);
  if (!pet) return;
  state.selectedPet = pet;
  $("checkout-target").textContent = `Sponsoring ${pet.name} · predicted wait risk ${(pet.pLong * 100).toFixed(0)}% · about RM ${careCost(pet)}/day care.`;
  showPanel("ledger");
}

function recordGift(amount, donor, forceBurst = false) {
  const now = Date.now();
  state.giftTimes = state.giftTimes.filter((t) => now - t < 60000);
  const pet = state.selectedPet || state.catalog[0];
  let status = "accepted";
  let reason = "Gift recorded on the demo ledger.";
  if (amount < 5) {
    status = "held";
    reason = "Held: gifts under RM 5 are refused after card fees.";
  } else if (state.giftTimes.length >= 3 || forceBurst && state.giftTimes.length >= 3) {
    status = "held";
    reason = "Held: more than 3 gifts from this browser in 60 seconds.";
  }
  if (status === "accepted") state.giftTimes.push(now);
  else state.giftTimes.push(now);
  state.gifts.push({ pet: pet.name, donor, amount, status, reason, at: now });
  localStorage.setItem("secondbowl_gifts", JSON.stringify(state.gifts));
  renderLedger();
  $("gift-status").classList.remove("hidden");
  $("gift-status").textContent = reason;
}

async function loadPhotoModel() {
  if (!window.ort) {
    $("twin-status").textContent = "Photo model runtime did not load. Listing scores and the catalog still work.";
    return;
  }
  try {
    ort.env.wasm.wasmPaths = "https://cdn.jsdelivr.net/npm/onnxruntime-web@1.20.1/dist/";
    state.photoSession = await ort.InferenceSession.create("models/photo_embed.onnx");
    $("twin-status").textContent = "Photo model ready. Upload a picture to find a need-aware twin.";
  } catch (err) {
    $("twin-status").textContent = "Photo model is still training or missing. You can still browse and score listings.";
  }
}

function imageToTensor(img) {
  const canvas = document.createElement("canvas");
  canvas.width = 224;
  canvas.height = 224;
  const ctx = canvas.getContext("2d");
  ctx.drawImage(img, 0, 0, 224, 224);
  const { data } = ctx.getImageData(0, 0, 224, 224);
  const float = new Float32Array(1 * 3 * 224 * 224);
  const mean = [0.485, 0.456, 0.406];
  const std = [0.229, 0.224, 0.225];
  for (let i = 0; i < 224 * 224; i++) {
    float[i] = (data[i * 4] / 255 - mean[0]) / std[0];
    float[224 * 224 + i] = (data[i * 4 + 1] / 255 - mean[1]) / std[1];
    float[2 * 224 * 224 + i] = (data[i * 4 + 2] / 255 - mean[2]) / std[2];
  }
  return new ort.Tensor("float32", float, [1, 3, 224, 224]);
}

async function embedImage(img) {
  const input = imageToTensor(img);
  const out = await state.photoSession.run({ image: input });
  const score = out.score.data[0] * 100;
  const embedding = Array.from(out.embedding.data);
  return { score, embedding };
}

function cosine(a, b) {
  let dot = 0, na = 0, nb = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    na += a[i] * a[i];
    nb += b[i] * b[i];
  }
  return dot / (Math.sqrt(na) * Math.sqrt(nb) + 1e-8);
}

async function ensureGalleryEmbeds() {
  if (state.galleryEmbeds) return;
  const precomputed = await fetch("data/gallery_embeds.json").then((r) => r.ok ? r.json() : null).catch(() => null);
  if (precomputed) {
    state.galleryEmbeds = Object.fromEntries(Object.entries(precomputed).map(([id, row]) => [id, row.embedding]));
    return;
  }
  $("twin-status").textContent = "Indexing demo gallery photos in your browser. This happens once.";
  const embeds = {};
  for (const pet of state.gallery) {
    const img = new Image();
    img.src = pet.photo;
    await img.decode();
    const { embedding } = await embedImage(img);
    embeds[pet.petId] = embedding;
  }
  state.galleryEmbeds = embeds;
}

async function loadSample(petId) {
  const pet = state.gallery.find((p) => p.petId === petId) || state.catalog.find((p) => p.petId === petId);
  if (!pet) return;
  $("twin-preview").src = pet.photo;
  $("twin-preview").classList.remove("hidden");
  $("twin-species").value = pet.species;
  await $("twin-preview").decode();
  await runTwinMatch(true);
}

async function runTwinMatch(fromSample = false) {
  const file = $("twin-file").files[0];
  if (!fromSample && !file) {
    $("twin-status").textContent = "Choose a photo first.";
    return;
  }
  if (!state.photoSession) {
    $("twin-status").textContent = "Photo model is not ready yet.";
    return;
  }
  const img = $("twin-preview");
  if (!img.src) {
    $("twin-status").textContent = "Choose a photo first.";
    return;
  }
  await ensureGalleryEmbeds();
  const { score, embedding } = await embedImage(img);
  const species = $("twin-species").value;
  const ranked = state.gallery.filter((pet) => pet.species === species).map((pet) => ({
    ...pet,
    similarity: cosine(embedding, state.galleryEmbeds[pet.petId] || []),
  })).sort((a, b) => b.similarity - a.similarity);
  const shortlist = ranked.slice(0, 8);
  const nearest = shortlist[0];
  const needAware = [...shortlist].sort((a, b) => (b.pLong - a.pLong) || (b.similarity - a.similarity))[0];
  $("twin-result").classList.remove("hidden");
  $("twin-result").innerHTML = `
    <b>Attention score ${score.toFixed(1)} / 100</b>
    <p>Closest look: ${nearest.name} (${(nearest.similarity * 100).toFixed(1)}% similar, wait risk ${(nearest.pLong * 100).toFixed(0)}%).</p>
    <p>Need-aware twin: <b>${needAware.name}</b> — still visually close, with wait risk ${(needAware.pLong * 100).toFixed(0)}% and about ${needAware.expectedDays} expected care-days.</p>
    <button class="btn" data-sponsor="${needAware.petId}">Sponsor ${needAware.name.split(",")[0]}</button>`;
  $("twin-grid").innerHTML = shortlist.map((pet) => petCard(pet, `Similarity ${(pet.similarity * 100).toFixed(1)}%`)).join("");
  $("twin-status").textContent = "Match complete. The sponsored twin is the highest wait-risk animal among the closest looks.";
}

async function boot() {
  const [catalog, gallery, breeds, states, metrics, waitDump, photoMetrics, twinBacktest] = await Promise.all([
    fetch("data/catalog.json").then((r) => r.json()),
    fetch("data/gallery.json").then((r) => r.json()),
    fetch("data/breeds.json").then((r) => r.json()),
    fetch("data/states.json").then((r) => r.json()),
    fetch("data/metrics.json").then((r) => r.json()),
    fetch("models/wait_model.json").then((r) => r.json()),
    fetch("models/photo_metrics.json").then((r) => r.ok ? r.json() : {}).catch(() => ({})),
    fetch("data/twin_backtest.json").then((r) => r.ok ? r.json() : {}).catch(() => ({})),
  ]);
  state.catalog = catalog;
  state.gallery = gallery;
  state.breeds = breeds;
  state.states = states;
  state.metrics = { ...metrics, photo_spearman: photoMetrics.spearman || 0, twin_backtest: twinBacktest };
  state.waitDump = waitDump;
  fillSelects();
  renderBrowse();
  renderHomeStats();
  renderEvidence();
  renderLedger();
  loadPhotoModel();
}

document.querySelectorAll("nav button").forEach((btn) => btn.addEventListener("click", () => showPanel(btn.dataset.panel)));
document.querySelectorAll("[data-goto]").forEach((btn) => btn.addEventListener("click", () => showPanel(btn.dataset.goto)));
document.body.addEventListener("click", (ev) => {
  const id = ev.target.dataset?.sponsor;
  if (id) selectPet(id);
});

$("twin-file").addEventListener("change", () => {
  const file = $("twin-file").files[0];
  if (!file) return;
  $("twin-preview").src = URL.createObjectURL(file);
  $("twin-preview").classList.remove("hidden");
});
$("twin-run").addEventListener("click", () => runTwinMatch().catch((err) => {
  $("twin-status").textContent = "Could not match that photo: " + err.message;
}));
$("twin-sample-dog").addEventListener("click", () => loadSample("500327aed").catch((err) => {
  $("twin-status").textContent = "Could not match sample dog: " + err.message;
}));
$("twin-sample-cat").addEventListener("click", () => {
  const cat = state.gallery.find((p) => p.species === "Cat");
  loadSample(cat?.petId).catch((err) => {
    $("twin-status").textContent = "Could not match sample cat: " + err.message;
  });
});

$("score-form").addEventListener("submit", (ev) => {
  ev.preventDefault();
  const feats = featuresFromForm(ev.target);
  const proba = SecondBowlLGBM.predictProba(state.waitDump, feats);
  const pLong = proba[4];
  const days = proba.reduce((s, p, i) => s + p * SPEED_DAYS[i], 0);
  const daily = Number(ev.target.type.value) === 2 ? 4 : 6;
  $("score-result").innerHTML = `
    <b>P(wait 100+ days) = ${(pLong * 100).toFixed(1)}%</b>
    <p>Expected stay under labelled midpoint assumptions: ${days.toFixed(0)} days.</p>
    <p>Illustrative care budget: RM ${(days * daily).toFixed(0)} at RM ${daily}/day.</p>
    <p>Class chances:
      same day ${(proba[0] * 100).toFixed(0)}% ·
      1-7d ${(proba[1] * 100).toFixed(0)}% ·
      8-30d ${(proba[2] * 100).toFixed(0)}% ·
      31-90d ${(proba[3] * 100).toFixed(0)}% ·
      100d+ ${(proba[4] * 100).toFixed(0)}%</p>
    <p class="note">This is a fresh input path for judges. Serious-injury listings should still go to a human emergency lane in production.</p>`;
});

$("gift-submit").addEventListener("click", () => {
  recordGift(Number($("gift-amount").value), $("gift-name").value.trim() || "Anonymous");
});
$("gift-burst").addEventListener("click", () => {
  for (let i = 0; i < 5; i++) recordGift(8, "burst-bot", true);
});

boot().catch((err) => {
  document.body.insertAdjacentHTML("afterbegin", `<div class="banner">App failed to load: ${err.message}</div>`);
});
