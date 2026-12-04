//State
let powers = [];
let genres = [];
let slots = [];
let favorites = loadFavorites();

//Elements
const $ = (id) => document.getElementById(id); //short helper

const genreSelect = $("genreSelect");
const subSelect = $("subSelect");
const raritySelect = $("raritySelect");
const tierSelect = $("tierSelect");
const alignSelect = $("alignSelect");
const ratingSelect = $("ratingSelect");
const levelSelect = $("levelSelect");
const countSelect = $("countSelect");
const formatSelect = $("formatSelect");
const rollBtn = $("rollBtn");
const copyAllBtn = $("copyAllBtn");
const results = $("results");
const favoritesEl = $("favorites");
const nameInput = $("nameInput");

const RARITIES = ["common", "uncommon", "rare", "epic", "legendary"];
const ALIGNMENTS = ["light", "neutral", "dark"];
const RATINGS = ["everyone", "teen", "mature"]; //Lowest to highest, in order

//Makes typed text safe to show
function esc(text) {
  return String(text).replace(
    /[&<>"']/g,
    (c) =>
      ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;",
      })[c],
  );
}

//Returns the scene lines, with name swapped
function sceneText(scene, charName) {
  const custom = (charName || "").trim();
  if (!custom || !scene.characterName) return scene.text;
  return scene.text.map((line) => line.split(scene.characterName).join(custom));
}

//Loading and dropdowns
async function loadData() {
  const [powersRes, genresRes] = await Promise.all([
    fetch("powers.json"),
    fetch("genres.json"),
  ]);
  starterPowers = await powersRes.json();
  rebuildPowers();
  genres = await genresRes.json();
  populateGenres();
  populateFilters();
  populateMixer();
  populateProfileForm();
  populateCreatorForm();
  renderCreations();
  renderProfiles();
  renderFavorites();
  writerInput.value = getWriter();
  populateProfileSettings();
  loadCommunity();
}

function addOption(select, value, label) {
  const option = document.createElement("option");
  option.value = value;
  option.textContent = label;
  select.appendChild(option);
}

function populateGenres() {
  genreSelect.innerHTML = "";
  addOption(genreSelect, "any", "Any genre");
  genres.forEach((g) => addOption(genreSelect, g.id, g.label));
  populateSubcategories();
}

function populateFilters() {
  addOption(raritySelect, "any", "Any rarity");
  RARITIES.forEach((r) => addOption(raritySelect, r, r));

  addOption(tierSelect, "any", "Any tier");
  addOption(tierSelect, "1", "Tier 1 (Street-level)");
  addOption(tierSelect, "2", "Tier 2 (Skilled)");
  addOption(tierSelect, "3", "Tier 3 (Elite)");
  addOption(tierSelect, "4", "Tier 4 (Catastrophic)");
  addOption(tierSelect, "5", "Tier 5 (World-ending)");

  addOption(alignSelect, "any", "Light or Dark");
  ALIGNMENTS.forEach((a) => addOption(alignSelect, a, a));

  addOption(ratingSelect, "mature", "All ratings");
  addOption(ratingSelect, "teen", "Teen and below");
  addOption(ratingSelect, "everyone", "Everyone only");

  for (let i = 1; i <= 10; i++) {
    addOption(levelSelect, i, i === 10 ? "Level 10 (all)" : "Level " + i);
  }
  levelSelect.value = "10";

  for (let i = 1; i <= 5; i++) addOption(countSelect, i, i);
  countSelect.value = "3";
}

function populateSubcategories() {
  subSelect.innerHTML = "";
  addOption(subSelect, "any", "Any sub-category");
  const genre = genres.find((g) => g.id === genreSelect.value);
  if (genre) {
    genre.subcategories.forEach((s) => addOption(subSelect, s, s));
  }
}

//Rolling
function getPool() {
  const maxRating = RATINGS.indexOf(ratingSelect.value);
  return powers.filter(
    (p) =>
      (genreSelect.value === "any" || p.genre === genreSelect.value) &&
      (subSelect.value === "any" || p.subcategory === subSelect.value) &&
      (raritySelect.value === "any" || p.rarity === raritySelect.value) &&
      (tierSelect.value === "any" || p.tier === Number(tierSelect.value)) &&
      (alignSelect.value === "any" || p.alignment === alignSelect.value) &&
      (includeMine.checked || !p.custom) &&
      RATINGS.indexOf(p.contentRating) <= maxRating,
  );
}

function roll() {
  const pool = getPool();
  if (pool.length === 0) {
    results.innerHTML = `<p class="empty">No powers match these filters yet. Try loosening one.</p>`;
    return;
  }

  //Make the slot list match the chosen count (locked ones are kept)
  const count = Number(countSelect.value);
  while (slots.length < count) slots.push({ power: null, locked: false });
  slots.length = count;

  //Powers already taken by locked slots can't be rolled again
  const used = new Set(
    slots.filter((s) => s.locked && s.power).map((s) => s.power.id),
  );

  slots.forEach((slot) => {
    if (slot.locked && slot.power) return; //keep locked ones

    let choices = pool.filter((p) => !used.has(p.id));
    if (choices.length === 0) choices = pool; //not enough variety. allow repeats

    const picked = choices[Math.floor(Math.random() * choices.length)];
    slot.power = picked;
    used.add(picked.id);
  });

  stats.generated += slots.filter((s) => !s.locked).length;
  saveStats();

  render();
}

//Rendering
function chantLine(c) {
  return `"${c.text}" (${c.language}: ${c.meaning})`;
}

function powerCardHTML(power, level, charName = nameInput.value) {
  const skillsHTML = power.skills
    .map((skill) => {
      if (skill.unlockLevel > level) {
        return `
        <div class="skill locked">
          <h3>🔒 ${esc(skill.name)} <span class="level">Unlocks at Lv ${esc(skill.unlockLevel)}</span></h3>
        </div>`;
      }
      return `
      <div class="skill">
        <h3>${esc(skill.name)} <span class="level">Lv ${esc(skill.unlockLevel)}</span></h3>
        <p>${esc(skill.description)}</p>
        <p class="chant">${esc(chantLine(skill.chant))}</p>
      </div>`;
    })
    .join("");

  const e = power.extras;
  const ultimateHTML =
    e.ultimate.unlockLevel > level
      ? `<p class="locked">🔒 <strong>Ultimate:</strong> Unlocks at Lv ${esc(e.ultimate.unlockLevel)}</p>`
      : `<p><strong>Ultimate (Lv ${esc(e.ultimate.unlockLevel)}):</strong> ${esc(e.ultimate.name)}: ${esc(e.ultimate.description)}</p>
       <p class="chant">${esc(chantLine(e.ultimate.chant))}</p>`;

  const scene = power.exampleScene;
  const sceneHTML =
    scene && scene.unlockLevel <= level
      ? `<details class="scene">
           <summary>Example scene: ${esc(scene.title)}</summary>
           ${sceneText(scene, charName)
             .map((line) => `<p>${esc(line)}</p>`)
             .join("")}
         </details>`
      : "";

  const badge = power.community
    ? `<span class="badge">Community · by @${esc(power.author)}</span>`
    : power.custom
      ? `<span class="badge">Custom · by ${esc(power.author || "Anonymous")}</span>`
      : "";

  return `
    <h2>${esc(power.name)} ${badge}</h2>
    <p class="tags">${esc(power.genre)} / ${esc(power.subcategory)} · ${esc(power.rarity)} · Tier ${esc(power.tier)} · ${esc(power.alignment)} · ${esc(power.contentRating)}</p>
    <h3 class="section">Skills</h3>
    ${skillsHTML}
    <h3 class="section">Extras</h3>
    <p><strong>Weakness:</strong> ${esc(e.weakness)}</p>
    <p><strong>Limit:</strong> ${esc(e.limit)}</p>
    ${ultimateHTML}
    <p><strong>Secret Twist:</strong> ${esc(e.secretTwist)}</p>
    ${sceneHTML}
  `;
}

function render() {
  const level = Number(levelSelect.value);
  results.innerHTML = slots
    .map(
      (slot, i) => `
    <div class="card ${slot.locked ? "is-locked" : ""}">
      <div class="card-actions">
        <button data-action="lock" data-index="${i}">${slot.locked ? "🔒 Locked" : "🔓 Lock"}</button>
        <button data-action="fav" data-index="${i}">${isFavorite(slot.power.id) ? "★ Saved" : "☆ Save"}</button>
        <button data-action="copy" data-index="${i}">Copy</button>
                ${slot.power.community ? `<button data-action="report" data-index="${i}">⚑ Report</button>` : ""}
      </div>
      ${powerCardHTML(slot.power, level)}
    </div>
  `,
    )
    .join("");
}

