// ============================================================
// Nutrition Tracker — Main App
// ============================================================

let currentView = 'log';
let editingIngredientId = null;
let editingMealDefId = null;
let mealDefIngredients = []; // temp list while composing a meal

// --- Helpers ---

function today() { return new Date().toISOString().slice(0, 10); }

function formatDate(dateStr) {
  const d = new Date(dateStr + 'T00:00:00');
  return d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
}

function toast(msg) {
  const el = document.getElementById('toast');
  el.textContent = msg;
  el.classList.add('show');
  setTimeout(() => el.classList.remove('show'), 2000);
}

function num(v) { const n = parseFloat(v); return isNaN(n) ? 0 : n; }

function macroStr(m) {
  return `${Math.round(m.calories)} cal · ${Math.round(m.protein_g)}p · ${Math.round(m.carbs_g)}c · ${Math.round(m.fat_g)}f`
    + (m.fiber_g ? ` · ${Math.round(m.fiber_g)} fiber` : '');
}

function badgeClass(type) {
  if (!type) return 'badge-rogue';
  return `badge-${type}`;
}

function badgeLabel(type) {
  return type || 'off-roster';
}

// --- Navigation ---

function switchView(view) {
  currentView = view;
  document.querySelectorAll('.view').forEach(v => v.classList.remove('active'));
  document.getElementById(`view-${view}`).classList.add('active');
  document.querySelectorAll('nav.bottom-nav button').forEach(b => b.classList.remove('active'));
  document.querySelector(`[data-view="${view}"]`).classList.add('active');

  if (view === 'log') refreshLog();
  if (view === 'roster') refreshRoster();
  if (view === 'plan') refreshPlanView();
  if (view === 'dashboard') refreshDashboard();
}

function switchRosterSub(sub) {
  document.querySelectorAll('.roster-sub').forEach(s => s.classList.remove('active'));
  document.getElementById(`roster-sub-${sub}`).classList.add('active');
  document.querySelectorAll('.sub-nav-btn').forEach(b => b.classList.remove('active'));
  document.querySelector(`[data-sub="${sub}"]`).classList.add('active');
}

// ============================================================
// LOG VIEW
// ============================================================

function openRosterPicker() {
  refreshRosterPicker();
  document.getElementById('roster-picker').style.display = 'block';
  document.getElementById('log-picker-section').style.display = 'none';
  document.getElementById('log-fab').style.display = 'none';
}

function closeRosterPicker() {
  document.getElementById('roster-picker').style.display = 'none';
  document.getElementById('log-picker-section').style.display = 'block';
  document.getElementById('log-fab').style.display = '';
}

async function refreshRosterPicker() {
  const meals = await getAllRosterMeals();
  const container = document.getElementById('roster-picker-list');
  if (meals.length === 0) {
    container.innerHTML = '<div class="empty-state"><p>No meals in your roster yet.<br>Add some in the Roster tab first.</p></div>';
    return;
  }
  // Group by meal_type
  const groups = {};
  const typeOrder = ['go-to', 'safe', 'backup', 'social'];
  for (const m of meals) {
    const t = m.meal_type || 'untyped';
    if (!groups[t]) groups[t] = [];
    groups[t].push(m);
  }
  let html = '';
  for (const type of typeOrder) {
    if (!groups[type]) continue;
    html += `<div class="section-header">${type}</div>`;
    for (const m of groups[type]) {
      html += `
        <div class="roster-pick-item" onclick="logRosterMeal(${m.id})">
          <div style="font-weight:600; font-size:0.9rem">${m.name}</div>
          <div class="meal-macros">${macroStr(m.macros)}</div>
        </div>`;
    }
  }
  container.innerHTML = html;
}

async function logRosterMeal(rosterMealId) {
  await addLogEntry({
    date: today(),
    time: new Date().toTimeString().slice(0, 5),
    roster_meal_id: rosterMealId,
  });
  toast('Logged');
  closeRosterPicker();
  refreshLog();
}

// --- Rogue entry ---

