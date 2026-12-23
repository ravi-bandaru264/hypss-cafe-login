const C = window.HYPSS_CONFIG || {};
const READY = !!(
  C.SUPABASE_URL &&
  C.SUPABASE_PUBLISHABLE_KEY &&
  !C.SUPABASE_URL.includes('YOUR_') &&
  !C.SUPABASE_PUBLISHABLE_KEY.includes('YOUR_')
);

const db = READY && window.supabase
  ? window.supabase.createClient(C.SUPABASE_URL, C.SUPABASE_PUBLISHABLE_KEY, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
        flowType: 'implicit'
      }
    })
  : null;

const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;'
}[c]));
const money = n => '₹ ' + Number(n || 0).toLocaleString('en-IN', {
  maximumFractionDigits: 2
});

const catSeed = [
  ['Coffee & Tea', '☕', [
    'Tea', 'Gud Wali Chai', 'Masala Tea', 'Elachi Tea', 'Green Tea',
    'Ginger Tea', 'Rabri Tea', 'Paan Tea', 'Rose Tea', 'Irani Masala Tea',
    'Tandoori Tea', 'Tea Chocolate', 'Tulsi Lemon Tea', 'Lemon Tea',
    'Special Tea', 'Jaggery Tea', 'Coffee', 'Cappuccino Coffee',
    'Almond Coffee', 'Hazelnut Coffee', 'Chocolate Coffee', 'Cold Coffee',
    'Cold Coffee with Ice Cream', 'Cold Coffee with Oreo'
  ]],
  ['Snacks', '🥪', [
    'Samosa', 'Veg Puffs', 'Sandwich', 'French Fries',
    'Veg Nuggets', 'Cutlet', 'Burger'
  ]],
  ['Juices', '🧃', [
    'Orange Juice', 'Apple Juice', 'Mango Juice',
    'Pomegranate Juice', 'Watermelon Juice'
  ]],
  ['Soft Drinks', '🥤', [
    'Coca-Cola', 'Sprite', 'Fanta', 'Thums Up', 'Soda', 'Mineral Water'
  ]],
  ['Biscuits', '🍪', [
    'Butter Biscuits', 'Chocolate Cookies', 'Oreo', 'Cream Biscuits'
  ]],
  ['Milk', '🥛', [
    'Full Cream Milk', 'Toned Milk', 'Badam Milk', 'Chocolate Milk'
  ]],
  ['Curd', '🥣', [
    'Curd Cup', 'Fresh Curd', 'Lassi'
  ]],
  ['Icecreams', '🍨', [
    'Vanilla', 'Chocolate', 'Strawberry', 'Butterscotch', 'Kulfi'
  ]],
  ['Chinese Fast Food', '🍜', [
    'Veg Noodles', 'Fried Rice', 'Manchurian',
    'Spring Rolls', 'Chilli Paneer', 'Hakka Noodles'
  ]]
];

let cats = catSeed.map(([name, emoji]) => ({ name, emoji }));
let items = [];
let bill = [];
let pay = 'Cash';
let user = null;
let demo = false;
let page = 'dashboard';
let activeCat = '';
let profile = null;

catSeed.forEach(([category, emoji, names]) =>
  names.forEach((name, i) => items.push({
    id: `demo-${category}-${i}`,
    category,
    name,
    price: 10 + (i % 6) * 5,
    stock: 100,
    emoji
  }))
);

function toast(m) {
  let t = $('#toast');
  t.textContent = m;
  t.classList.add('show');
  setTimeout(() => t.classList.remove('show'), 2600);
}

function today() {
  return new Date().toLocaleDateString('en-IN', {
    weekday: 'short',
    day: '2-digit',
    month: 'short',
    year: 'numeric'
  });
}

async function loadData() {
  if (!db) return;

  try {
    let [a, b] = await Promise.all([
      db.from('categories').select('*').order('sort_order'),
      db.from('menu_items').select('*').eq('active', true).order('name')
    ]);

    if (a.error) throw a.error;
    if (b.error) throw b.error;

    cats = a.data.map(x => ({
      name: x.name,
      emoji: x.emoji,
      id: x.id
    }));

    items = b.data.map(x => ({
      id: x.id,
      category: x.category_name,
      name: x.name,
      price: +x.price,
      stock: +x.stock_quantity,
      emoji: x.emoji
    }));

    if (!items.length) {
      catSeed.forEach(([category, emoji, names]) =>
        names.forEach((name, i) => items.push({
          id: `demo-${category}-${i}`,
          category,
          name,
          price: 10 + (i % 6) * 5,
          stock: 100,
          emoji
        }))
      );
    }
  } catch (e) {
    console.error(e);
    toast('Supabase data load failed. Run setup SQL and seed categories.');
  }
}