//Favorites
function loadFavorites() {
  try {
    return JSON.parse(localStorage.getItem("arcanova-favorites")) || [];
  } catch {
    return [];
  }
}

function saveFavorites() {
  localStorage.setItem("arcanova-favorites", JSON.stringify(favorites));
}

function isFavorite(id) {
  return favorites.includes(id);
}

function toggleFavorites(id) {
  favorites = isFavorite(id)
    ? favorites.filter((f) => f !== id)
    : [...favorites, id];
  saveFavorites();
}

function renderFavorites() {
  const saved = powers.filter((p) => isFavorite(p.id));
  if (saved.length === 0) {
    favoritesEl.innerHTML = `<p class="empty">No favorites yet. Press ☆ Save on a power.</p>`;
    return;
  }
  favoritesEl.innerHTML = saved
    .map(
      (p) => `
    <div class="fav">
      <span>${esc(p.name)} <small>${esc(p.genre)} / ${esc(p.subcategory)}</small></span>
      <span>
        <button data-action="copy" data-id="${p.id}">Copy</button>
        <button data-action="remove" data-id="${p.id}">Remove</button>
      </span>
    </div>
  `,
    )
    .join("");
}

//Export
function powerToPlain(p, charName = nameInput.value) {
  const e = p.extras;
  return [
    p.name.toUpperCase(),
    `${p.genre} / ${p.subcategory} | ${p.rarity} | Tier ${p.tier} | ${p.alignment} | ${p.contentRating}`,
    "",
    "SKILLS",
    ...p.skills.map(
      (s) =>
        `- ${s.name} (Lv ${s.unlockLevel}): ${s.description}\n  Chant: ${chantLine(s.chant)}`,
    ),
    "",
    "EXTRAS",
    `Weakness: ${e.weakness}`,
    `Limit: ${e.limit}`,
    `Ultimate (Lv ${e.ultimate.unlockLevel}) - ${e.ultimate.name}: ${e.ultimate.description}`,
    `Ultimate chant: ${chantLine(e.ultimate.chant)}`,
    `Secret twist: ${e.secretTwist}`,
    ...(p.exampleScene
      ? [
          "",
          `EXAMPLE SCENE: ${p.exampleScene.title}`,
          ...sceneText(p.exampleScene, charName),
        ]
      : []),
  ].join("\n");
}

function powerToRich(p) {
  const e = p.extras;
  const skills = p.skills
    .map(
      (s) =>
        `<p><strong>${esc(s.name)}</strong> (Lv ${esc(s.unlockLevel)}): ${esc(s.description)}<br><em>${esc(chantLine(s.chant))}</em></p>`,
    )
    .join("");
  return `
    <p><strong>${esc(p.name.toUpperCase())}</strong>${p.custom ? ` (by ${esc(p.author || "Anonymous")})` : ""}</p>
    <p><em>${esc(p.genre)} / ${esc(p.subcategory)} | ${esc(p.rarity)} | Tier ${esc(p.tier)} | ${esc(p.alignment)} | ${esc(p.contentRating)}</em></p>
    <p><strong>SKILLS</strong></p>
    ${skills}
    <p><strong>EXTRAS</strong></p>
    <p><strong>Weakness:</strong> ${esc(e.weakness)}</p>
    <p><strong>Limit:</strong> ${esc(e.limit)}</p>
    <p><strong>Ultimate (Lv ${esc(e.ultimate.unlockLevel)}) - ${esc(e.ultimate.name)}:</strong> ${esc(e.ultimate.description)}<br><em>${esc(chantLine(e.ultimate.chant))}</em></p>
    <p><strong>Secret twist:</strong> ${esc(e.secretTwist)}</p>
  `;
}

function flash(button, message) {
  const original = button.textContent;
  button.textContent = message;
  setTimeout(() => {
    button.textContent = original;
  }, 1200);
}

async function copyPowers(list, button) {
  const plain = list.map((p) => powerToPlain(p)).join("\n\n----------\n\n");
  try {
    if (formatSelect.value === "wattpad" && window.ClipboardItem) {
      const html = list.map(powerToRich).join("<p>----------</p>");
      await navigator.clipboard.write([
        new ClipboardItem({
          "text/html": new Blob([html], { type: "text/html" }),
          "text/plain": new Blob([plain], { type: "text/plain" }),
        }),
      ]);
    } else {
      await navigator.clipboard.writeText(plain);
    }
    flash(button, "Copied!");
  } catch (err) {
    console.error(err);
    flash(button, "Copy failed");
  }
}

//Events
genreSelect.addEventListener("change", populateSubcategories);
rollBtn.addEventListener("click", roll);

levelSelect.addEventListener("change", () => {
  if (slots.length > 0) render();
});

copyAllBtn.addEventListener("click", () => {
  if (slots.length === 0) return;
  copyPowers(
    slots.map((s) => s.power),
    copyAllBtn,
  );
});

//One listener for every button inside results area
results.addEventListener("click", (e) => {
  const btn = e.target.closest("button[data-action]");
  if (!btn) return;
  const slot = slots[Number(btn.dataset.index)];

  if (btn.dataset.action === "lock") {
    slot.locked = !slot.locked;
    render();
  } else if (btn.dataset.action === "fav") {
    toggleFavorites(slot.power.id);
    render();
    renderFavorites();
  } else if (btn.dataset.action === "copy") {
    copyPowers([slot.power], btn);
  } else if (btn.dataset.action === "report") {
    openReport(slot.power);
  }
});

favoritesEl.addEventListener("click", (e) => {
  const btn = e.target.closest("button[data-action]");
  if (!btn) return;
  const power = powers.find((p) => p.id === btn.dataset.id);

  if (btn.dataset.action === "remove") {
    toggleFavorites(power.id);
    renderFavorites();
    if (slots.length > 0) render(); //update any ★ buttons on screen
  } else if (btn.dataset.action === "copy") {
    copyPowers([power], btn);
  }
});

nameInput.addEventListener("change", () => {
  if (slots.length > 0) render();
});

//Appearance
const SETTINGS_KEY = "arcanova-settings";
const DEFAULT_SETTINGS = { theme: "auto", accent: "", font: "serif" };
const FONTS = {
  serif: 'Georgia, "Times New Roman", serif',
  book: '"Palatino Linotype", Palatino, "Book Antiqua", serif',
  sans: 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif',
  mono: '"Courier New", Courier, monospace',
};
const themeSelect = $("themeSelect");
const fontSelect = $("fontSelect");
const accentInput = $("accentInput");
const resetThemeBtn = $("resetThemeBtn");
const systemDarkQuery = window.matchMedia("(prefers-color-scheme: dark)");

let settings = loadSettings();