function openRogueForm() {
  document.getElementById('roster-picker').style.display = 'none';
  document.getElementById('rogue-form').style.display = 'block';
  document.getElementById('rogue-date').value = today();
  document.getElementById('rogue-time').value = new Date().toTimeString().slice(0, 5);
  document.getElementById('rogue-name').value = '';
  document.getElementById('rogue-calories').value = '';
  document.getElementById('rogue-protein').value = '';
  document.getElementById('rogue-carbs').value = '';
  document.getElementById('rogue-fat').value = '';
  document.getElementById('rogue-fiber').value = '';
  document.getElementById('rogue-water').value = '';
  document.getElementById('rogue-memo').value = '';
}

function closeRogueForm() {
  document.getElementById('rogue-form').style.display = 'none';
  document.getElementById('log-picker-section').style.display = 'block';
  document.getElementById('log-fab').style.display = '';
}

async function saveRogueEntry() {
  const name = document.getElementById('rogue-name').value;
  if (!name) { toast('Give it a name'); return; }
  await addLogEntry({
    date: document.getElementById('rogue-date').value,
    time: document.getElementById('rogue-time').value || null,
    rogue_name: name,
    rogue_calories: num(document.getElementById('rogue-calories').value),
    rogue_protein_g: num(document.getElementById('rogue-protein').value),
    rogue_carbs_g: num(document.getElementById('rogue-carbs').value),
    rogue_fat_g: num(document.getElementById('rogue-fat').value),
    rogue_fiber_g: num(document.getElementById('rogue-fiber').value),
    rogue_water_ml: num(document.getElementById('rogue-water').value),
    memo: document.getElementById('rogue-memo').value || null,
  });
  toast('Logged (off-roster)');
  closeRogueForm();
  refreshLog();
}

async function removeLogEntry(id) {
  if (!confirm('Delete this entry?')) return;
  await deleteLogEntry(id);
  toast('Deleted');
  refreshLog();
}

async function refreshLog() {
  const end = today();
  const start = new Date(Date.now() - 14 * 86400000).toISOString().slice(0, 10);
  const entries = await getLogEntries(start, end);
  const container = document.getElementById('log-list');

  if (entries.length === 0) {
    container.innerHTML = '<div class="empty-state"><p>No meals logged yet.<br>Tap + to log from your roster.</p></div>';
    return;
  }

  const groups = {};
  entries.forEach(e => {
    if (!groups[e.date]) groups[e.date] = [];
    groups[e.date].push(e);
  });

  let html = '';
  for (const [date, items] of Object.entries(groups)) {
    const dayCal = items.reduce((s, e) => s + (e.resolved_macros?.calories || 0), 0);
    html += `<div class="day-header">${formatDate(date)} &mdash; ${Math.round(dayCal)} cal</div>`;
    for (const e of items) {
      const m = e.resolved_macros || {};
      const name = e.roster_meal_id ? e.meal_name : (e.rogue_name || 'Unknown');
      const type = e.meal_type || null;
      html += `
        <div class="meal-item">
          <div class="meal-info">
            <div>
              <span class="meal-type-badge ${badgeClass(type)}">${badgeLabel(type)}</span>
              ${e.time ? `<span class="meal-time">${e.time}</span>` : ''}
            </div>
            <div class="meal-macros" style="font-weight:500">${name}</div>
            <div class="meal-macros">${macroStr(m)}</div>
            ${e.memo ? `<div class="meal-macros" style="font-style:italic">${e.memo}</div>` : ''}
          </div>
          <div class="meal-actions">
            <button onclick="removeLogEntry(${e.id})" title="Delete">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>
            </button>
          </div>
        </div>`;
    }
  }
  container.innerHTML = html;
}

// ============================================================
// ROSTER VIEW — INGREDIENTS
// ============================================================

