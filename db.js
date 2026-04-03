// Database layer — sql.js (SQLite compiled to WASM)
// Persists to IndexedDB via manual save/load of the .db file bytes

const DB_NAME = 'nutritrack';
const DB_STORE = 'database';
const DB_KEY = 'main';
const SCHEMA_VERSION = 7; // bump this to force a full reset

let _db = null;
let _SQL = null;

// --- IndexedDB persistence ---

function openIDB() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(DB_STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function loadBytes() {
  const idb = await openIDB();
  return new Promise((resolve, reject) => {
    const tx = idb.transaction(DB_STORE, 'readonly');
    const req = tx.objectStore(DB_STORE).get(DB_KEY);
    req.onsuccess = () => resolve(req.result || null);
    req.onerror = () => reject(req.error);
  });
}

async function saveBytes(bytes) {
  const idb = await openIDB();
  return new Promise((resolve, reject) => {
    const tx = idb.transaction(DB_STORE, 'readwrite');
    tx.objectStore(DB_STORE).put(bytes, DB_KEY);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

async function loadSchemaVersion() {
  const idb = await openIDB();
  return new Promise((resolve, reject) => {
    const tx = idb.transaction(DB_STORE, 'readonly');
    const req = tx.objectStore(DB_STORE).get('schema_version');
    req.onsuccess = () => resolve(req.result || 0);
    req.onerror = () => reject(req.error);
  });
}

async function saveSchemaVersion(v) {
  const idb = await openIDB();
  return new Promise((resolve, reject) => {
    const tx = idb.transaction(DB_STORE, 'readwrite');
    tx.objectStore(DB_STORE).put(v, 'schema_version');
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

// --- Public API ---

async function initDB() {
  if (_db) return _db;
  _SQL = await initSqlJs({ locateFile: f => `https://cdnjs.cloudflare.com/ajax/libs/sql.js/1.10.3/${f}` });

  const savedVersion = await loadSchemaVersion();
  let bytes = null;
  if (savedVersion >= SCHEMA_VERSION) {
    bytes = await loadBytes();
  }
  // If schema is outdated or no DB, start fresh
  _db = bytes ? new _SQL.Database(bytes) : new _SQL.Database();

  // Create tables individually — sql.js run() only executes the first statement in a multi-statement string
  _db.run(`CREATE TABLE IF NOT EXISTS ingredients (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    serving_label TEXT DEFAULT '1 serving',
    calories REAL DEFAULT 0,
    protein_g REAL DEFAULT 0,
    carbs_g REAL DEFAULT 0,
    fat_g REAL DEFAULT 0,
    fiber_g REAL DEFAULT 0,
    water_ml REAL DEFAULT 0,
    created_at TEXT DEFAULT (datetime('now'))
  )`);

  _db.run(`CREATE TABLE IF NOT EXISTS roster_meals (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    meal_type TEXT CHECK(meal_type IN ('go-to','safe','backup','social')),
    memo TEXT,
    created_at TEXT DEFAULT (datetime('now'))
  )`);

  _db.run(`CREATE TABLE IF NOT EXISTS roster_meal_ingredients (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    roster_meal_id INTEGER NOT NULL REFERENCES roster_meals(id) ON DELETE CASCADE,
    ingredient_id INTEGER NOT NULL REFERENCES ingredients(id) ON DELETE CASCADE,
    servings REAL DEFAULT 1
  )`);

  _db.run(`CREATE TABLE IF NOT EXISTS log_entries (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    date TEXT NOT NULL,
    time TEXT,
    roster_meal_id INTEGER REFERENCES roster_meals(id) ON DELETE SET NULL,
    rogue_name TEXT,
    rogue_calories REAL,
    rogue_protein_g REAL,
    rogue_carbs_g REAL,
    rogue_fat_g REAL,
    rogue_fiber_g REAL,
    rogue_water_ml REAL,
    memo TEXT,
    created_at TEXT DEFAULT (datetime('now'))
  )`);

  _db.run(`CREATE TABLE IF NOT EXISTS plans (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    started_on TEXT NOT NULL,
    label TEXT,
    daily_calories REAL,
    daily_protein_g REAL,
    daily_carbs_g REAL,
    daily_fat_g REAL,
    daily_fiber_g REAL,
    daily_water_ml REAL,
    dir_calories TEXT DEFAULT 'ceiling',
    dir_protein TEXT DEFAULT 'floor',
    dir_carbs TEXT DEFAULT 'target',
    dir_fat TEXT DEFAULT 'ceiling',
    dir_fiber TEXT DEFAULT 'floor',
    dir_water TEXT DEFAULT 'floor',
    created_at TEXT DEFAULT (datetime('now'))
  )`);


  await saveSchemaVersion(SCHEMA_VERSION);
  await persist();
  return _db;
}

async function persist() {
  if (!_db) return;
  const data = _db.export();
  await saveBytes(data);
}

// ============================================================
// INGREDIENTS
// ============================================================

async function addIngredient(ing) {
  const db = await initDB();
  db.run(
    `INSERT INTO ingredients (name, serving_label, calories, protein_g, carbs_g, fat_g, fiber_g, water_ml)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [ing.name, ing.serving_label || '1 serving', ing.calories || 0, ing.protein_g || 0, ing.carbs_g || 0, ing.fat_g || 0, ing.fiber_g || 0, ing.water_ml || 0]
  );
  await persist();
  return db.exec(`SELECT last_insert_rowid() as id`)[0].values[0][0];
}

async function updateIngredient(id, ing) {
  const db = await initDB();
  db.run(
    `UPDATE ingredients SET name=?, serving_label=?, calories=?, protein_g=?, carbs_g=?, fat_g=?, fiber_g=?, water_ml=? WHERE id=?`,
    [ing.name, ing.serving_label || '1 serving', ing.calories || 0, ing.protein_g || 0, ing.carbs_g || 0, ing.fat_g || 0, ing.fiber_g || 0, ing.water_ml || 0, id]
  );
  await persist();
}

async function deleteIngredient(id) {
  const db = await initDB();
  db.run(`DELETE FROM ingredients WHERE id = ?`, [id]);
  await persist();
}

async function getAllIngredients() {
  const db = await initDB();
  const stmt = db.prepare(`SELECT * FROM ingredients ORDER BY name ASC`);
  const rows = [];
  while (stmt.step()) rows.push(stmt.getAsObject());
  stmt.free();
  return rows;
}

async function searchIngredients(query) {
  const db = await initDB();
  const stmt = db.prepare(`SELECT * FROM ingredients WHERE name LIKE ? ORDER BY name ASC LIMIT 20`);
  stmt.bind([`%${query}%`]);
  const rows = [];
  while (stmt.step()) rows.push(stmt.getAsObject());
  stmt.free();
  return rows;
}

// ============================================================
// ROSTER MEALS
// ============================================================

async function addRosterMeal(meal) {
  const db = await initDB();
  db.run(
    `INSERT INTO roster_meals (name, meal_type, memo) VALUES (?, ?, ?)`,
    [meal.name, meal.meal_type || null, meal.memo || null]
  );
  const mealId = db.exec(`SELECT last_insert_rowid() as id`)[0].values[0][0];
  // Add ingredients
  if (meal.ingredients && meal.ingredients.length) {
    for (const item of meal.ingredients) {
      db.run(
        `INSERT INTO roster_meal_ingredients (roster_meal_id, ingredient_id, servings) VALUES (?, ?, ?)`,
        [mealId, item.ingredient_id, item.servings || 1]
      );
    }
  }
  await persist();
  return mealId;
}

async function updateRosterMeal(id, meal) {
  const db = await initDB();
  db.run(`UPDATE roster_meals SET name=?, meal_type=?, memo=? WHERE id=?`,
    [meal.name, meal.meal_type || null, meal.memo || null, id]);
  // Replace ingredients
  db.run(`DELETE FROM roster_meal_ingredients WHERE roster_meal_id = ?`, [id]);
  if (meal.ingredients && meal.ingredients.length) {
    for (const item of meal.ingredients) {
      db.run(
        `INSERT INTO roster_meal_ingredients (roster_meal_id, ingredient_id, servings) VALUES (?, ?, ?)`,
        [id, item.ingredient_id, item.servings || 1]
      );
    }
  }
  await persist();
}

async function deleteRosterMeal(id) {
  const db = await initDB();
  db.run(`DELETE FROM roster_meal_ingredients WHERE roster_meal_id = ?`, [id]);
  db.run(`DELETE FROM roster_meals WHERE id = ?`, [id]);
  await persist();
}

async function getAllRosterMeals() {
  const db = await initDB();
  const stmt = db.prepare(`SELECT * FROM roster_meals ORDER BY meal_type, name ASC`);
  const meals = [];
  while (stmt.step()) meals.push(stmt.getAsObject());
  stmt.free();
  // Attach ingredients + computed macros to each meal
  for (const meal of meals) {
    meal.ingredients = await getRosterMealIngredients(meal.id);
    meal.macros = computeMealMacros(meal.ingredients);
  }
  return meals;
}

async function getRosterMeal(id) {
  const db = await initDB();
  const stmt = db.prepare(`SELECT * FROM roster_meals WHERE id = ?`);
  stmt.bind([id]);
  let meal = null;
  if (stmt.step()) meal = stmt.getAsObject();
  stmt.free();
  if (meal) {
    meal.ingredients = await getRosterMealIngredients(meal.id);
    meal.macros = computeMealMacros(meal.ingredients);
  }
  return meal;
}

async function getRosterMealIngredients(mealId) {
  const db = await initDB();
  const stmt = db.prepare(`
    SELECT rmi.id as rmi_id, rmi.servings, i.*
    FROM roster_meal_ingredients rmi
    JOIN ingredients i ON i.id = rmi.ingredient_id
    WHERE rmi.roster_meal_id = ?
    ORDER BY i.name
  `);
  stmt.bind([mealId]);
  const rows = [];
  while (stmt.step()) rows.push(stmt.getAsObject());
  stmt.free();
  return rows;
}

function computeMealMacros(ingredients) {
  const m = { calories: 0, protein_g: 0, carbs_g: 0, fat_g: 0, fiber_g: 0, water_ml: 0 };
  for (const item of ingredients) {
    const s = item.servings || 1;
    m.calories += (item.calories || 0) * s;
    m.protein_g += (item.protein_g || 0) * s;
    m.carbs_g += (item.carbs_g || 0) * s;
    m.fat_g += (item.fat_g || 0) * s;
    m.fiber_g += (item.fiber_g || 0) * s;
    m.water_ml += (item.water_ml || 0) * s;
  }
  return m;
}

// ============================================================
// LOG ENTRIES
// ============================================================

async function addLogEntry(entry) {
  const db = await initDB();
  db.run(
    `INSERT INTO log_entries (date, time, roster_meal_id, rogue_name, rogue_calories, rogue_protein_g, rogue_carbs_g, rogue_fat_g, rogue_fiber_g, rogue_water_ml, memo)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [entry.date, entry.time || null, entry.roster_meal_id || null,
     entry.rogue_name || null, entry.rogue_calories || null, entry.rogue_protein_g || null,
     entry.rogue_carbs_g || null, entry.rogue_fat_g || null, entry.rogue_fiber_g || null,
     entry.rogue_water_ml || null, entry.memo || null]
  );
  await persist();
}

async function deleteLogEntry(id) {
  const db = await initDB();
  db.run(`DELETE FROM log_entries WHERE id = ?`, [id]);
  await persist();
}

async function getLogEntries(startDate, endDate) {
  const db = await initDB();
  const stmt = db.prepare(`
    SELECT le.*, rm.name as meal_name, rm.meal_type
    FROM log_entries le
    LEFT JOIN roster_meals rm ON rm.id = le.roster_meal_id
    ORDER BY le.date DESC, le.time DESC
  `);
  // We filter in JS since we need to resolve macros anyway
  const rows = [];
  while (stmt.step()) {
    const row = stmt.getAsObject();
    if (row.date >= startDate && row.date <= endDate) rows.push(row);
  }
  stmt.free();

  // Resolve macros for roster entries
  for (const row of rows) {
    if (row.roster_meal_id) {
      const meal = await getRosterMeal(row.roster_meal_id);
      if (meal) {
        row.resolved_macros = meal.macros;
        row.meal_name = meal.name;
        row.meal_type = meal.meal_type;
      }
    } else {
      // Rogue entry
      row.resolved_macros = {
        calories: row.rogue_calories || 0,
        protein_g: row.rogue_protein_g || 0,
        carbs_g: row.rogue_carbs_g || 0,
        fat_g: row.rogue_fat_g || 0,
        fiber_g: row.rogue_fiber_g || 0,
        water_ml: row.rogue_water_ml || 0,
      };
    }
  }
  return rows;
}

// ============================================================
// PLANS (unchanged)
// ============================================================

async function savePlan(plan) {
  const db = await initDB();
  db.run(
    `INSERT INTO plans (started_on, label, daily_calories, daily_protein_g, daily_carbs_g, daily_fat_g, daily_fiber_g, daily_water_ml, dir_calories, dir_protein, dir_carbs, dir_fat, dir_fiber, dir_water)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [plan.started_on, plan.label || null, plan.daily_calories, plan.daily_protein_g, plan.daily_carbs_g, plan.daily_fat_g, plan.daily_fiber_g, plan.daily_water_ml,
     plan.dir_calories || 'ceiling', plan.dir_protein || 'floor', plan.dir_carbs || 'target', plan.dir_fat || 'ceiling', plan.dir_fiber || 'floor', plan.dir_water || 'floor']
  );
  await persist();
}

async function getActivePlan(date) {
  const db = await initDB();
  const stmt = db.prepare(`SELECT * FROM plans WHERE started_on <= ? ORDER BY started_on DESC, created_at DESC LIMIT 1`);
  stmt.bind([date]);
  let plan = null;
  if (stmt.step()) plan = stmt.getAsObject();
  stmt.free();
  return plan;
}

async function getPlanEndDate(plan) {
  const db = await initDB();
  const stmt = db.prepare(`SELECT started_on FROM plans WHERE started_on > ? ORDER BY started_on ASC LIMIT 1`);
  stmt.bind([plan.started_on]);
  let endDate = null;
  if (stmt.step()) {
    const next = stmt.getAsObject();
    const d = new Date(next.started_on + 'T00:00:00');
    d.setDate(d.getDate() - 1);
    endDate = d.toISOString().slice(0, 10);
  }
  stmt.free();
  return endDate;
}

async function getAllPlans() {
  const db = await initDB();
  const stmt = db.prepare(`SELECT * FROM plans ORDER BY started_on DESC`);
  const rows = [];
  while (stmt.step()) rows.push(stmt.getAsObject());
  stmt.free();
  return rows;
}

async function deletePlan(id) {
  const db = await initDB();
  db.run(`DELETE FROM plans WHERE id = ?`, [id]);
  await persist();
}

// --- Export DB for backup ---
async function exportDB() {
  const db = await initDB();
  return db.export();
}