function enter(u, isDemo = false) {
  user = u;
  demo = isDemo;

  $('#login').classList.add('hidden');
  $('#app').classList.remove('hidden');

  $('#who').textContent =
    profile?.display_name || u.email || 'Administrator';

  loadData().then(() => render('dashboard'));
}

/* LOGIN: authenticate through the Edge Function.
   Do not query public.M_User directly from the browser. */

$('#loginForm').onsubmit = async e => {
  e.preventDefault();

  const username = $('#username').value.trim();
  const password = $('#password').value;

  $('#loginMsg').textContent = '';

  if (!username || !password) {
    $('#loginMsg').textContent =
      'Please enter your username and password.';
    return;
  }

  if (!db) {
    $('#loginMsg').textContent =
      'Supabase is not configured. Check config.js.';
    return;
  }

  $('#loginMsg').textContent = 'Signing in…';

  try {
    const { data, error } = await db.functions.invoke(
      'login-by-username',
      { body: { username, password } }
    );

    if (error) throw error;

    if (!data?.session) {
      throw new Error(
        data?.message ||
        'Login failed. Check your username and password.'
      );
    }

    const { data: sessionData, error: setError } =
      await db.auth.setSession(data.session);

    if (setError) throw setError;

    if (!sessionData?.user) {
      throw new Error(
        'Login succeeded but the user session was not returned.'
      );
    }

    // Use the Edge Function response instead of querying M_User.
    const returnedUser = data.user || {};

    profile = {
      username: returnedUser.username || username,
      display_name:
        returnedUser.display_name ||
        returnedUser.username ||
        username,
      active: returnedUser.active !== false
    };

    $('#loginMsg').textContent = '';
    enter(sessionData.user, false);

  } catch (err) {
    console.error('Login error:', err);
    $('#loginMsg').textContent =
      err?.message || 'Unable to login. Please try again.';
  }
};

/* FORGOT PASSWORD */

$('#forgotPassword').onclick = async e => {
  e.preventDefault();

  if (!db) {
    $('#loginMsg').textContent =
      'Supabase is not configured. Please configure config.js first.';
    return;
  }

  const email = prompt(
    'Enter the email address registered for your Hypss-Cafe account:'
  );

  if (!email || !email.trim()) return;

  $('#loginMsg').textContent = 'Sending password reset email…';

  try {
    const redirectTo =
      window.location.origin + window.location.pathname;

    const { error } = await db.auth.resetPasswordForEmail(
      email.trim(),
      { redirectTo }
    );

    if (error) throw error;

    $('#loginMsg').textContent =
      'Password reset email sent. Check your inbox and click the reset link.';

  } catch (err) {
    $('#loginMsg').textContent =
      err.message || 'Unable to send reset email. Please try again.';
  }
};

/* PASSWORD VISIBILITY */

$('#togglePassword').onclick = () => {
  const p = $('#password');

  p.type = p.type === 'password' ? 'text' : 'password';

  $('#togglePassword').textContent =
    p.type === 'password' ? '◉' : '◎';
};

/* LOGOUT */

$('#logout').onclick = async () => {
  if (db) await db.auth.signOut();

  user = null;
  profile = null;

  $('#app').classList.add('hidden');
  $('#login').classList.remove('hidden');
  $('#loginMsg').textContent = '';
  $('#loginForm').reset();
};

/* APPLICATION NAVIGATION */

$('#app').onclick = e => {
  let n = e.target.closest('[data-page]');
  if (n) render(n.dataset.page);

  let c = e.target.closest('[data-cat]');
  if (c) categoryPage(c.dataset.cat);

  let ed = e.target.closest('[data-edit]');
  if (ed) editItem(ed.dataset.edit);

  let rm = e.target.closest('[data-remove]');
  if (rm) {
    bill.splice(+rm.dataset.remove, 1);
    updateBill();
  }
};

function heading(title, sub, extra = '') {
  return `<div class="heading">
    <div>
      <h1>${title}</h1>
      <p>${sub}</p>
    </div>
    <div class="date">📅 ${today()}</div>
    ${extra}
  </div>`;
}

function render(p) {
  page = p;

  $$('[data-page]').forEach(b =>
    b.classList.toggle('active', b.dataset.page === p)
  );

  $('#content').innerHTML = ({
    dashboard: dashboard,
    billing: billingPage,
    orders: ordersPage,
    inventory: inventoryPage,
    reports: reportsPage,
    settings: settingsPage
  }[p] || dashboard)();

  if (p === 'billing') wireBilling();
  if (p === 'orders') loadOrders();
  if (p === 'inventory') wireInventory();
  if (p === 'reports') loadReports();
  if (p === 'dashboard') stats();

  if (p === 'settings') {
    $('#saveSettings').onclick = saveSettings;
  }
}