function openIngredientForm(ing = null) {
  editingIngredientId = ing ? ing.id : null;
  document.getElementById('ingredient-form-title').textContent = ing ? 'Edit Ingredient' : 'Add Ingredient';
  document.getElementById('ing-name').value = ing ? ing.name : '';
  document.getElementById('ing-serving').value = ing ? ing.serving_label : '';
  document.getElementById('ing-calories').value = ing ? ing.calories : '';
  document.getElementById('ing-protein').value = ing ? ing.protein_g : '';
  document.getElementById('ing-carbs').value = ing ? ing.carbs_g : '';
  document.getElementById('ing-fat').value = ing ? ing.fat_g : '';
  document.getElementById('ing-fiber').value = ing ? ing.fiber_g : '';
  document.getElementById('ing-water').value = ing ? ing.water_ml : '';
  document.getElementById('ingredient-form').style.display = 'block';
  document.getElementById('ingredient-list-section').style.display = 'none';
}

function closeIngredientForm() {
  document.getElementById('ingredient-form').style.display = 'none';
  document.getElementById('ingredient-list-section').style.display = 'block';
  editingIngredientId = null;
}

async function saveIngredientForm() {
  const name = document.getElementById('ing-name').value;
  if (!name) { toast('Name is required'); return; }
  const ing = {
    name,
    serving_label: document.getElementById('ing-serving').value || '1 serving',
    calories: num(document.getElementById('ing-calories').value),
    protein_g: num(document.getElementById('ing-protein').value),
    carbs_g: num(document.getElementById('ing-carbs').value),
    fat_g: num(document.getElementById('ing-fat').value),
    fiber_g: num(document.getElementById('ing-fiber').value),
    water_ml: num(document.getElementById('ing-water').value),
  };
  if (editingIngredientId) {
    await updateIngredient(editingIngredientId, ing);
    toast('Updated');
  } else {
    await addIngredient(ing);
    toast('Added');
  }
  closeIngredientForm();
  refreshIngredientList();
}

async function removeIngredient(id) {
  if (!confirm('Delete this ingredient?')) return;
  await deleteIngredient(id);
  toast('Deleted');
  refreshIngredientList();
}

async function refreshIngredientList() {
  const ings = await getAllIngredients();
  const container = document.getElementById('ingredient-list');
  if (ings.length === 0) {
    container.innerHTML = '<div class="empty-state"><p>No ingredients yet.</p></div>';
    return;
  }
  let html = '<div class="card">';
  for (const i of ings) {
    html += `
      <div class="ing-item">
        <div class="ing-info">
          <div class="ing-name">${i.name}</div>
          <div class="ing-detail">${i.serving_label} · ${Math.round(i.calories)} cal · ${Math.round(i.protein_g)}p · ${Math.round(i.carbs_g)}c · ${Math.round(i.fat_g)}f</div>
        </div>
        <div class="meal-actions">
          <button onclick="editIngredient(${i.id})" title="Edit">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>
          </button>
          <button onclick="removeIngredient(${i.id})" title="Delete">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>
          </button>
        </div>
      </div>`;
  }
  html += '</div>';
  container.innerHTML = html;
}

async function editIngredient(id) {
  const ings = await getAllIngredients();
  const ing = ings.find(i => i.id === id);
  if (ing) openIngredientForm(ing);
}

// ============================================================
// ROSTER VIEW — MEAL DEFINITIONS
// ============================================================

function openMealDefForm(meal = null) {
  editingMealDefId = meal ? meal.id : null;
  mealDefIngredients = meal ? meal.ingredients.map(i => ({
    ingredient_id: i.id,
    name: i.name,
    serving_label: i.serving_label,
    servings: i.servings,
    calories: i.calories,
    protein_g: i.protein_g,
    carbs_g: i.carbs_g,
    fat_g: i.fat_g,
    fiber_g: i.fiber_g,
    water_ml: i.water_ml,
  })) : [];

  document.getElementById('meal-def-form-title').textContent = meal ? 'Edit Meal' : 'Create Meal';
  document.getElementById('mdef-name').value = meal ? meal.name : '';
  document.getElementById('mdef-memo').value = meal ? (meal.memo || '') : '';

  // Meal type
  document.querySelectorAll('#meal-def-form .meal-type-btn').forEach(b => {
    b.classList.toggle('selected', meal && b.dataset.type === meal.meal_type);
  });

  populateIngredientSelect();
  renderMealDefIngredients();

  document.getElementById('meal-def-form').style.display = 'block';
  document.getElementById('meal-def-list-section').style.display = 'none';
}