function loadSettings() {
  try {
    return {
      ...DEFAULT_SETTINGS,
      ...JSON.parse(localStorage.getItem(SETTINGS_KEY)),
    };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

function saveSettings() {
  localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
}

function applySettings() {
  const root = document.documentElement;

  //1. Theme
  const theme =
    settings.theme === "auto"
      ? systemDarkQuery.matches
        ? "dark"
        : "light"
      : settings.theme;
  root.dataset.theme = theme;

  //2. Accent color
  if (settings.accent) {
    root.style.setProperty("--accent", settings.accent);
    root.style.setProperty("--accent-strong", settings.accent);
  } else {
    root.style.removeProperty("--accent");
    root.style.removeProperty("--accent-strong");
    //Show theme's real accent
    accentInput.value = getComputedStyle(root)
      .getPropertyValue("--accent")
      .trim();
  }

  //3. Font
  root.style.setProperty("--font-body", FONTS[settings.font] || FONTS.serif);
}

function initAppearance() {
  themeSelect.value = settings.theme;
  fontSelect.value = settings.font;
  if (settings.accent) accentInput.value = settings.accent;
  applySettings();

  themeSelect.addEventListener("change", () => {
    settings.theme = themeSelect.value;
    saveSettings();
    applySettings();
  });

  fontSelect.addEventListener("change", () => {
    settings.font = fontSelect.value;
    saveSettings();
    applySettings();
  });

  accentInput.addEventListener("input", () => {
    settings.accent = accentInput.value;
    saveSettings();
    applySettings();
  });

  resetThemeBtn.addEventListener("click", () => {
    settings = { ...DEFAULT_SETTINGS };
    saveSettings();
    themeSelect.value = settings.theme;
    fontSelect.value = settings.font;
    applySettings();
  });

  systemDarkQuery.addEventListener("change", () => {
    if (settings.theme === "auto") applySettings();
  });
}

initAppearance();

//Install as an app (PWA)
if ("serviceWorker" in navigator) {
  navigator.serviceWorker
    .register("sw.js")
    .catch((err) => console.error("Service worker failed:", err));
}

//Mixer
const mixA = $("mixA");
const mixB = $("mixB");
const mixBtn = $("mixBtn");
const mixRandomBtn = $("mixRandomBtn");
const mixResult = $("mixResult");
let currentMix = null;

const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
//Quick shuffle
const pickSome = (arr, n) =>
  [...arr].sort(() => Math.random() - 0.5).slice(0, n);
const nameRoot = (name) => name.replace(/^The /, "").split(" ")[0];
const higher = (list, a, b) => list[Math.max(list.indexOf(a), list.indexOf(b))];

function populateMixer() {
  mixA.innerHTML = "";
  mixB.innerHTML = "";
  powers.forEach((p) => {
    addOption(mixA, p.id, p.name);
    addOption(mixB, p.id, p.name);
  });
  if (powers.length > 1) mixB.selectedIndex = 1;
}

function mixPowers(a, b) {
  const skills = [...pickSome(a.skills, 2), ...pickSome(b.skills, 2)].sort(
    (x, y) => x.unlockLevel - y.unlockLevel,
  );
  const sameGenre = a.genre === b.genre;

  return {
    id: `mix-${a.id}-${b.id}`,
    baseGenre: a.genre,
    baseSub: a.subcategory,
    name: `${nameRoot(a.name)}-${nameRoot(b.name)} Fusion`,
    genre: sameGenre ? a.genre : `${a.genre} + ${b.genre}`,
    subcategory:
      a.subcategory === b.subcategory
        ? a.subcategory
        : `${a.subcategory} + ${b.subcategory}`,
    rarity: higher(RARITIES, a.rarity, b.rarity),
    tier: Math.min(5, Math.max(a.tier, b.tier)),
    alignment: a.alignment === b.alignment ? a.alignment : "neutral",
    contentRating: higher(RATINGS, a.contentRating, b.contentRating),
    skills,
    extras: {
      weakness: a.extras.weakness,
      limit: b.extras.limit,
      ultimate: pick([a, b]).extras.ultimate,
      secretTwist: pick([a, b]).extras.secretTwist,
    },
  };
}

function doMix() {
  const a = powers.find((p) => p.id === mixA.value);
  const b = powers.find((p) => p.id === mixB.value);
  if (!a || !b) return;

  if (a.id === b.id) {
    currentMix = null;
    mixResult.innerHTML = `<p class="empty">Pick two different powers to mix.</p>`;
    return;
  }

  currentMix = mixPowers(a, b);
  mixResult.innerHTML = `
  <div class="card">
    <div class="card-actions">
      <button data-action="copy">Copy</button>
      <button data-action="save">Save to My creations</button>
    </div>
    ${powerCardHTML(currentMix, 10)}
  </div>`;
}

mixBtn.addEventListener("click", doMix);

mixRandomBtn.addEventListener("click", () => {
  if (powers.length < 2) return;
  const [a, b] = pickSome(powers, 2);
  mixA.value = a.id;
  mixB.value = b.id;
  doMix();
});

//Profiles
const PROFILES_KEY = "arcanova-profiles";
let profiles = loadProfiles();

const profileForm = $("profileForm");
const pName = $("pName");
const pAge = $("pAge");
const pRole = $("pRole");
const pPersonality = $("pPersonality");
const pBackstory = $("pBackstory");
const pPower = $("pPower");
const pLevel = $("pLevel");
const profileList = $("profileList");

function loadProfiles() {
  try {
    return JSON.parse(localStorage.getItem(PROFILES_KEY)) || [];
  } catch {
    return [];
  }
}

function saveProfiles() {
  localStorage.setItem(PROFILES_KEY, JSON.stringify(profiles));
}

function populateProfileForm() {
  pPower.innerHTML = "";
  pLevel.innerHTML = "";
  addOption(pPower, "", "No power yet");
  powers.forEach((p) => addOption(pPower, p.id, p.name));
  for (let i = 1; i <= 10; i++) addOption(pLevel, i, "Level " + i);
}

const multiline = (text) => esc(text).replace(/\n/g, "<br>");

function renderProfiles() {
  if (profiles.length === 0) {
    profileList.innerHTML = `<p class="empty">No profiles yet. Fill in the form above.</p>`;
    return;
  }
  profileList.innerHTML = profiles
    .map((p) => {
      const power = powers.find((x) => x.id === p.powerId);
      return `
      <div class="card">
        <div class="card-actions">
          <button data-action="copy" data-id="${p.id}">Copy</button>
          <button data-action="delete" data-id="${p.id}">Delete</button>
        </div>
        <h2>${esc(p.name)}</h2>
        <p class="tags">${esc(p.role)}${p.age ? " · Age " + esc(p.age) : ""}</p>
        ${p.personality ? `<p><strong>Personality:</strong> ${multiline(p.personality)}</p>` : ""}
        ${p.backstory ? `<p><strong>Backstory:</strong> ${multiline(p.backstory)}</p>` : ""}
        ${
          power
            ? `<details class="scene">
                 <summary>Power: ${esc(power.name)} (Lv ${p.level})</summary>
                 ${powerCardHTML(power, p.level, p.name)}
               </details>`
            : ""
        }
      </div>`;
    })
    .join("");
}

function profileToPlain(p) {
  const power = powers.find((x) => x.id === p.powerId);
  const lines = [`CHARACTER PROFILE: ${p.name}`];
  if (p.age) lines.push(`Age: ${p.age}`);
  if (p.role) lines.push(`Role: ${p.role}`);
  if (p.personality) lines.push(`Personality: ${p.personality}`);
  if (p.backstory) lines.push(`Backstory: ${p.backstory}`);
  if (power)
    lines.push(
      "",
      `POWER (character level ${p.level})`,
      powerToPlain(power, p.name),
    );
  return lines.join("\n");
}

profileForm.addEventListener("submit", (e) => {
  e.preventDefault();
  profiles.unshift({
    id: Date.now(),
    name: pName.value.trim(),
    age: pAge.value.trim(),
    role: pRole.value.trim(),
    personality: pPersonality.value.trim(),
    backstory: pBackstory.value.trim(),
    powerId: pPower.value,
    level: Number(pLevel.value),
  });
  saveProfiles();
  renderProfiles();
  profileForm.reset();
});

profileList.addEventListener("click", async (e) => {
  const btn = e.target.closest("button[data-action]");
  if (!btn) return;
  const p = profiles.find((x) => String(x.id) === btn.dataset.id);
  if (!p) return;

  if (btn.dataset.action === "delete") {
    if (!confirm(`Delete ${p.name}?`)) return;
    profiles = profiles.filter((x) => x !== p);
    saveProfiles();
    renderProfiles();
  } else if (btn.dataset.action === "copy") {
    try {
      await navigator.clipboard.writeText(profileToPlain(p));
      flash(btn, "Copied!");
    } catch {
      flash(btn, "Copy failed");
    }
  }
});

//Creations
const CREATIONS_KEY = "arcanova-creations";
const WRITER_KEY = "arcanova-writer";
let starterPowers = [];
let creations = loadCreations();
let editingId = null;

const includeMine = $("includeMine");
const writerInput = $("writerInput");
const creationForm = $("creationForm");
const creationList = $("creationList");
const cSkills = $("cSkills");
const addSkillBtn = $("addSkillBtn");
const cancelEditBtn = $("cancelEditBtn");
const saveCreationBtn = $("saveCreationBtn");
const cName = $("cName");
const cGenre = $("cGenre");
const cSub = $("cSub");
const cRarity = $("cRarity");
const cTier = $("cTier");
const cAlign = $("cAlign");
const cRating = $("cRating");
const cWeak = $("cWeak");
const cLimit = $("cLimit");
const cUltName = $("cUltName");
const cUltDesc = $("cUltDesc");
const cUltChant = $("cUltChant");
const cUltLang = $("cUltLang");
const cUltMeaning = $("cUltMeaning");
const cTwist = $("cTwist");
const cSceneTitle = $("cSceneTitle");
const cSceneChar = $("cSceneChar");
const cSceneLevel = $("cSceneLevel");
const cSceneText = $("cSceneText");
const cVisibility = $("cVisibility");

function loadCreations() {
  try {
    return JSON.parse(localStorage.getItem(CREATIONS_KEY)) || [];
  } catch {
    return [];
  }
}

function saveCreations() {
  localStorage.setItem(CREATIONS_KEY, JSON.stringify(creations));
}

function getWriter() {
  return localStorage.getItem(WRITER_KEY) || "";
}

//Starter powers + writer-made powers (in one list)
function rebuildPowers() {
  const mine = new Set(creations.map((c) => c.sharedId).filter(Boolean));
  powers = [
    ...starterPowers,
    ...creations,
    ...communityPowers.filter((c) => !mine.has(c.sharedId)),
  ];
}

//Refuse malformed powers
function isValidCreation(p) {
  return (
    p &&
    typeof p.name === "string" &&
    typeof p.id === "string" &&
    Array.isArray(p.skills) &&
    p.skills.every((s) => s && s.chant && typeof s.name === "string") &&
    p.extras &&
    p.extras.ultimate &&
    p.extras.ultimate.chant
  );
}

function refreshPowerLists() {
  rebuildPowers();
  populateMixer();
  populateProfileForm();
  renderCreations();
  renderFavorites();
}

function populateCreatorForm() {
  cGenre.innerHTML = "";
  genres.forEach((g) => addOption(cGenre, g.id, g.label));
  RARITIES.forEach((r) => addOption(cRarity, r, r));
  for (let i = 1; i <= 5; i++) addOption(cTier, i, "Tier " + i);
  ALIGNMENTS.forEach((a) => addOption(cAlign, a, a));
  RATINGS.forEach((r) => addOption(cRating, r, r));
  populateCreatorSubs();
  resetCreatorForm();
}

function populateCreatorSubs(selected) {
  cSub.innerHTML = "";
  const genre = genres.find((g) => g.id === cGenre.value);
  if (genre) genre.subcategories.forEach((s) => addOption(cSub, s, s));
  if (selected) cSub.value = selected;
}

cGenre.addEventListener("change", () => populateCreatorSubs());

function skillRowHTML(s = {}) {
  const c = s.chant || {};
  return `
  <fieldset class="skill-row">
    <legend>Skill</legend>
    <label>Name <input type="text" class="sk-name" maxlength="60" value="${esc(s.name || "")}" required /></label>
    <label>Description <textarea class="sk-desc" rows="2" maxlength="300" required>${esc(s.description || "")}</textarea></label>
    <label>Unlocks at level <input type="number" class="sk-level" min="1" max="10" value="${esc(s.unlockLevel || 1)}" /></label>
    <label>Chant <input type="text" class="sk-chant" maxlength="80" value="${esc(c.text || "")}" required /></label>
    <label>Chant language <input type="text" class="sk-lang" maxlength="40" value="${esc(c.language || "")}" /></label>
    <label>Chant meaning <input type="text" class="sk-meaning" maxlength="80" value="${esc(c.meaning || "")}" /></label>
    <button type="button" class="sk-remove">Remove skill</button>
  </fieldset>`;
}

function setSkillRows(list) {
  cSkills.innerHTML = list.map((s) => skillRowHTML(s)).join("");
}

addSkillBtn.addEventListener("click", () => {
  if (cSkills.querySelectorAll(".skill-row").length >= 12) {
    alert("A power can have up to 12 skills.");
    return;
  }
  cSkills.insertAdjacentHTML("beforeend", skillRowHTML());
});

cSkills.addEventListener("click", (e) => {
  if (!e.target.classList.contains("sk-remove")) return;
  if (cSkills.querySelectorAll(".skill-row").length <= 4) {
    alert("A power needs at least 4 skills.");
    return;
  }
  e.target.closest(".skill-row").remove();
});

function resetCreatorForm() {
  creationForm.reset();
  editingId = null;
  populateCreatorSubs();
  setSkillRows([{}, {}, {}, {}]);
  saveCreationBtn.textContent = "Save creation";
  cancelEditBtn.hidden = true;
}

cancelEditBtn.addEventListener("click", resetCreatorForm);

function readSkills() {
  return [...cSkills.querySelectorAll(".skill-row")]
    .map((row) => ({
      name: row.querySelector(".sk-name").value.trim(),
      description: row.querySelector(".sk-desc").value.trim(),
      unlockLevel: Math.min(
        10,
        Math.max(1, Number(row.querySelector(".sk-level").value) || 1),
      ),
      chant: {
        text: row.querySelector(".sk-chant").value.trim(),
        language: row.querySelector(".sk-lang").value.trim() || "Unspecified",
        meaning: row.querySelector(".sk-meaning").value.trim(),
        approximate: false,
      },
    }))
    .sort((a, b) => a.unlockLevel - b.unlockLevel);
}

creationForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  const old = creations.find((c) => c.id === editingId);

  const power = {
    id: editingId || "custom-" + Date.now(),
    custom: true,
    author: old ? old.author : getWriter() || "Anonymous",
    visibility: cVisibility.value,
    createdAt: old ? old.createdAt : new Date().toISOString(),
    sharedId: old ? old.sharedId : undefined,
    name: cName.value.trim(),
    genre: cGenre.value,
    subcategory: cSub.value,
    rarity: cRarity.value,
    tier: Number(cTier.value),
    alignment: cAlign.value,
    contentRating: cRating.value,
    skills: readSkills(),
    extras: {
      weakness: cWeak.value.trim(),
      limit: cLimit.value.trim(),
      ultimate: {
        name: cUltName.value.trim(),
        description: cUltDesc.value.trim(),
        unlockLevel: 10,
        chant: {
          text: cUltChant.value.trim(),
          language: cUltLang.value.trim() || "Unspecified",
          meaning: cUltMeaning.value.trim(),
          approximate: false,
        },
      },
      secretTwist: cTwist.value.trim(),
    },
  };

  const sceneLines = cSceneText.value
    .split(/\n+/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (sceneLines.length > 0) {
    power.exampleScene = {
      title: cSceneTitle.value.trim() || "Untitled Scene",
      characterName: cSceneChar.value.trim(),
      unlockLevel: Math.min(10, Math.max(1, Number(cSceneLevel.value) || 10)),
      text: sceneLines,
    };
  }

  if (old) creations = creations.map((c) => (c.id === old.id ? power : c));
  else creations.unshift(power);

  saveCreations();
  refreshPowerLists();
  resetCreatorForm();

  shareMsg.textContent = await syncShare(power);
  saveCreations();
  await loadMyShare();
});

function fillCreatorForm(c) {
  editingId = c.id;
  cName.value = c.name;
  cGenre.value = c.genre;
  populateCreatorSubs(c.subcategory);
  cRarity.value = c.rarity;
  cTier.value = c.tier;
  cAlign.value = c.alignment;
  cRating.value = c.contentRating;
  cVisibility.value = c.visibility || "private";
  setSkillRows(c.skills);
  cWeak.value = c.extras.weakness;
  cLimit.value = c.extras.limit;
  cUltName.value = c.extras.ultimate.name;
  cUltDesc.value = c.extras.ultimate.description;
  cUltChant.value = c.extras.ultimate.chant.text;
  cUltLang.value = c.extras.ultimate.chant.language;
  cUltMeaning.value = c.extras.ultimate.chant.meaning;
  cTwist.value = c.extras.secretTwist;
  const s = c.exampleScene;
  cSceneTitle.value = s ? s.title : "";
  cSceneChar.value = s ? s.characterName : "";
  cSceneLevel.value = s ? s.unlockLevel : 10;
  cSceneText.value = s ? s.text.join("\n") : "";
  saveCreationBtn.textContent = "Update creation";
  cancelEditBtn.hidden = false;
  creationForm.scrollIntoView({ behavior: "smooth" });
}

function renderCreations() {
  if (creations.length === 0) {
    creationList.innerHTML = `<p class="empty">Nothing here yet. Build a power above, or save one from the Mixer.</p>`;
    return;
  }
  creationList.innerHTML = creations
    .map(
      (c) => `
    <div class="card">
      <div class="card-actions">
        <button data-action="copy" data-id="${esc(c.id)}">Copy</button>
        <button data-action="edit" data-id="${esc(c.id)}">Edit</button>
        <button data-action="delete" data-id="${esc(c.id)}">Delete</button>
      </div>
            <p class="tags">${esc(shareStatusText(c))}</p>
      ${powerCardHTML(c, 10)}
    </div>`,
    )
    .join("");
}

creationList.addEventListener("click", async (e) => {
  const btn = e.target.closest("button[data-action]");
  if (!btn) return;
  const c = creations.find((x) => x.id === btn.dataset.id);
  if (!c) return;

  if (btn.dataset.action === "copy") {
    copyPowers([c], btn);
  } else if (btn.dataset.action === "edit") {
    fillCreatorForm(c);
  } else if (btn.dataset.action === "delete") {
    if (!confirm(`Delete "${c.name}"? This can't be undone.`)) return;
    creations = creations.filter((x) => x !== c);
    if (c.sharedId && currentUser) {
      await sb.from("shared_powers").delete().eq("id", c.sharedId);
    }
    saveCreations();
    refreshPowerLists();
  }
});

//Mixer buttons (copy + save hybrid)
mixResult.addEventListener("click", (e) => {
  const btn = e.target.closest("button[data-action]");
  if (!btn || !currentMix) return;

  if (btn.dataset.action === "copy") {
    copyPowers([currentMix], btn);
  } else if (btn.dataset.action === "save") {
    const name = prompt("Name your hybrid: ", currentMix.name);
    if (!name || !name.trim()) return;
    creations.unshift({
      ...structuredClone(currentMix),
      id: "custom-" + Date.now(),
      name: name.trim().slice(0, 60),
      genre: currentMix.baseGenre,
      subcategory: currentMix.baseSub,
      custom: true,
      author: getWriter() || "Anonymous",
      visibility: "private",
      createdAt: new Date().toISOString(),
    });
    saveCreations();
    refreshPowerLists();
    flash(btn, "Saved!");
  }
});

//Backup
const exportBtn = $("exportBtn");
const importBtn = $("importBtn");
const importFile = $("importFile");
const backupMsg = $("backupMsg");

function backupMessage(text) {
  backupMsg.textContent = text;
}

exportBtn.addEventListener("click", () => {
  const backup = {
    app: "ARCANOVA",
    version: 3,
    exportedAt: new Date().toISOString(),
    favorites,
    profiles,
    creations,
    writer: getWriter(),
    settings,
    profile,
    stats,
  };

  const blob = new Blob([JSON.stringify(backup, null, 2)], {
    type: "application/json",
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `arcanova-backup-${new Date().toISOString().slice(0, 10)}.json`;
  link.click();
  URL.revokeObjectURL(url);

  backupMessage("Backup downloaded. Keep the file somewhere safe.");
});

importBtn.addEventListener("click", () => importFile.click());

importFile.addEventListener("change", async () => {
  const file = importFile.files[0];
  if (!file) return;

  try {
    let data;
    try {
      data = JSON.parse(await file.text());
    } catch {
      backupMessage("That file isn't a valid backup (it couldn't be read).");
      return;
    }

    if (
      !data ||
      data.app !== "ARCANOVA" ||
      !Array.isArray(data.profiles) ||
      !Array.isArray(data.favorites)
    ) {
      backupMessage("That file doesn't look like an ARCANOVA backup.");
      return;
    }

    const importedCreations = (
      Array.isArray(data.creations) ? data.creations : []
    )
      .filter(isValidCreation)
      .map((c) => ({ ...c, custom: true }));

    const merge = confirm(
      `Backup from ${data.exportedAt ? data.exportedAt.slice(0, 10) : "unknown date"}:\n` +
        `${data.profiles.length} profiles, ${data.favorites.length} favorites.\n\n` +
        `OK = MERGE with what you have now\nCancel = choose another option`,
    );

    if (merge) {
      const have = new Set(profiles.map((p) => p.id));
      const newProfiles = data.profiles.filter((p) => !have.has(p.id));
      const haveC = new Set(creations.map((c) => c.id));
      creations = [
        ...importedCreations.filter((c) => !haveC.has(c.id)),
        ...creations,
      ];
      profiles = [...newProfiles, ...profiles];
      favorites = [...new Set([...favorites, ...data.favorites])];
    } else {
      if (
        !confirm(
          "REPLACE everything with the backup? Your current profiles and favorites will be overwritten.",
        )
      ) {
        backupMessage("Import cancelled. Nothing was changed.");
        return;
      }
      creations = importedCreations;
      profiles = data.profiles;
      favorites = data.favorites;
      if (data.settings && typeof data.settings === "object") {
        settings = { ...DEFAULT_SETTINGS, ...data.settings };
        saveSettings();
        themeSelect.value = settings.theme;
        fontSelect.value = settings.font;
        applySettings();
      }

      if (typeof data.writer === "string") {
        localStorage.setItem(WRITER_KEY, data.writer);
        writerInput.value = data.writer;
      }

      if (data.profile && typeof data.profile === "object") {
        profile = { ...DEFAULT_PROFILE, ...data.profile };
        saveProfileData();
      }

      if (data.stats && typeof data.stats === "object") {
        stats = { generated: 0, ...data.stats };
        saveStats();
      }
    }

    saveProfiles();
    saveCreations();
    saveFavorites();
    renderProfiles();
    refreshPowerLists();
    if (slots.length > 0) render();
    backupMessage("Backup restored.");
  } catch (err) {
    console.error(err);
    backupMessage("Something went wrong while importing. Nothing was changed.");
  } finally {
    importFile.value = ""; // lets the same file be chosen again later
  }
});

const APP_VERSION = "0.1.0";
const PROFILE_KEY = "arcanova-profile";
const STATS_KEY = "arcanova-stats";
const PREFS_KEY = "arcanova-prefs";
const DEFAULT_PROFILE = {
  username: "",
  bio: "",
  favPower: "",
  website: "",
  visibility: "public",
};
const visibilitySelect = $("visibilitySelect");

let profile = { ...DEFAULT_PROFILE, ...safeLoad(PROFILE_KEY, {}) };
let stats = { generated: 0, ...safeLoad(STATS_KEY, {}) };
let prefs = {
  animations: true,
  sound: false,
  reveal: true,
  language: "en",
  notif: {},
  ...safeLoad(PREFS_KEY, {}),
};

function safeLoad(key, fallback) {
  try {
    return JSON.parse(localStorage.getItem(key)) || fallback;
  } catch {
    return fallback;
  }
}

const saveProfileData = () =>
  localStorage.setItem(PROFILE_KEY, JSON.stringify(profile));

function saveStats() {
  localStorage.setItem(STATS_KEY, JSON.stringify(stats));
  renderProfileHeader();
}

const savePrefs = () => localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));

const usernameInput = $("usernameInput");
const bioInput = $("bioInput");
const favPowerSelect = $("favPowerSelect");
const websiteInput = $("websiteInput");
const profileMsg = $("profileMsg");
const dataMsg = $("dataMsg");

function rankFor(n) {
  if (n >= 500) return "Arcane Master";
  if (n >= 100) return "Seasoned Mage";
  if (n >= 25) return "Adept";
  return "Novice Explorer";
}

function renderProfileHeader() {
  const name = getWriter() || "Arcane Explorer";
  const handle = "@" + (profile.username || "arcane_explorer");
  const power = powers.find((p) => p.id === profile.favPower);
  ["menuAvatar", "heroAvatar"].forEach((id) => {
    const el = $(id);
    if (profile.avatar) {
      el.innerHTML = `<img src="${esc(profile.avatar)}" alt="" referrerpolicy="no-referrer" />`;
    } else {
      el.textContent = "👤";
    }
  });
  ["menuName", "heroName"].forEach((id) => ($(id).textContent = name));
  ["menuHandle", "heroHandle"].forEach((id) => ($(id).textContent = handle));
  $("heroBio").textContent =
    profile.bio || "Discovering the extraordinary, one power at a time.";
  $("heroRank").textContent = rankFor(stats.generated);
  $("statGenerated").textContent = stats.generated;
  $("statCollected").textContent = creations.length;
  $("statFavorites").textContent = favorites.length;
  $("appVersion").textContent = APP_VERSION;
  $("heroBio").title = power ? "Favorite power: " + power.name : "";
}

function populateProfileSettings() {
  favPowerSelect.innerHTML = "";
  addOption(favPowerSelect, "", "None yet");
  powers.forEach((p) => addOption(favPowerSelect, p.id, p.name));
  favPowerSelect.value = profile.favPower;
  usernameInput.value = profile.username;
  bioInput.value = profile.bio;
  websiteInput.value = profile.website;
  visibilitySelect.value = profile.visibility;
  $("prefAnimations").checked = prefs.animations;
  $("prefSound").checked = prefs.sound;
  $("prefReveal").checked = prefs.reveal;
  $("prefLanguage").value = prefs.language;
  document.querySelectorAll("[data-notif]").forEach((box) => {
    const saved = prefs.notif[box.dataset.notif];
    if (saved !== undefined) box.checked = saved;
  });
  renderProfileHeader();
}

$("saveProfileBtn").addEventListener("click", async () => {
  const name = writerInput.value.trim();
  const site = websiteInput.value.trim();
  const username = usernameInput.value
    .trim()
    .replace(/[^a-zA-Z0-9_]/g, "")
    .toLowerCase();

  if (site && !/^https?:\/\//i.test(site)) {
    profileMsg.textContent = "Website must start with http:// or https://";
    return;
  }
  if (currentUser && (username.length < 3 || username.length > 20)) {
    profileMsg.textContent = "Username must be 3-20 characters.";
    return;
  }

  if (currentUser) {
    const { error } = await sb
      .from("profiles")
      .update({
        display_name: name,
        username,
        bio: bioInput.value.trim(),
        website: site,
        favorite_power: favPowerSelect.value,
      })
      .eq("id", currentUser.id);
    if (error) {
      profileMsg.textContent =
        error.code === "23505"
          ? "That username is taken."
          : "Couldn't save: " + error.message;
      return;
    }
  }

  localStorage.setItem(WRITER_KEY, name);
  profile.username = username;
  usernameInput.value = username;
  profile.bio = bioInput.value.trim();
  profile.favPower = favPowerSelect.value;
  profile.website = site;
  saveProfileData();
  renderProfileHeader();
  profileMsg.textContent = currentUser
    ? "Profile saved to your account."
    : "Profile saved on this device.";
});

$("resetProfileBtn").addEventListener("click", () => {
  if (!confirm("Reset your profile details? Your creations are kept.")) return;
  profile = { ...DEFAULT_PROFILE };
  saveProfileData();
  localStorage.removeItem(WRITER_KEY);
  writerInput.value = "";
  populateProfileSettings();
  profileMsg.textContent = "Profile reset.";
});

visibilitySelect.addEventListener("change", async () => {
  profile.visibility = visibilitySelect.value;
  saveProfileData();
  if (currentUser) {
    await sb
      .from("profiles")
      .update({ visibility: profile.visibility })
      .eq("id", currentUser.id);
  }
});
[
  ["prefAnimations", "animations"],
  ["prefSound", "sound"],
  ["prefReveal", "reveal"],
].forEach(([id, key]) => {
  $(id).addEventListener("change", () => {
    prefs[key] = $(id).checked;
    savePrefs();
  });
});

$("prefLanguage").addEventListener("change", () => {
  prefs.language = $("prefLanguage").value;
  savePrefs();
});
document.querySelectorAll("[data-notif]").forEach((box) => {
  box.addEventListener("change", () => {
    prefs.notif[box.dataset.notif] = box.checked;
    savePrefs();
  });
});

//Clean-up buttons
$("clearHistoryBtn").addEventListener("click", () => {
  if (!confirm("Reset your roll counter to 0?")) return;
  stats.generated = 0;
  saveStats();
  dataMsg.textContent = "Randomization history cleared.";
});

$("deleteSavedBtn").addEventListener("click", () => {
  if (
    !confirm(
      "Remove all favorites? (Your creations and profiles are not touched.)",
    )
  )
    return;
  favorites = [];
  saveFavorites();
  renderFavorites();
  renderProfileHeader();
  if (slots.length > 0) render();
  dataMsg.textContent = "Saved powers cleared.";
});

$("resetAllBtn").addEventListener("click", () => {
  if (
    !confirm(
      "Erase ALL ARCANOVA data in this browser? Download a backup first. This can't be undone.",
    )
  )
    return;
  if (!confirm("Really erase everything?")) return;
  Object.keys(localStorage)
    .filter((k) => k.startsWith("arcanova-"))
    .forEach((k) => localStorage.removeItem(k));
  location.reload();
});

//Settings menu navigation
function showSub(name) {
  $("settingsMenu").hidden = name !== "";
  document.querySelectorAll(".sub-page").forEach((p) => {
    p.hidden = p.id !== "sub-" + name;
  });
  if (name === "profile" || name === "") renderProfileHeader();
}

document.querySelectorAll("#tab-settings [data-sub]").forEach((el) => {
  el.addEventListener("click", (e) => {
    e.preventDefault();
    showSub(el.dataset.sub);
    window.scrollTo(0, 0);
  });
});

document
  .querySelectorAll("[data-back]")
  .forEach((btn) => btn.addEventListener("click", () => showSub("")));

//Accounts (Supabase)
const SUPABASE_URL = "https://pthxuclrhmaczugzoydy.supabase.co";
const SUPABASE_KEY = "sb_publishable_J6ADGUc8CTFpWHRWuAI6sw_Sdx9rchX";

//Must be read before Supabase processes and clears URL
let recovering = location.hash.includes("type=recovery");
const sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);