/* DASHBOARD */

function dashboard() {
  return `${heading(
    'Welcome, ' +
    esc(
      profile?.display_name ||
      profile?.username ||
      user?.email?.split('@')[0] ||
      'admin'
    ) +
    '! 👋',
    'Manage your cafe items, orders, inventory and reports from here.'
  )}
  <div class="stats">
    <div class="stat">
      <div class="ico">🛍️</div>
      <div><label>Total Items</label><strong>${items.length}</strong></div>
    </div>
    <div class="stat">
      <div class="ico">🛒</div>
      <div><label>Today’s Orders</label><strong id="sorders">—</strong></div>
    </div>
    <div class="stat">
      <div class="ico">₹</div>
      <div><label>Today’s Sales</label><strong id="ssales">—</strong></div>
    </div>
    <div class="stat">
      <div class="ico">👥</div>
      <div><label>Active Users</label><strong>1</strong></div>
    </div>
  </div>
  <h2 class="title">▦ Menu Categories</h2>
  <div class="categories">
    ${cats.map(c => `
      <div class="cat" data-cat="${esc(c.name)}">
        <div class="art">${c.emoji}</div>
        <div class="info">
          <h3>${esc(c.name)} →</h3>
          <p>${items.filter(i => i.category === c.name).length} Items</p>
        </div>
      </div>
    `).join('')}
  </div>`;
}

/* MENU CATEGORIES */

function categoryPage(cat) {
  activeCat = cat;

  $('#content').innerHTML = `
    ${heading(esc(cat), 'Manage menu items, prices and availability.')}
    <div class="toolbar">
      <input id="searchMenu" placeholder="Search menu items..."/>
      <button class="primary" id="addItem">＋ Add Item</button>
    </div>
    <div id="menuCards" class="menu-grid">${menuCards(cat)}</div>
  `;

  $('#addItem').onclick = () => modalItem(cat);

  $('#searchMenu').oninput = () => {
    $('#menuCards').innerHTML =
      menuCards(cat, $('#searchMenu').value);
  };
}

function menuCards(cat, q = '') {
  return items
    .filter(i =>
      i.category === cat &&
      i.name.toLowerCase().includes(q.toLowerCase())
    )
    .map(i => `
      <div class="menuitem">
        <div class="emoji">${i.emoji || '🍽️'}</div>
        <h3>${esc(i.name)}</h3>
        <div class="price">${money(i.price)}</div>
        <small>${i.stock ?? 0} in stock</small>
        <div class="toolbar">
          <button class="outline" data-edit="${i.id}">Edit</button>
        </div>
      </div>
    `).join('');
}

function modalItem(cat, item) {
  $('#modal').innerHTML = `
    <div class="modalbg">
      <div class="modalbox">
        <h2>${item ? 'Edit' : 'Add'} Menu Item</h2>
        <label>Category</label>
        <input disabled value="${esc(cat)}">
        <label>Item Name</label>
        <input id="iname" value="${esc(item?.name || '')}">
        <label>Price</label>
        <input id="iprice" type="number" min="0" step=".01"
          value="${item?.price ?? ''}">
        <label>Stock</label>
        <input id="istock" type="number" min="0"
          value="${item?.stock ?? 100}">
        <div class="toolbar">
          <button class="primary" id="saveItem">Save</button>
          <button class="secondary" id="cancelItem">Cancel</button>
        </div>
      </div>
    </div>
  `;

  $('#cancelItem').onclick = () => {
    $('#modal').innerHTML = '';
  };

  $('#saveItem').onclick = async () => {
    let name = $('#iname').value.trim();
    let price = Number($('#iprice').value);
    let stock = Number($('#istock').value);

    if (!name || price < 0) {
      return toast('Enter item name and price');
    }

    if (db && !demo) {
      let r = item
        ? await db.from('menu_items')
            .update({ name, price, stock_quantity: stock })
            .eq('id', item.id)
        : await db.from('menu_items').insert({
            category_name: cat,
            name,
            price,
            stock_quantity: stock,
            active: true
          });

      if (r.error) return toast(r.error.message);
    }

    if (item) {
      Object.assign(item, { name, price, stock });
    } else {
      items.push({
        id: 'new-' + Date.now(),
        category: cat,
        name,
        price,
        stock,
        emoji: cats.find(c => c.name === cat)?.emoji
      });
    }

    $('#modal').innerHTML = '';
    categoryPage(cat);
    toast('Menu item saved');
  };
}

function editItem(id) {
  let i = items.find(x => String(x.id) === id);
  if (i) modalItem(i.category, i);
}