function closeMealDefForm() {
  document.getElementById('meal-def-form').style.display = 'none';
  document.getElementById('meal-def-list-section').style.display = 'block';
  editingMealDefId = null;
  mealDefIngredients = [];
}

async function populateIngredientSelect() {
  _ingredientCache = await getAllIngredients();
  const sel = document.getElementById('mdef-ing-select');
  sel.innerHTML = '<option value="">Pick ingredient...</option>';
  for (const i of _ingredientCache) {
    sel.innerHTML += `<option value="${i.id}">${i.name} (${i.serving_label})</option>`;
  }
}

function addIngredientToMeal() {
  const sel = document.getElementById('mdef-ing-select');
  const id = parseInt(sel.value);
  if (!id) { toast('Pick an ingredient'); return; }
  const opt = sel.options[sel.selectedIndex];
  const servings = num(document.getElementById('mdef-ing-servings').value) || 1;

  // We need macro data — find it from the select text (hacky) or re-query
  // Simpler: store ingredient data globally during populateIngredientSelect
  const existing = _ingredientCache.find(i => i.id === id);
  if (!existing) return;

  mealDefIngredients.push({
    ingredient_id: id,
    name: existing.name,
    serving_label: existing.serving_label,
    servings,
    calories: existing.calories,
    protein_g: existing.protein_g,
    carbs_g: existing.carbs_g,
    fat_g: existing.fat_g,
    fiber_g: existing.fiber_g,
    water_ml: existing.water_ml,
  });

  sel.value = '';
  document.getElementById('mdef-ing-servings').value = '1';
  renderMealDefIngredients();
}

function removeMealDefIngredient(idx) {
  mealDefIngredients.splice(idx, 1);
  renderMealDefIngredients();
}

function renderMealDefIngredients() {
  const container = document.getElementById('mdef-ingredients-list');
  if (mealDefIngredients.length === 0) {
    container.innerHTML = '<div style="color:var(--text-secondary); font-size:0.82rem; padding:8px 0">No ingredients added yet</div>';
    document.getElementById('mdef-macro-total').innerHTML = '';
    return;
  }
  let html = '';
  const totals = { calories: 0, protein_g: 0, carbs_g: 0, fat_g: 0, fiber_g: 0, water_ml: 0 };
  for (let idx = 0; idx < mealDefIngredients.length; idx++) {
    const item = mealDefIngredients[idx];
    const s = item.servings || 1;
    totals.calories += (item.calories || 0) * s;
    totals.protein_g += (item.protein_g || 0) * s;
    totals.carbs_g += (item.carbs_g || 0) * s;
    totals.fat_g += (item.fat_g || 0) * s;
    totals.fiber_g += (item.fiber_g || 0) * s;
    totals.water_ml += (item.water_ml || 0) * s;

    html += `
      <div class="mdef-ing-item">
        <span class="mdef-ing-name">${item.name}</span>
        <span class="mdef-ing-qty">${s} × ${item.serving_label}</span>
        <button class="mdef-ing-remove" onclick="removeMealDefIngredient(${idx})">×</button>
      </div>`;
  }
  container.innerHTML = html;
  document.getElementById('mdef-macro-total').innerHTML = `
    <strong>Meal total:</strong> ${macroStr(totals)}
  `;
}

function getSelectedMealType() {
  const sel = document.querySelector('#meal-def-form .meal-type-btn.selected');
  return sel ? sel.dataset.type : null;
}

