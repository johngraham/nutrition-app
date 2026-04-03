// Seed data — realistic ingredients, roster meals, and 14 days of log entries.
// Uses raw SQL on the db object to avoid any async/persist/id issues.

function pick(arr) { return arr[Math.floor(Math.random() * arr.length)]; }
function dateStr(daysAgo) {
  const d = new Date(); d.setDate(d.getDate() - daysAgo);
  return d.toISOString().slice(0, 10);
}

const TIMES = {
  breakfast: ['07:15','07:30','07:45','08:00','08:30'],
  lunch: ['12:00','12:15','12:30','12:45','13:00'],
  snack: ['15:00','15:30','16:00','10:30'],
  dinner: ['18:30','19:00','19:15','19:30','20:00'],
};

async function seedDB() {
  const db = await initDB();
  const check = db.exec('SELECT COUNT(*) FROM ingredients');
  if (check[0].values[0][0] > 0) {
    console.log('DB already has data, skipping seed.');
    return false;
  }

  // Helper: run INSERT and return the new row's id
  function ins(sql, params) {
    db.run(sql, params);
    return db.exec('SELECT last_insert_rowid()')[0].values[0][0];
  }

  // === INGREDIENTS (all synchronous, no persist between) ===
  const I = {}; // name -> id
  function addIng(name, serving, cal, p, c, f, fiber, water) {
    I[name] = ins(
      `INSERT INTO ingredients (name, serving_label, calories, protein_g, carbs_g, fat_g, fiber_g, water_ml) VALUES (?,?,?,?,?,?,?,?)`,
      [name, serving, cal, p, c, f, fiber, water]
    );
  }

  // Proteins
  addIng('Chicken breast', '150g', 248, 46, 0, 5, 0, 0);
  addIng('Salmon fillet', '150g', 312, 34, 0, 19, 0, 0);
  addIng('Eggs (2 large)', '2 eggs', 156, 12, 1, 11, 0, 0);
  addIng('Ground beef (lean)', '150g', 336, 32, 0, 22, 0, 0);
  addIng('Tofu (firm)', '150g', 130, 15, 3, 7, 1, 0);
  addIng('Greek yogurt (plain)', '200g', 130, 20, 8, 1, 0, 160);
  addIng('Whey protein scoop', '1 scoop', 120, 24, 3, 1, 0, 0);

  // Carbs
  addIng('Oats', '80g', 300, 10, 54, 5, 8, 0);
  addIng('Rice (cooked)', '200g', 260, 5, 56, 1, 1, 0);
  addIng('Whole wheat bread', '2 slices', 180, 8, 32, 3, 4, 0);
  addIng('Sweet potato', '200g', 172, 3, 40, 0, 6, 0);
  addIng('Pasta (cooked)', '200g', 260, 9, 50, 2, 2, 0);
  addIng('Banana', '1 medium', 105, 1, 27, 0, 3, 75);
  addIng('Tortilla (flour)', '1 large', 210, 5, 36, 5, 2, 0);

  // Fats
  addIng('Peanut butter', '2 tbsp', 190, 7, 7, 16, 2, 0);
  addIng('Avocado', '½ medium', 160, 2, 9, 15, 7, 0);
  addIng('Olive oil', '1 tbsp', 120, 0, 0, 14, 0, 0);
  addIng('Almonds', '30g', 170, 6, 6, 15, 3, 0);
  addIng('Cheese (cheddar)', '30g', 113, 7, 0, 9, 0, 0);

  // Veggies
  addIng('Broccoli', '150g', 52, 4, 10, 1, 4, 130);
  addIng('Mixed greens', '100g', 20, 2, 3, 0, 2, 90);
  addIng('Tomato', '1 medium', 22, 1, 5, 0, 1, 120);

  // Other
  addIng('Salsa', '2 tbsp', 10, 0, 2, 0, 0, 20);
  addIng('Protein bar', '1 bar', 220, 20, 24, 8, 3, 0);
  addIng('Trail mix', '40g', 200, 6, 18, 12, 2, 0);
  addIng('Water', '500ml', 0, 0, 0, 0, 0, 500);
  addIng('Oat milk', '250ml', 120, 3, 16, 5, 2, 220);

  // === ROSTER MEALS ===
  const M = {}; // name -> id
  function addMeal(name, type, ingredients) {
    const mealId = ins(
      `INSERT INTO roster_meals (name, meal_type) VALUES (?, ?)`,
      [name, type]
    );
    for (const [ingName, qty] of ingredients) {
      db.run(
        `INSERT INTO roster_meal_ingredients (roster_meal_id, ingredient_id, servings) VALUES (?, ?, ?)`,
        [mealId, I[ingName], qty]
      );
    }
    M[name] = mealId;
  }

  // Go-to meals (5)
  addMeal('Oatmeal + PB + Banana', 'go-to', [['Oats', 1], ['Peanut butter', 1], ['Banana', 1], ['Water', 0.4]]);
  addMeal('Chicken Rice Broccoli', 'go-to', [['Chicken breast', 1], ['Rice (cooked)', 1], ['Broccoli', 1], ['Olive oil', 0.5]]);
  addMeal('Eggs on Toast + Avocado', 'go-to', [['Eggs (2 large)', 1], ['Whole wheat bread', 1], ['Avocado', 1]]);
  addMeal('Salmon + Sweet Potato', 'go-to', [['Salmon fillet', 1], ['Sweet potato', 1], ['Broccoli', 1]]);
  addMeal('Protein Smoothie', 'go-to', [['Whey protein scoop', 1], ['Banana', 1], ['Oat milk', 1], ['Peanut butter', 0.5]]);

  // Safe meals
  addMeal('Greek Yogurt + Almonds', 'safe', [['Greek yogurt (plain)', 1], ['Almonds', 1], ['Banana', 0.5]]);
  addMeal('Chicken Salad', 'safe', [['Chicken breast', 1], ['Mixed greens', 1.5], ['Avocado', 0.5], ['Olive oil', 0.5], ['Tomato', 1]]);
  addMeal('Tofu Rice Bowl', 'safe', [['Tofu (firm)', 1], ['Rice (cooked)', 1], ['Broccoli', 1], ['Olive oil', 0.5]]);
  addMeal('Turkey Wrap', 'safe', [['Chicken breast', 0.7], ['Tortilla (flour)', 1], ['Mixed greens', 1], ['Tomato', 1]]);

  // Backup meals
  addMeal('Protein Bar + Banana', 'backup', [['Protein bar', 1], ['Banana', 1]]);
  addMeal('PB Toast', 'backup', [['Whole wheat bread', 1], ['Peanut butter', 1.5]]);
  addMeal('Trail Mix + Water', 'backup', [['Trail mix', 1.5], ['Water', 1]]);

  // Social meals
  addMeal('Pasta Night', 'social', [['Pasta (cooked)', 1.5], ['Ground beef (lean)', 0.7], ['Olive oil', 1], ['Tomato', 1]]);
  addMeal('Taco Night', 'social', [['Ground beef (lean)', 1], ['Tortilla (flour)', 1.5], ['Cheese (cheddar)', 1], ['Salsa', 2], ['Mixed greens', 0.5]]);

  // === LOG ENTRIES (14 days) ===
  const breakfasts = ['Oatmeal + PB + Banana', 'Eggs on Toast + Avocado', 'Protein Smoothie', 'Greek Yogurt + Almonds'];
  const lunches = ['Chicken Rice Broccoli', 'Chicken Salad', 'Tofu Rice Bowl', 'Turkey Wrap'];
  const dinners = ['Salmon + Sweet Potato', 'Chicken Rice Broccoli', 'Pasta Night', 'Taco Night'];
  const snacks = ['Protein Bar + Banana', 'PB Toast', 'Trail Mix + Water'];

  for (let daysAgo = 13; daysAgo >= 0; daysAgo--) {
    const date = dateStr(daysAgo);
    db.run(`INSERT INTO log_entries (date, time, roster_meal_id) VALUES (?, ?, ?)`, [date, pick(TIMES.breakfast), M[pick(breakfasts)]]);
    db.run(`INSERT INTO log_entries (date, time, roster_meal_id) VALUES (?, ?, ?)`, [date, pick(TIMES.lunch), M[pick(lunches)]]);
    db.run(`INSERT INTO log_entries (date, time, roster_meal_id) VALUES (?, ?, ?)`, [date, pick(TIMES.dinner), M[pick(dinners)]]);
    if (Math.random() < 0.6) {
      db.run(`INSERT INTO log_entries (date, time, roster_meal_id) VALUES (?, ?, ?)`, [date, pick(TIMES.snack), M[pick(snacks)]]);
    }
    if (Math.random() < 0.15) {
      db.run(`INSERT INTO log_entries (date, time, rogue_name, rogue_calories, rogue_protein_g, rogue_carbs_g, rogue_fat_g, rogue_fiber_g, rogue_water_ml, memo) VALUES (?,?,?,?,?,?,?,?,?,?)`,
        [date, '21:00', pick(['Late night pizza', 'Ice cream', 'Takeout pad thai']),
         pick([400, 550, 700]), pick([10, 15, 22]), pick([45, 60, 80]), pick([18, 25, 35]),
         pick([2, 3]), pick([50, 100]), pick(['Didn\'t plan for this', 'Social situation', null])]);
    }
  }

  // === PLANS ===
  db.run(`INSERT INTO plans (started_on, label, daily_calories, daily_protein_g, daily_carbs_g, daily_fat_g, daily_fiber_g, daily_water_ml, dir_calories, dir_protein, dir_carbs, dir_fat, dir_fiber, dir_water) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    [dateStr(10), 'Cut', 1800, 140, 180, 60, 30, 2800, 'ceiling', 'floor', 'target', 'ceiling', 'floor', 'floor']);
  db.run(`INSERT INTO plans (started_on, label, daily_calories, daily_protein_g, daily_carbs_g, daily_fat_g, daily_fiber_g, daily_water_ml, dir_calories, dir_protein, dir_carbs, dir_fat, dir_fiber, dir_water) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    [dateStr(3), 'Maintenance', 2200, 120, 250, 75, 30, 3000, 'target', 'floor', 'target', 'ceiling', 'floor', 'floor']);

  // Single persist at the end
  await persist();

  // Verify
  const counts = {
    ingredients: db.exec('SELECT COUNT(*) FROM ingredients')[0].values[0][0],
    meals: db.exec('SELECT COUNT(*) FROM roster_meals')[0].values[0][0],
    junction: db.exec('SELECT COUNT(*) FROM roster_meal_ingredients')[0].values[0][0],
    log: db.exec('SELECT COUNT(*) FROM log_entries')[0].values[0][0],
    plans: db.exec('SELECT COUNT(*) FROM plans')[0].values[0][0],
  };
  console.log('Seeded:', counts);
  return true;
}

async function clearAndSeed() {
  const db = await initDB();
  db.run('DELETE FROM log_entries');
  db.run('DELETE FROM roster_meal_ingredients');
  db.run('DELETE FROM roster_meals');
  db.run('DELETE FROM ingredients');
  db.run('DELETE FROM plans');
  await persist();
  await seedDB();
  _ingredientCache = await getAllIngredients();
  switchView(currentView);
}
