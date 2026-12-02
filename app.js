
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
    esc(user?.ToCafe.split('@')[0] || 'admin') +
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

/* BILLING */

function billingPage() {
  return `${heading(
    'Billing / Create Bill',
    'Select menu items, quantities and generate a unique bill number.'
  )}
  <div class="billgrid">
    <div class="panel">
      <h3>Add Items to Bill</h3>
      <div class="controls">
        <div>
          <label>Main Item</label>
          <select id="bcat">
            ${cats.map(c => `<option>${esc(c.name)}</option>`).join('')}
          </select>
        </div>
        <div>
          <label>Sub Item</label>
          <select id="bitem"></select>
        </div>
        <div>
          <label>Price ₹</label>
          <input id="bprice" type="number" min="0" step=".01">
        </div>
        <div>
          <label>Qty</label>
          <input id="bqty" type="number" min="1" value="1">
        </div>
        <button class="primary" id="addBill">Add</button>
      </div>
      <div class="tablewrap">
        <table>
          <thead>
            <tr>
              <th>#</th><th>Item</th><th>Price</th>
              <th>Qty</th><th>Amount</th><th></th>
            </tr>
          </thead>
          <tbody id="billrows"></tbody>
        </table>
      </div>
    </div>

    <div class="panel">
      <h3>Bill Summary</h3>
      <div class="summaryrow"><span>Items Count</span><b id="count">0</b></div>
      <div class="summaryrow"><span>Subtotal</span><b id="subtotal">₹0</b></div>
      <div class="summaryrow">
        <span>Discount %</span>
        <input id="discount" type="number" value="0" min="0" max="100" style="width:90px">
      </div>
      <div class="summaryrow">
        <span>GST %</span>
        <input id="gst" type="number" value="0" min="0" max="100" style="width:90px">
      </div>
      <div class="summaryrow total">
        <span>Final Amount</span><b id="total">₹0</b>
      </div>
      <label>Payment Mode</label>
      <div class="payments">
        <button class="outline sel" data-pay="Cash">Cash</button>
        <button class="outline" data-pay="UPI">UPI</button>
        <button class="outline" data-pay="Card">Card</button>
      </div>
      <div class="actions">
        <button class="primary" id="saveBill">Save Bill</button>
        <button class="secondary" id="clearBill">Clear</button>
      </div>
    </div>
  </div>`;
}

function wireBilling() {
  const fill = () => {
    let cat = $('#bcat').value;

    $('#bitem').innerHTML = items
      .filter(i => i.category === cat)
      .map(i => `<option value="${i.id}">${esc(i.name)}</option>`)
      .join('');

    let f = items.find(i => i.category === cat);
    $('#bprice').value = f?.price || 0;
  };

  fill();

  $('#bcat').onchange = fill;

  $('#bitem').onchange = () => {
    $('#bprice').value =
      items.find(i => String(i.id) === $('#bitem').value)?.price || 0;
  };

  $('#addBill').onclick = () => {
    let i = items.find(i => String(i.id) === $('#bitem').value);
    if (!i) return;

    bill.push({
      id: i.id,
      name: i.name,
      cat: i.category,
      price: +$('#bprice').value || i.price,
      qty: Math.max(1, +$('#bqty').value || 1)
    });

    updateBill();
  };

  $$('[data-pay]').forEach(b => b.onclick = () => {
    pay = b.dataset.pay;
    $$('[data-pay]').forEach(x =>
      x.classList.toggle('sel', x === b)
    );
  });

  $('#discount').oninput = $('#gst').oninput = updateBill;
  $('#clearBill').onclick = () => {
    bill = [];
    updateBill();
  };

  $('#saveBill').onclick = saveBill;
  updateBill();
}