async function saveMealDefForm() {
  const name = document.getElementById('mdef-name').value;
  if (!name) { toast('Name is required'); return; }
  const mealType = getSelectedMealType();

  const meal = {
    name,
    meal_type: mealType,
    memo: document.getElementById('mdef-memo').value || null,
    ingredients: mealDefIngredients.map(i => ({
      ingredient_id: i.ingredient_id,
      servings: i.servings || 1,
    })),
  };

  if (editingMealDefId) {
    await updateRosterMeal(editingMealDefId, meal);
    toast('Updated');
  } else {
    await addRosterMeal(meal);
    toast('Meal created');
  }
  closeMealDefForm();
  refreshMealDefList();
}

async function removeMealDef(id) {
  if (!confirm('Delete this meal?')) return;
  await deleteRosterMeal(id);
  toast('Deleted');
  refreshMealDefList();
}

async function editMealDef(id) {
  const meal = await getRosterMeal(id);
  if (meal) openMealDefForm(meal);
}

async function refreshMealDefList() {
  const meals = await getAllRosterMeals();
  const container = document.getElementById('meal-def-list');
  if (meals.length === 0) {
    container.innerHTML = '<div class="empty-state"><p>No meals defined yet.<br>Create one from your ingredients.</p></div>';
    return;
  }

  // Group by type
  const typeOrder = ['go-to', 'safe', 'backup', 'social', null];
  const groups = {};
  for (const m of meals) {
    const t = m.meal_type || 'untyped';
    if (!groups[t]) groups[t] = [];
    groups[t].push(m);
  }

  let html = '';
  for (const type of typeOrder) {
    const key = type || 'untyped';
    if (!groups[key]) continue;
    html += `<div class="section-header">${type || 'No type'} <span style="font-weight:400; text-transform:none">(${groups[key].length})</span></div>`;
    for (const m of groups[key]) {
      html += `
        <div class="card" style="margin-bottom:8px">
          <div style="display:flex; justify-content:space-between; align-items:flex-start">
            <div>
              <div style="font-weight:600">${m.name}</div>
              <div class="meal-macros">${macroStr(m.macros)}</div>
              <div class="meal-macros">${m.ingredients.map(i => `${i.servings}× ${i.name}`).join(', ')}</div>
            </div>
            <div class="meal-actions">
              <button onclick="editMealDef(${m.id})" title="Edit">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>
              </button>
              <button onclick="removeMealDef(${m.id})" title="Delete">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>
              </button>
            </div>
          </div>
        </div>`;
    }
  }
  container.innerHTML = html;
}

// Refresh both roster sub-views
async function refreshRoster() {
  _ingredientCache = await getAllIngredients();
  refreshIngredientList();
  refreshMealDefList();
}

// Global ingredient cache for the meal composer
let _ingredientCache = [];

// ============================================================
// PLAN VIEW (mostly unchanged)
// ============================================================

function openPlanForm(plan = null) {
  const form = document.getElementById('plan-form');
  document.getElementById('plan-form-title').textContent = plan ? 'Edit Plan' : 'New Plan';
  document.getElementById('plan-start').value = plan ? plan.started_on : today();
  document.getElementById('plan-label').value = plan ? (plan.label || '') : '';
  document.getElementById('plan-calories').value = plan ? plan.daily_calories : '';
  document.getElementById('plan-protein').value = plan ? plan.daily_protein_g : '';
  document.getElementById('plan-carbs').value = plan ? plan.daily_carbs_g : '';
  document.getElementById('plan-fat').value = plan ? plan.daily_fat_g : '';
  document.getElementById('plan-fiber').value = plan ? plan.daily_fiber_g : '';
  document.getElementById('plan-water').value = plan ? plan.daily_water_ml : '';
  document.getElementById('plan-dir-calories').value = plan ? (plan.dir_calories || 'ceiling') : 'ceiling';
  document.getElementById('plan-dir-protein').value = plan ? (plan.dir_protein || 'floor') : 'floor';
  document.getElementById('plan-dir-carbs').value = plan ? (plan.dir_carbs || 'target') : 'target';
  document.getElementById('plan-dir-fat').value = plan ? (plan.dir_fat || 'ceiling') : 'ceiling';
  document.getElementById('plan-dir-fiber').value = plan ? (plan.dir_fiber || 'floor') : 'floor';
  document.getElementById('plan-dir-water').value = plan ? (plan.dir_water || 'floor') : 'floor';
  document.getElementById('plan-list-section').style.display = 'none';
  form.style.display = 'block';
  updateMacroCheck();
}