let authMode = "login"; //"login | "signup | "forgot"
let currentUser = null;

const authForm = $("authForm");
const authMsg = $("authMsg");

function setAuthMode(mode) {
  authMode = mode;
  authMsg.textContent = "";
  const signup = mode === "signup";
  const forgot = mode === "forgot";
  $("authTitle").textContent = signup
    ? "Create account"
    : forgot
      ? "Reset password"
      : "Welcome back";
  $("authSubmit").textContent = signup
    ? "Sign up"
    : forgot
      ? "Send reset link"
      : "Log in";
  $("idLabel").textContent = signup || forgot ? "Email" : "Email or username";
  $("usernameRow").hidden = !signup;
  $("authUsername").required = signup;
  $("passRow").hidden = forgot;
  $("authPass").required = !forgot;
  $("authPass").autocomplete = signup ? "new-password" : "current-password";
  $("authTabs").hidden = forgot;
  $("tabLogin").classList.toggle("active", mode === "login");
  $("tabSignup").classList.toggle("active", signup);
  $("googleRow").hidden = forgot;
  $("toForgot").hidden = forgot || signup;
  $("toLogin").hidden = !forgot;
}

$("tabLogin").addEventListener("click", () => setAuthMode("login"));
$("tabSignup").addEventListener("click", () => setAuthMode("signup"));
$("toForgot").addEventListener("click", (e) => {
  e.preventDefault();
  setAuthMode("forgot");
});
$("toLogin").addEventListener("click", (e) => {
  e.preventDefault();
  setAuthMode("login");
});

authForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  const id = $("authId").value.trim();
  const pass = $("authPass").value;
  authMsg.textContent = "Please wait...";

  try {
    if (authMode === "signup") {
      const username = $("authUsername").value.trim().toLowerCase();
      if (!/^[a-z0-9_]{3,20}$/.test(username)) {
        authMsg.textContent =
          "Username must be 3-20 characters: letters, numbers, underscores.";
        return;
      }
      const { error } = await sb.auth.signUp({
        email: id,
        password: pass,
        options: {
          data: { username, display_name: username },
          emailRedirectTo: location.origin + "/",
        },
      });
      authMsg.textContent = error
        ? friendlyAuthError(error)
        : "Check your email to confirm your account, then log in.";
    } else if (authMode === "forgot") {
      const { error } = await sb.auth.resetPasswordForEmail(id, {
        redirectTo: location.origin + "/",
      });
      authMsg.textContent = error
        ? friendlyAuthError(error)
        : "If that email has an account, a reset link is on its way.";
    } else {
      let email = id;
      if (!id.includes("@")) {
        const { data, error } = await sb.rpc("email_for_username", {
          uname: id.toLowerCase(),
        });
        if (error || !data) {
          authMsg.textContent = "Wrong username or password.";
          return;
        }
        email = data;
      }
      const { error } = await sb.auth.signInWithPassword({
        email,
        password: pass,
      });
      authMsg.textContent = error ? friendlyAuthError(error) : "";
    }
  } catch (err) {
    console.error(err);
    authMsg.textContent = "Something went wrong. Try again.";
  }
});