function updateBill() {
  if (!$('#billrows')) return;

  $('#billrows').innerHTML = bill.map((l, i) => `
    <tr>
      <td>${i + 1}</td>
      <td>${esc(l.name)}</td>
      <td>${money(l.price)}</td>
      <td>${l.qty}</td>
      <td>${money(l.price * l.qty)}</td>
      <td><button class="danger" data-remove="${i}">×</button></td>
    </tr>
  `).join('');

  let s = bill.reduce((a, l) => a + l.price * l.qty, 0);
  let d = s * (+($('#discount')?.value || 0) / 100);
  let g = (s - d) * (+($('#gst')?.value || 0) / 100);
  let t = s - d + g;

  $('#count').textContent =
    bill.reduce((a, l) => a + l.qty, 0);
  $('#subtotal').textContent = money(s);
  $('#total').textContent = money(t);
}

async function saveBill() {
  if (!bill.length) return toast('Add items to the bill first');

  let subtotal = bill.reduce((a, l) => a + l.price * l.qty, 0);
  let discount = subtotal * (+$('#discount').value || 0) / 100;
  let gst = (subtotal - discount) * (+$('#gst').value || 0) / 100;
  let total = subtotal - discount + gst;

  let billNo =
    'HC-' +
    new Date().toISOString().slice(0, 10).replaceAll('-', '') +
    '-' + Date.now().toString().slice(-6);

  if (db && !demo) {
    let { data, error } = await db.from('bills').insert({
      subtotal,
      discount_amount: discount,
      gst_amount: gst,
      total_amount: total,
      payment_mode: pay,
      status: 'Completed'
    }).select().single();

    if (error) return toast('Save failed: ' + error.message);

    billNo = data.bill_number;

    let lines = bill.map(l => ({
      bill_id: data.id,
      menu_item_id:
        String(l.id).startsWith('demo-') ||
        String(l.id).startsWith('new-') ? null : l.id,
      item_name: l.name,
      category_name: l.cat,
      unit_price: l.price,
      quantity: l.qty,
      line_total: l.price * l.qty
    }));

    let r = await db.from('bill_items').insert(lines);

    if (r.error) {
      return toast('Bill created; items insert error: ' + r.error.message);
    }
  } else {
    toast('Demo bill generated: ' + billNo);
  }

  printReceipt(billNo, bill, subtotal, discount, gst, total, pay);
  bill = [];
  render('billing');
}

/* RECEIPT */

function printReceipt(billNo, lines, subtotal, discount, gst, total, payment) {
  const w = window.open('', '_blank', 'width=420,height=720');

  if (!w) {
    toast('Allow pop-ups to print the receipt');
    return;
  }

  w.document.write(`
    <html>
    <head>
      <title>${billNo}</title>
      <style>
        body{font:14px Arial;padding:20px;color:#222}
        h2{text-align:center;margin-bottom:4px}
        .center{text-align:center}
        .line{border-top:1px dashed #555;margin:12px 0}
        .row{display:flex;justify-content:space-between;margin:8px 0}
        table{width:100%;border-collapse:collapse}
        th,td{text-align:left;padding:7px 3px;border-bottom:1px dashed #999}
        .total{font-size:18px;font-weight:bold}
      </style>
    </head>
    <body>
      <h2>☕ Hypss-Cafe</h2>
      <p class="center">Cafe Management System</p>
      <div class="line"></div>
      <div>Bill No: <b>${esc(billNo)}</b></div>
      <div>Date: ${new Date().toLocaleString('en-IN')}</div>
      <div class="line"></div>
      <table>
        <thead>
          <tr><th>Item</th><th>Qty</th><th>Price</th><th>Amount</th></tr>
        </thead>
        <tbody>
          ${lines.map(l => `
            <tr>
              <td>${esc(l.name)}</td>
              <td>${l.qty}</td>
              <td>${money(l.price)}</td>
              <td>${money(l.price * l.qty)}</td>
            </tr>
          `).join('')}
        </tbody>
      </table>
      <div class="line"></div>
      <div class="row"><span>Subtotal</span><b>${money(subtotal)}</b></div>
      <div class="row"><span>Discount</span><b>${money(discount)}</b></div>
      <div class="row"><span>GST</span><b>${money(gst)}</b></div>
      <div class="row total"><span>Final Amount</span><b>${money(total)}</b></div>
      <div class="row"><span>Payment Mode</span><b>${payment}</b></div>
      <p class="center">Thank you! Visit Again ☕</p>
      <script>window.onload=()=>window.print();</script>
    </body>
    </html>
  `);

  w.document.close();
}