function closePlanForm() {
  document.getElementById('plan-form').style.display = 'none';
  document.getElementById('plan-list-section').style.display = 'block';
}

function updateMacroCheck() {
  const p = num(document.getElementById('plan-protein').value);
  const c = num(document.getElementById('plan-carbs').value);
  const f = num(document.getElementById('plan-fat').value);
  const calTarget = num(document.getElementById('plan-calories').value);
  const macroCal = (p * 4) + (c * 4) + (f * 9);
  const el = document.getElementById('macro-check');
  if (!p && !c && !f) {
    el.innerHTML = '<span style="color:var(--text-secondary)">Enter macros to see calorie breakdown</span>';
    return;
  }
  const diff = calTarget ? Math.abs(macroCal - calTarget) : 0;
  const matchNote = calTarget
    ? (diff <= calTarget * 0.05
      ? `<span class="check-match">Matches your calorie target</span>`
      : `<span class="check-mismatch">${macroCal > calTarget ? '+' : ''}${Math.round(macroCal - calTarget)} cal vs. target</span>`)
    : '';
  el.innerHTML = `
    Macros add up to <strong>${Math.round(macroCal)} cal</strong>
    &nbsp;(${Math.round(p * 4)} from protein + ${Math.round(c * 4)} from carbs + ${Math.round(f * 9)} from fat)
    ${matchNote ? '<br>' + matchNote : ''}
  `;
}

async function savePlanForm() {
  const plan = {
    started_on: document.getElementById('plan-start').value,
    label: document.getElementById('plan-label').value || null,
    daily_calories: num(document.getElementById('plan-calories').value),
    daily_protein_g: num(document.getElementById('plan-protein').value),
    daily_carbs_g: num(document.getElementById('plan-carbs').value),
    daily_fat_g: num(document.getElementById('plan-fat').value),
    daily_fiber_g: num(document.getElementById('plan-fiber').value),
    daily_water_ml: num(document.getElementById('plan-water').value),
    dir_calories: document.getElementById('plan-dir-calories').value,
    dir_protein: document.getElementById('plan-dir-protein').value,
    dir_carbs: document.getElementById('plan-dir-carbs').value,
    dir_fat: document.getElementById('plan-dir-fat').value,
    dir_fiber: document.getElementById('plan-dir-fiber').value,
    dir_water: document.getElementById('plan-dir-water').value,
  };
  if (!plan.started_on) { toast('Set a start date'); return; }
  await savePlan(plan);
  toast('Plan saved');
  closePlanForm();
  refreshPlanView();
}

async function removePlan(id) {
  if (!confirm('Delete this plan?')) return;
  await deletePlan(id);
  toast('Deleted');
  refreshPlanView();
}

async function refreshPlanView() {
  const plans = await getAllPlans();
  const activePlan = await getActivePlan(today());
  const container = document.getElementById('plan-list');
  if (plans.length === 0) {
    container.innerHTML = '<div class="empty-state"><p>No plans yet.<br>Create one to set your daily targets.</p></div>';
    return;
  }
  let html = '';
  for (const p of plans) {
    const isActive = activePlan && p.id === activePlan.id;
    const endDate = await getPlanEndDate(p);
    const rangeStr = endDate
      ? `${formatDate(p.started_on)} &mdash; ${formatDate(endDate)}`
      : `Since ${formatDate(p.started_on)}`;
    html += `
      <div class="card" style="${isActive ? 'border-color: var(--accent);' : ''}">
        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px">
          <div>
            <strong>${p.label || 'Plan'}</strong>
            ${isActive ? '<span class="meal-type-badge badge-safe" style="margin-left:8px">Active</span>' : ''}
          </div>
          <button class="btn btn-danger btn-sm" onclick="removePlan(${p.id})">Delete</button>
        </div>
        <div class="meal-macros" style="margin-bottom:4px">${rangeStr}</div>
        <div class="meal-macros">
          ${p.daily_calories} cal · ${p.daily_protein_g}g P · ${p.daily_carbs_g}g C · ${p.daily_fat_g}g F
          ${p.daily_fiber_g ? `· ${p.daily_fiber_g}g fiber` : ''}
          ${p.daily_water_ml ? `· ${p.daily_water_ml}ml water` : ''}
          <span style="color:var(--text-secondary); font-style:italic">&nbsp;/ day</span>
        </div>
      </div>`;
  }
  container.innerHTML = html;
}