function friendlyAuthError(error) {
  const m = (error.message || "").toLowerCase();
  if (m.includes("invalid login")) return "Wrong email/username or password.";
  if (m.includes("already registered"))
    return "That email already has an account.";
  if (m.includes("confirm"))
    return "Please confirm your email first (check your inbox).";
  if (m.includes("username") || m.includes("duplicate"))
    return "That username is taken.";
  if (m.includes("password")) return error.message;
  return "Couldn't complete that. " + error.message;
}

$("googleBtn").addEventListener("click", async () => {
  const { error } = await sb.auth.signInWithOAuth({
    provider: "google",
    options: { redirectTo: location.origin + "/" },
  });
  if (error) authMsg.textContent = friendlyAuthError(error);
});

document.querySelectorAll("[data-logout]").forEach((btn) =>
  btn.addEventListener("click", async () => {
    await sb.auth.signOut();
  }),
);

//Sign-in prompt
const LATER_KEY = "arcanova-signin-later";
let authKnown = false; //true once someone signed in

function updateSigninPrompt() {
  const later = Number(localStorage.getItem(LATER_KEY) || 0) > Date.now();
  const onLogin = location.hash === "#account";
  $("signinPrompt").hidden = !authKnown || !!currentUser || later || onLogin;
}

$("promptSignin").addEventListener("click", () => {
  location.hash = "#account";
});
$("privSignin").addEventListener("click", () => {
  location.hash = "#account";
});
$("promptLater").addEventListener("click", () => {
  localStorage.setItem(LATER_KEY, String(Date.now() + 24 * 60 * 60 * 1000));
  updateSigninPrompt();
});