/* ORDERS */

function ordersPage() {
  return `${heading('Orders', 'Bill history and order details.')}
    <div class="panel">
      <div class="toolbar">
        <input id="osearch" placeholder="Search bill number or item...">
      </div>
      <div class="tablewrap">
        <table>
          <thead>
            <tr>
              <th>Bill No</th><th>Date / Time</th><th>Items</th>
              <th>Total</th><th>Payment</th><th>Status</th>
            </tr>
          </thead>
          <tbody id="ordersbody">
            <tr><td colspan="6">Loading...</td></tr>
          </tbody>
        </table>
      </div>
    </div>`;
}

async function loadOrders() {
  if (!db || demo) {
    $('#ordersbody').innerHTML =
      '<tr><td colspan="6">Demo mode. Supabase connection is required for saved orders.</td></tr>';
    return;
  }

  let { data, error } = await db.from('bills')
    .select('bill_number,created_at,total_amount,payment_mode,status,bill_items(item_name,quantity)')
    .order('created_at', { ascending: false })
    .limit(100);

  if (error) {
    $('#ordersbody').innerHTML =
      `<tr><td colspan="6">${esc(error.message)}</td></tr>`;
    return;
  }

  $('#ordersbody').innerHTML = data.map(b => `
    <tr>
      <td><b>${esc(b.bill_number)}</b></td>
      <td>${new Date(b.created_at).toLocaleString('en-IN')}</td>
      <td>${b.bill_items.length} lines</td>
      <td>${money(b.total_amount)}</td>
      <td>${esc(b.payment_mode)}</td>
      <td><span class="badge">${esc(b.status)}</span></td>
    </tr>
  `).join('') ||
    '<tr><td colspan="6">No bills yet.</td></tr>';
}

/* INVENTORY */

function inventoryPage() {
  return `${heading('Inventory', 'Manage stock quantities and low-stock alerts.')}
    <div class="panel">
      <div class="toolbar">
        <input id="invsearch" placeholder="Search item or category">
        <button class="primary" id="invadd">＋ Add / Update Item</button>
      </div>
      <div class="tablewrap">
        <table>
          <thead>
            <tr>
              <th>Item</th><th>Category</th><th>Stock</th>
              <th>Status</th><th>Action</th>
            </tr>
          </thead>
          <tbody id="invrows"></tbody>
        </table>
      </div>
    </div>`;
}

function wireInventory() {
  let paint = q => $('#invrows').innerHTML = items
    .filter(i =>
      (i.name + i.category).toLowerCase()
        .includes((q || '').toLowerCase())
    )
    .map(i => `
      <tr>
        <td>${esc(i.name)}</td>
        <td>${esc(i.category)}</td>
        <td>${i.stock || 0}</td>
        <td>
          <span class="badge ${(i.stock || 0) < 10 ? 'low' : ''}">
            ${(i.stock || 0) < 10 ? 'Low Stock' : 'In Stock'}
          </span>
        </td>
        <td><button class="outline" data-edit="${i.id}">Edit</button></td>
      </tr>
    `).join('');

  paint();

  $('#invsearch').oninput = () =>
    paint($('#invsearch').value);

  $('#invadd').onclick = () =>
    modalItem(cats[0].name);
}

/* REPORTS */

function reportsPage() {
  return `${heading('Reports', 'Sales overview and menu performance.')}
    <div class="reports">
      <div class="report"><small>Total Orders</small><strong id="rorders">—</strong></div>
      <div class="report"><small>Total Sales</small><strong id="rsales">—</strong></div>
      <div class="report"><small>Average Order</small><strong id="ravg">—</strong></div>
    </div>
    <div class="panel">
      <h3>Top Selling Items</h3>
      <div class="tablewrap">
        <table>
          <thead>
            <tr><th>Item</th><th>Qty Sold</th><th>Sales</th></tr>
          </thead>
          <tbody id="toprows"></tbody>
        </table>
      </div>
    </div>`;
}