// ============================================================
// DASHBOARD VIEW
// ============================================================

async function refreshDashboard() {
  const plan = await getActivePlan(today());
  const container = document.getElementById('dashboard-content');
  if (!plan) {
    container.innerHTML = `
      <div class="no-plan-banner">No active plan. Create one in the Plan tab.</div>
      <div class="empty-state"><p>The dashboard shows plan vs. actual once you have an active plan.</p></div>`;
    return;
  }
  const planEnd = await getPlanEndDate(plan);
  const effectiveEnd = planEnd || today();
  const entries = await getLogEntries(plan.started_on, effectiveEnd);

  const actual = { calories: 0, protein_g: 0, carbs_g: 0, fat_g: 0, fiber_g: 0, water_ml: 0 };
  let rosterCount = 0, rogueCount = 0;
  const typeCounts = { 'go-to': 0, safe: 0, backup: 0, social: 0 };
  for (const e of entries) {
    const m = e.resolved_macros || {};
    actual.calories += m.calories || 0;
    actual.protein_g += m.protein_g || 0;
    actual.carbs_g += m.carbs_g || 0;
    actual.fat_g += m.fat_g || 0;
    actual.fiber_g += m.fiber_g || 0;
    actual.water_ml += m.water_ml || 0;
    if (e.roster_meal_id) {
      rosterCount++;
      if (e.meal_type && typeCounts[e.meal_type] !== undefined) typeCounts[e.meal_type]++;
    } else {
      rogueCount++;
    }
  }

  const planStart = new Date(plan.started_on + 'T00:00:00');
  const todayDate = new Date(today() + 'T00:00:00');
  const endDate = new Date(effectiveEnd + 'T00:00:00');
  const daysElapsed = Math.max(1, Math.round((Math.min(todayDate, endDate) - planStart) / 86400000) + 1);

  function progressBar(label, actualTotal, dailyTarget, unit, direction) {
    if (!dailyTarget) return '';
    const dailyAvg = actualTotal / daysElapsed;
    const pct = (dailyAvg / dailyTarget) * 100;
    let cls;
    if (direction === 'floor') {
      if (pct >= 95) cls = 'on-track';
      else if (pct >= 75) cls = 'under';
      else cls = 'way-under';
    } else if (direction === 'ceiling') {
      if (pct <= 105) cls = 'on-track';
      else if (pct <= 120) cls = 'over';
      else cls = 'way-over';
    } else {
      if (pct >= 90 && pct <= 110) cls = 'on-track';
      else if (pct < 90) cls = 'under';
      else if (pct <= 130) cls = 'over';
      else cls = 'way-over';
    }
    const dirLabel = direction === 'floor' ? '≥' : direction === 'ceiling' ? '≤' : '≈';
    return `
      <div class="progress-row">
        <div class="progress-label">
          <span class="label-name">${label} <span style="font-weight:400;color:var(--text-secondary)">${dirLabel}</span></span>
          <span class="label-value">${Math.round(dailyAvg)}${unit} / ${Math.round(dailyTarget)}${unit} per day</span>
        </div>
        <div class="progress-track">
          <div class="progress-fill ${cls}" style="width: ${Math.min(pct, 100)}%"></div>
        </div>
      </div>`;
  }

  const avgCalories = actual.calories / daysElapsed;
  const planLabel = plan.label || 'Current Plan';
  const typeStr = Object.entries(typeCounts).filter(([,v]) => v > 0).map(([k,v]) => `${v} ${k}`).join(', ');

  let html = `
    <div class="period-display">
      ${planLabel} &nbsp;·&nbsp; since ${formatDate(plan.started_on)} &nbsp;·&nbsp; day ${daysElapsed}
    </div>
    <div class="stat-grid">
      <div class="stat-card">
        <div class="stat-label">Daily Avg</div>
        <div class="stat-value">${Math.round(avgCalories)}</div>
        <div class="stat-target">target ${Math.round(plan.daily_calories)} cal/day</div>
      </div>
      <div class="stat-card">
        <div class="stat-label">Logged</div>
        <div class="stat-value">${entries.length}</div>
        <div class="stat-target">${rosterCount} roster${rogueCount ? `, ${rogueCount} off-roster` : ''}</div>
      </div>
    </div>
    ${rogueCount ? `<div class="no-plan-banner" style="background:var(--red-light); color:var(--red)">${rogueCount} off-roster meal${rogueCount > 1 ? 's' : ''} this period</div>` : ''}
    <div class="section-header">Daily Averages vs. Targets</div>
    <div class="card">
      ${progressBar('Calories', actual.calories, plan.daily_calories, ' cal', plan.dir_calories || 'ceiling')}
      ${progressBar('Protein', actual.protein_g, plan.daily_protein_g, 'g', plan.dir_protein || 'floor')}
      ${progressBar('Carbs', actual.carbs_g, plan.daily_carbs_g, 'g', plan.dir_carbs || 'target')}
      ${progressBar('Fat', actual.fat_g, plan.daily_fat_g, 'g', plan.dir_fat || 'ceiling')}
      ${progressBar('Fiber', actual.fiber_g, plan.daily_fiber_g, 'g', plan.dir_fiber || 'floor')}
      ${progressBar('Water', actual.water_ml, plan.daily_water_ml, 'ml', plan.dir_water || 'floor')}
    </div>
    ${typeStr ? `<div class="section-header">By Meal Type</div><div class="card"><div class="meal-macros">${typeStr}</div></div>` : ''}
  `;
  container.innerHTML = html;
}