async function loadAccountProfile(user) {
  const { data, error } = await sb
    .from("profiles")
    .select("*")
    .eq("id", user.id)
    .single();
  if (error || !data) {
    console.error(error);
    return;
  }

  //Using google name
  let display = data.display_name;
  if (!display) {
    display = user.user_metadata.full_name || user.user_metadata.name || "";
    if (display) {
      await sb
        .from("profiles")
        .update({ display_name: display })
        .eq("id", user.id);
    }
  }

  localStorage.setItem(WRITER_KEY, display);
  profile = {
    ...profile,
    username: data.username,
    bio: data.bio,
    favPower: data.favorite_power,
    website: data.website,
    visibility: data.visibility,
    avatar: data.avatar_url || user.user_metadata.avatar_url || "",
  };
  saveProfileData();
  writerInput.value = display;
  populateProfileSettings();
}

function renderAuthState(user) {
  currentUser = user;
  authKnown = true;
  const showReset = recovering && !!user;
  $("resetBox").hidden = !showReset;
  $("authBox").hidden = !!user;
  $("accountBox").hidden = !user || showReset;
  $("privSignin").hidden = !!user;
  $("privLogout").hidden = !user;
  $("privacyStatus").textContent = user
    ? "Signed in as " + user.email
    : "Not signed in.";
  if (user) {
    $("accEmail").textContent = user.email;
    loadAccountProfile(user);
  }
  $("securityBox").hidden = !user;
  onUserChange(user);
  updateSigninPrompt();
}

sb.auth.onAuthStateChange((event, session) => {
  if (event === "PASSWORD_RECOVERY") recovering = true;
  renderAuthState(session ? session.user : null);

  if (recovering) {
    location.hash = "#account";
  } else if (event === "SIGNED_IN" && location.hash === "#account") {
    location.hash = "#roll";
  }

  if (event === "SIGNED_OUT") {
    recovering = false;
    profile = { ...DEFAULT_PROFILE };
    saveProfileData();
    localStorage.removeItem(WRITER_KEY);
    writerInput.value = "";
    populateProfileSettings();
  }
});

sb.auth
  .getSession()
  .then(({ data }) => renderAuthState(data.session ? data.session.user : null));
setAuthMode("login");

$("resetForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const msg = $("resetMsg");
  const p1 = $("newPass").value;
  if (p1 !== $("newPass2").value) {
    msg.textContent = "Passwords do not match.";
    return;
  }
  msg.textContent = "Saving...";
  const { error } = await sb.auth.updateUser({ password: p1 });
  if (error) {
    msg.textContent = friendlyAuthError(error);
    return;
  }
  recovering = false;
  $("resetForm").reset();
  msg.textContent = "";
  renderAuthState(currentUser);
  location.hash = "#roll";
  alert("Password updated. You're signed in.");
});

//Friendly message for expired or already used email links
if (location.hash.includes("otp_expired")) {
  location.hash = "#account";
  setAuthMode("login");
  authMsg.textContent =
    "That link expired or was already used. Try logging in, or request a new link.";
}

//Security settings
const secMsg = $("secMsg");

$("secPassBtn").addEventListener("click", async () => {
  const pw = $("secPass").value;
  if (pw.length < 8) {
    secMsg.textContent = "Password must be at least 8 characters.";
    return;
  }
  const { error } = await sb.auth.updateUser({ password: pw });
  secMsg.textContent = error ? friendlyAuthError(error) : "Password updated";
  if (!error) $("secPass").value = "";
});

$("secEmailBtn").addEventListener("click", async () => {
  const email = $("secEmail").value.trim();
  if (!email.includes("@")) {
    secMsg.textContent = "Enter a valid email.";
    return;
  }
  const { error } = await sb.auth.updateUser({ email });
  secMsg.textContent = error
    ? friendlyAuthError(error)
    : "Check both your old and new inbox to confirm the change.";
});

$("secOthersBtn").addEventListener("click", async () => {
  if ($("secDelete").value.trim() !== "DELETE") {
    secMsg.textContent = "Type  DELETE (in capitals) to confirm.";
    return;
  }
  if (!confirm("Delete your account for good? This can't be undone.")) return;

  const { error } = await sb.rpc("delete_my_account");
  if (error) {
    secMsg.textContent = "Couldn't delete: " + error.message;
    return;
  }
  try {
    await sb.auth.signOut();
  } catch {}
  creations.forEach((c) => delete c.sharedId); //Uploads are gone
  saveCreations();
  $("secDelete").value = "";
  location.hash = "#roll";
  alert("Your account was deleted.");
});

//Community
let communityPowers = [];
let mySharedStatus = {};
let isAdmin = false;
let lastShareUser = null;
let reportTarget = null;

const comGenre = $("comGenre");
const comSearch = $("comSearch");
const communityList = $("communityList");
const shareMsg = $("shareMsg");

//Never trust data from database
function cleanShared(row) {
  const d = row.data && typeof row.data === "object" ? row.data : {};
  const power = {
    id: "community-" + row.id,
    sharedId: row.id,
    custom: true,
    community: true,
    author: row.author_username || "unknown",
    name: String(row.name || "").slice(0, 60),
    genre: String(row.genre || ""),
    subcategory: String(row.subcategory || ""),
    rarity: RARITIES.includes(d.rarity) ? d.rarity : "common",
    tier: Math.min(5, Math.max(1, Number(d.tier) || 1)),
    alignment: ALIGNMENTS.includes(d.alignment) ? d.alignment : "neutral",
    contentRating: RATINGS.includes(d.contentRating)
      ? d.contentRating
      : "mature",
    skills: Array.isArray(d.skills) ? d.skills.slice(0, 12) : [],
    extras: d.extras,
  };
  const s = d.exampleScene;
  if (s && Array.isArray(s.text)) {
    power.exampleScene = {
      title: String(s.title || "Scene"),
      characterName: String(s.characterName || ""),
      unlockLevel: Math.min(10, Math.max(1, Number(s.unlockLevel) || 10)),
      text: s.text.slice(0, 80).map(String),
    };
  }
  return isValidCreation(power) && power.skills.length > 0 ? power : null;
}

async function loadCommunity() {
  const { data, error } = await sb
    .from("shared_powers")
    .select("*")
    .eq("status", "approved")
    .order("created_at", { ascending: false })
    .limit(200);
  if (error) {
    console.error(error);
    return;
  }
  communityPowers = (data || []).map(cleanShared).filter(Boolean);
  refreshPowerLists();
  renderCommunity();
}

function renderCommunity() {
  if (comGenre.options.length === 0) addOption(comGenre, "any", "Any genre");
  if (comGenre.options.length === 1 && genres.length) {
    genres.forEach((g) => addOption(comGenre, g.id, g.label));
  }
  const q = comSearch.value.trim().toLowerCase();
  const list = communityPowers.filter(
    (p) =>
      (comGenre.value === "any" || p.genre === comGenre.value) &&
      (!q ||
        p.name.toLowerCase().includes(q) ||
        p.author.toLowerCase().includes(q)),
  );
  if (list.length === 0) {
    communityList.innerHTML = `<p class="empty">${
      communityPowers.length
        ? "No matches."
        : "No community powers yet. Be the first to share one!"
    }</p>`;
    return;
  }
  communityList.innerHTML = list
    .map(
      (p) => `
    <div class="card">
      <div class="card-actions">
        <button data-action="fav" data-id="${esc(p.id)}">${isFavorite(p.id) ? "★ Saved" : "☆ Save"}</button>
        <button data-action="copy" data-id="${esc(p.id)}">Copy</button>
        <button data-action="report" data-id="${esc(p.id)}">⚑ Report</button>
      </div>
      ${powerCardHTML(p, 10)}
    </div>`,
    )
    .join("");
}

comGenre.addEventListener("change", renderCommunity);
comSearch.addEventListener("input", renderCommunity);
$("comRefresh").addEventListener("click", loadCommunity);

communityList.addEventListener("click", (e) => {
  const btn = e.target.closest("button[data-action]");
  if (!btn) return;
  const p = communityPowers.find((x) => x.id === btn.dataset.id);
  if (!p) return;
  if (btn.dataset.action === "fav") {
    toggleFavorites(p.id);
    renderCommunity();
    renderFavorites();
    renderProfileHeader();
  } else if (btn.dataset.action === "copy") {
    copyPowers([p], btn);
  } else if (btn.dataset.action === "report") {
    openReport(p);
  }
});