async function loadReports() {
  if (!db || demo) {
    $('#toprows').innerHTML =
      '<tr><td colspan="3">Connect Supabase to view real sales reports.</td></tr>';
    return;
  }

  let { data, error } = await db.from('bills')
    .select('total_amount,bill_items(item_name,quantity,line_total)');

  if (error) return toast(error.message);

  let sum = data.reduce(
    (s, b) => s + Number(b.total_amount), 0
  );

  $('#rorders').textContent = data.length;
  $('#rsales').textContent = money(sum);
  $('#ravg').textContent =
    money(data.length ? sum / data.length : 0);

  let map = {};

  data.forEach(b => b.bill_items.forEach(x => {
    map[x.item_name] ??= { qty: 0, sales: 0 };
    map[x.item_name].qty += x.quantity;
    map[x.item_name].sales += Number(x.line_total);
  }));

  $('#toprows').innerHTML = Object.entries(map)
    .sort((a, b) => b[1].qty - a[1].qty)
    .map(([n, v]) => `
      <tr>
        <td>${esc(n)}</td>
        <td>${v.qty}</td>
        <td>${money(v.sales)}</td>
      </tr>
    `).join('');
}

/* SETTINGS */

function settingsPage() {
  return `${heading('Settings', 'Cafe profile and basic configuration.')}
    <div class="panel">
      <h2>Cafe Settings</h2>
      <div class="toolbar">
        <label>Cafe Name</label>
        <input id="cname" value="Hypss-Cafe">
        <label>Tagline</label>
        <input id="ctag" value="Cafe Management System">
        <label>Address</label>
        <input id="caddress" placeholder="Cafe address">
        <label>Phone</label>
        <input id="cphone" placeholder="Phone">
        <label>Email</label>
        <input id="cemail" placeholder="Email">
        <label>GST (%)</label>
        <input id="cgst" type="number" value="0">
      </div>
      <button class="primary" id="saveSettings">Save Changes</button>
    </div>`;
}

async function saveSettings() {
  if (db && !demo) {
    const payload = {
      cafe_name: $('#cname').value,
      tagline: $('#ctag').value,
      address: $('#caddress').value,
      phone: $('#cphone').value,
      email: $('#cemail').value,
      gst_percent: +$('#cgst').value,
      owner_id: user.id
    };

    let { error } = await db.from('cafe_settings')
      .upsert(payload, { onConflict: 'owner_id' });

    if (error) return toast(error.message);
  }

  toast('Settings saved');
}

/* DASHBOARD STATISTICS */

async function stats() {
  if (!db || demo) return;

  let start = new Date();
  start.setHours(0, 0, 0, 0);

  let { data, error } = await db.from('bills')
    .select('total_amount,created_at')
    .gte('created_at', start.toISOString());

  if (!error) {
    $('#sorders').textContent = data.length;
    $('#ssales').textContent = money(
      data.reduce((s, x) => s + Number(x.total_amount), 0)
    );
  }
}

/* PASSWORD RECOVERY */

let recoveryModalShown = false;