// ============================================================
// EXPORT / IMPORT
// ============================================================

async function doExportDB() {
  const data = await exportDB();
  const blob = new Blob([data], { type: 'application/octet-stream' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `nutritrack-${today()}.db`;
  a.click();
  URL.revokeObjectURL(url);
  toast('Backup exported');
}

async function doImportDB(input) {
  const file = input.files[0];
  if (!file) return;
  if (!confirm('This will replace ALL current data. Are you sure?')) {
    input.value = '';
    return;
  }
  const reader = new FileReader();
  reader.onload = async (e) => {
    const bytes = new Uint8Array(e.target.result);
    await saveBytes(bytes);
    // Reset the in-memory DB so initDB reloads from the imported bytes
    _db = null;
    await saveSchemaVersion(SCHEMA_VERSION);
    await initDB();
    _ingredientCache = await getAllIngredients();
    toast('Backup imported');
    switchView(currentView);
  };
  reader.readAsArrayBuffer(file);
  input.value = '';
}

// ============================================================
// INIT
// ============================================================

document.addEventListener('DOMContentLoaded', async () => {
  await initDB();
  await seedDB();

  // Nav
  document.querySelectorAll('nav.bottom-nav button').forEach(btn => {
    btn.addEventListener('click', () => switchView(btn.dataset.view));
  });

  // Meal type buttons (in meal def form)
  document.querySelectorAll('#meal-def-form .meal-type-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('#meal-def-form .meal-type-btn').forEach(b => b.classList.remove('selected'));
      btn.classList.add('selected');
    });
  });

  // Live macro check for plan form
  ['plan-calories', 'plan-protein', 'plan-carbs', 'plan-fat'].forEach(id => {
    document.getElementById(id).addEventListener('input', updateMacroCheck);
  });

  // Cache ingredients
  _ingredientCache = await getAllIngredients();

  switchView('log');
});