//Reporting
function openReport(power) {
  if (!currentUser) {
    alert("Please sign in to report content.");
    location.hash = "#account";
    return;
  }
  reportTarget = power.sharedId;
  $("reportMsg").textContent = "";
  $("reportDetails").value = "";
  $("reportDialog").showModal();
}

$("reportCancel").addEventListener("click", () => $("reportDialog").close());

$("reportForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const msg = $("reportMsg");
  msg.textContent = "Sending...";
  const { error } = await sb.from("reports").insert({
    power_id: reportTarget,
    reporter_id: currentUser.id,
    reason: $("reportReason").value,
    details: $("reportDetails").value.trim(),
  });
  if (error) {
    msg.textContent =
      error.code === "23505"
        ? "You already reported this power."
        : "Couldn't send: " + error.message;
    return;
  }
  msg.textContent = "Thanks, we'll review it.";
  setTimeout(() => $("reportDialog").close(), 1200);
});

//Sharing my own powers
function shareData(p) {
  const data = {
    rarity: p.rarity,
    tier: p.tier,
    alignment: p.alignment,
    contentRating: p.contentRating,
    skills: p.skills,
    extras: p.extras,
  };
  if (p.exampleScene) data.exampleScene = p.exampleScene;
  return data;
}

async function syncShare(power) {
  try {
    if (power.visibility !== "share") {
      if (power.sharedId && currentUser) {
        await sb.from("shared_powers").delete().eq("id", power.sharedId);
        delete power.sharedId;
      }
      return "";
    }
    if (!currentUser) return "Saved on this device. Sign in to share globally.";

    const row = {
      name: power.name,
      genre: power.genre,
      subcategory: power.subcategory,
      data: shareData(power),
    };
    if (power.sharedId) {
      const { error } = await sb
        .from("shared_powers")
        .update(row)
        .eq("id", power.sharedId);
      if (error) throw error;
    } else {
      const { data, error } = await sb
        .from("shared_powers")
        .insert({ ...row, author_id: currentUser.id })
        .select("id")
        .single();
      if (error) throw error;
      power.sharedId = data.id;
    }
    return "Sent for review. It goes live in Community once approved.";
  } catch (err) {
    console.error(err);
    return (
      "Saved on this device, but sharing failed: " +
      (err.message || "unknown error")
    );
  }
}

function shareStatusText(c) {
  if (c.visibility !== "share") return "Private";
  if (!c.sharedId)
    return currentUser
      ? "Waiting to upload"
      : "Marked to share (sign in to upload)";
  const s = mySharedStatus[c.sharedId];
  if (!s) return "Shared (checking status...)";
  if (s.status === "approved") return "Live in Community";
  if (s.status === "rejected")
    return "Not approved" + (s.review_note ? ": " + s.review_note : "");
  return "Pending review";
}

async function loadMyShare() {
  mySharedStatus = {};
  if (currentUser) {
    const { data } = await sb
      .from("shared_powers")
      .select("id,status,review_note")
      .eq("author_id", currentUser.id);
    (data || []).forEach((r) => (mySharedStatus[r.id] = r));
  }
  renderCreations();
}

function onUserChange(user) {
  const id = user ? user.id : null;
  if (id === lastShareUser) return;
  lastShareUser = id;
  mySharedStatus = {};
  isAdmin = false;
  $("adminRow").hidden = true;
  if (user) {
    loadMyShare();
    checkAdmin();
  } else {
    renderCreations();
  }
}

//Admin review
async function checkAdmin() {
  const { data } = await sb.rpc("is_admin");
  isAdmin = data === true;
  $("adminRow").hidden = !isAdmin;
  if (isAdmin && location.hash === "#review") loadReview();
}

$("adminRow").addEventListener("click", () => {
  location.hash = "#review";
});
$("reviewRefresh").addEventListener("click", loadReview);

async function loadReview() {
  const pend = $("pendingList");
  const reps = $("reportList");
  if (!isAdmin) {
    pend.innerHTML = `<p class="empty">Admins only.</p>`;
    reps.innerHTML = "";
    return;
  }
  const [p, r] = await Promise.all([
    sb
      .from("shared_powers")
      .select("*")
      .eq("status", "pending")
      .order("created_at"),
    sb
      .from("reports")
      .select(
        "id,power_id,reason,details,created_at,shared_powers(id,name,author_username,status,genre,subcategory,data)",
      )
      .eq("status", "open")
      .order("created_at"),
  ]);

  const pending = p.data || [];
  pend.innerHTML = pending.length
    ? pending
        .map((row) => {
          const power = cleanShared(row);
          return `
        <div class="card">
          <div class="card-actions">
            <button data-action="approve" data-id="${esc(row.id)}">Approve</button>
            <button data-action="reject" data-id="${esc(row.id)}">Reject</button>
          </div>
          ${power ? powerCardHTML(power, 10) : `<p class="empty">Malformed data: ${esc(row.name)}</p>`}
        </div>`;
        })
        .join("")
    : `<p class="empty">Nothing waiting for review.</p>`;

  const reports = r.data || [];
  reps.innerHTML = reports.length
    ? reports
        .map((rep) => {
          const sp = rep.shared_powers;
          const power = sp ? cleanShared(sp) : null;
          return `
        <div class="card">
          <p><strong>${esc(rep.reason)}</strong> · ${esc(new Date(rep.created_at).toLocaleDateString())}</p>
          ${rep.details ? `<p>${esc(rep.details)}</p>` : ""}
          <div class="card-actions">
            <button data-action="remove" data-id="${esc(rep.power_id)}">Remove power</button>
            <button data-action="dismiss" data-report="${esc(rep.id)}">Dismiss</button>
          </div>
          <details class="scene">
            <summary>${esc(sp ? sp.name : "(deleted)")} by @${esc(sp ? sp.author_username : "?")} (${esc(sp ? sp.status : "")})</summary>
            ${power ? powerCardHTML(power, 10) : ""}
          </details>
        </div>`;
        })
        .join("")
    : `<p class="empty">No open reports.</p>`;
}

async function reviewDone(error) {
  if (error) {
    alert("Couldn't do that: " + error.message);
    return;
  }
  await loadReview();
  await loadCommunity();
}

$("pendingList").addEventListener("click", async (e) => {
  const btn = e.target.closest("button[data-action]");
  if (!btn) return;
  const id = btn.dataset.id;
  if (btn.dataset.action === "approve") {
    const { error } = await sb
      .from("shared_powers")
      .update({ status: "approved", review_note: "" })
      .eq("id", id);
    reviewDone(error);
  } else if (btn.dataset.action === "reject") {
    const note = prompt("Reason (the author will see this):", "");
    if (note === null) return;
    const { error } = await sb
      .from("shared_powers")
      .update({ status: "rejected", review_note: note.trim().slice(0, 200) })
      .eq("id", id);
    reviewDone(error);
  }
});

$("reportList").addEventListener("click", async (e) => {
  const btn = e.target.closest("button[data-action]");
  if (!btn) return;
  if (btn.dataset.action === "dismiss") {
    const { error } = await sb
      .from("reports")
      .update({ status: "resolved" })
      .eq("id", btn.dataset.report);
    reviewDone(error);
  } else if (btn.dataset.action === "remove") {
    if (!confirm("Remove this power from Community?")) return;
    const id = btn.dataset.id;
    const first = await sb
      .from("shared_powers")
      .update({ status: "rejected", review_note: "Removed after a report." })
      .eq("id", id);
    if (first.error) return reviewDone(first.error);
    const { error } = await sb
      .from("reports")
      .update({ status: "resolved" })
      .eq("power_id", id);
    reviewDone(error);
  }
});

//Navigation
const TABS = [
  "roll",
  "mixer",
  "profiles",
  "creations",
  "library",
  "community",
  "settings",
  "account",
  "review",
];

function showTab() {
  const name = location.hash.replace("#", "");
  const active = TABS.includes(name) ? name : "roll";
  if (active !== "settings") showSub("");

  TABS.forEach((t) => {
    $("tab-" + t).hidden = t !== active;
  });

  document.querySelectorAll("#tabs a").forEach((a) => {
    a.classList.toggle("active", a.dataset.tab === active);
  });
  if (active === "community") renderCommunity();
  if (active === "review") loadReview();
  updateSigninPrompt();

  window.scrollTo(0, 0);
}

window.addEventListener("hashchange", showTab);
showTab();

loadData();