async function showResetPassword() {
  if (!db || recoveryModalShown) return;

  const {
    data: { session },
    error: sessionError
  } = await db.auth.getSession();

  if (sessionError || !session) {
    $('#loginMsg').textContent =
      'Password recovery session is missing or expired. Please request a fresh reset email and open the newest link.';
    return;
  }

  recoveryModalShown = true;

  $('#modal').innerHTML = `
    <div class="modalbg">
      <div class="modalbox">
        <h2>Reset Your Password</h2>
        <p>Choose a new password for your Hypss-Cafe account.</p>
        <label>New Password</label>
        <input id="newPassword" type="password" minlength="8"
          placeholder="At least 8 characters" autocomplete="new-password">
        <label>Confirm Password</label>
        <input id="confirmPassword" type="password" minlength="8"
          placeholder="Confirm new password" autocomplete="new-password">
        <div id="resetMsg" role="status"></div>
        <div class="toolbar">
          <button class="primary" id="saveNewPassword">Update Password</button>
          <button class="secondary" id="cancelReset">Cancel</button>
        </div>
      </div>
    </div>
  `;

  $('#cancelReset').onclick = () => {
    $('#modal').innerHTML = '';
    recoveryModalShown = false;
    history.replaceState(null, '', window.location.pathname);
  };

  $('#saveNewPassword').onclick = async () => {
    const a = $('#newPassword').value;
    const b = $('#confirmPassword').value;
    const msg = $('#resetMsg');

    if (a.length < 8) {
      msg.textContent = 'Password must be at least 8 characters.';
      return;
    }

    if (a !== b) {
      msg.textContent = 'Passwords do not match.';
      return;
    }

    msg.textContent = 'Updating password…';

    try {
      const {
        data: { session: currentSession },
        error: checkError
      } = await db.auth.getSession();

      if (checkError) throw checkError;

      if (!currentSession) {
        throw new Error(
          'Recovery session is missing. Please request a new reset email and use the latest link.'
        );
      }

      const { error } = await db.auth.updateUser({ password: a });

      if (error) throw error;

      msg.textContent =
        'Password updated successfully! You can now log in.';

      setTimeout(async () => {
        $('#modal').innerHTML = '';
        $('#loginMsg').textContent =
          'Password updated successfully. Please log in with your new password.';

        await db.auth.signOut();

        recoveryModalShown = false;
        history.replaceState(null, '', window.location.pathname);
      }, 1500);

    } catch (err) {
      msg.textContent =
        err.message || 'Unable to update password.';
    }
  };
}

/* RECOVERY EVENT */

if (db) {
  db.auth.onAuthStateChange((event, session) => {
    if (event === 'PASSWORD_RECOVERY' && session) {
      setTimeout(showResetPassword, 0);
    }
  });
}

async function initializeRecoveryLink() {
  if (!db) return false;

  const hashText = window.location.hash.startsWith('#')
    ? window.location.hash.slice(1)
    : window.location.hash;

  const hashParams = new URLSearchParams(
    hashText.replace(/^reset-password[&?]?/, '')
  );

  const accessToken = hashParams.get('access_token');
  const refreshToken = hashParams.get('refresh_token');
  const tokenType = hashParams.get('type');

  const code = new URLSearchParams(
    window.location.search
  ).get('code');

  try {
    if (accessToken && refreshToken) {
      const { error } = await db.auth.setSession({
        access_token: accessToken,
        refresh_token: refreshToken
      });

      if (error) throw error;

      if (
        tokenType === 'recovery' ||
        hashText.includes('type=recovery') ||
        hashText.startsWith('reset-password')
      ) {
        await showResetPassword();
      }

      return true;
    }

    if (code) {
      const { error } =
        await db.auth.exchangeCodeForSession(code);

      if (error) throw error;

      await showResetPassword();
      return true;
    }

    if (hashText.includes('type=recovery')) {
      const {
        data: { session },
        error
      } = await db.auth.getSession();

      if (error) throw error;

      if (session) {
        await showResetPassword();
      } else {
        $('#loginMsg').textContent =
          'Recovery link is invalid or expired. Please request a new reset email.';
      }

      return true;
    }

  } catch (err) {
    console.error(
      'Password recovery link initialization failed:',
      err
    );

    $('#loginMsg').textContent =
      'This password-reset link is invalid or expired. Please request a fresh reset email.';

    return true;
  }

  return false;
}

/* INITIALIZE AUTH SESSION */

(async () => {
  if (!db) return;

  const recoveryHandled = await initializeRecoveryLink();

  if (recoveryHandled) return;

  const { data, error } = await db.auth.getSession();

  if (error) {
    console.error('Supabase session check failed:', error);
    return;
  }

  const session = data?.session;

  const isRecovery =
    window.location.hash.includes('type=recovery') ||
    window.location.hash.includes('access_token');

  if (session && !isRecovery) {
    // Do not query public.M_User from the browser.
    // The Edge Function handles account authentication.

    profile = {
      username:
        session.user.user_metadata?.username ||
        session.user.email?.split('@')[0] ||
        'admin',

      display_name:
        session.user.user_metadata?.display_name ||
        session.user.email ||
        'Administrator'
    };

    enter(session.user, false);
  }
})();
