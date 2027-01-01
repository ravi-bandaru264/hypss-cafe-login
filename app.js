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
  ['Biscuits, Lay’s Chips', '🍪', [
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

/* LOGIN */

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

/* Navigation and page actions are handled once at document level below. */
$('#app').onclick = null;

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

async function render(p) {
  await openPage(p);
}

/* DASHBOARD */

/* MENU CATEGORIES */


function categoryPage(cat) {
  activeCat = cat;

  $('#content').innerHTML = `
    ${heading(
      esc(cat),
      'Manage menu items, prices and availability.'
    )}

    <div class="toolbar">
      <input
        id="searchMenu"
        placeholder="Search menu items..."
      />

      <button class="primary" id="addItem">
        ＋ Add Item
      </button>
    </div>

    <div id="menuCards" class="menu-grid">
      ${menuCards(cat)}
    </div>
  `;

  $('#addItem').onclick = () => modalItem(cat);

  $('#searchMenu').oninput = () => {
    $('#menuCards').innerHTML =
      menuCards(cat, $('#searchMenu').value);
  };
}

function menuCards(cat, q = '') {
  // Remote, item-specific image URLs: no local image files are required.
  // The lock value keeps each menu item mapped to a distinct image request.
  const itemImageUrls = {
    'Tea': 'https://loremflickr.com/640/420/indian,chai,tea?lock=31001',
    'Gud Wali Chai': 'https://loremflickr.com/640/420/jaggery,chai,tea?lock=31002',
    'Masala Tea': 'https://loremflickr.com/640/420/masala,chai,tea?lock=31003',
    'Elachi Tea': 'https://loremflickr.com/640/420/cardamom,chai,tea?lock=31004',
    'Green Tea': 'https://loremflickr.com/640/420/green,tea,cup?lock=31005',
    'Ginger Tea': 'https://loremflickr.com/640/420/ginger,tea,cup?lock=31006',
    'Rabri Tea': 'https://loremflickr.com/640/420/rabri,milk,tea?lock=31007',
    'Paan Tea': 'https://loremflickr.com/640/420/paan,mint,drink?lock=31008',
    'Rose Tea': 'https://loremflickr.com/640/420/rose,tea,cup?lock=31009',
    'Irani Masala Tea': 'https://loremflickr.com/640/420/irani,chai,tea?lock=31010',
    'Tandoori Tea': 'https://loremflickr.com/640/420/tandoori,chai,clay,cup?lock=31011',
    'Tea Chocolate': 'https://loremflickr.com/640/420/chocolate,tea,cup?lock=31012',
    'Tulsi Lemon Tea': 'https://loremflickr.com/640/420/tulsi,lemon,tea?lock=31013',
    'Lemon Tea': 'https://loremflickr.com/640/420/lemon,tea,cup?lock=31014',
    'Special Tea': 'https://loremflickr.com/640/420/indian,special,chai?lock=31015',
    'Jaggery Tea': 'https://loremflickr.com/640/420/jaggery,indian,tea?lock=31016',
    'Coffee': 'https://loremflickr.com/640/420/black,coffee,cup?lock=31017',
    'Cappuccino Coffee': 'https://loremflickr.com/640/420/cappuccino,latte,coffee?lock=31018',
    'Almond Coffee': 'https://loremflickr.com/640/420/almond,coffee,cup?lock=31019',
    'Hazelnut Coffee': 'https://loremflickr.com/640/420/hazelnut,coffee,cup?lock=31020',
    'Chocolate Coffee': 'https://loremflickr.com/640/420/chocolate,mocha,coffee?lock=31021',
    'Cold Coffee': 'https://loremflickr.com/640/420/iced,cold,coffee?lock=31022',
    'Cold Coffee with Ice Cream': 'https://loremflickr.com/640/420/iced,coffee,icecream?lock=31023',
    'Cold Coffee with Oreo': 'https://loremflickr.com/640/420/oreo,cookie,iced,coffee?lock=31024'
  };

  const categoryPhotoByName = {
    'Snacks': 'assets/snacks-category.webp',
    'Juices': 'assets/juices-category.jpg',
    'Soft Drinks': 'assets/soft-drinks-category.jpg',
    'Biscuits, Lay’s Chips': 'assets/biscuits-category.jpg',
    'Milk': 'assets/milk-category.jpg',
    'Curd': 'assets/curd-category.jpg',
    'Icecreams': 'assets/icecreams-category.png',
    'Chinese Fast Food': 'assets/chinese-fast-food-category.png'
  };

  return items
    .filter(i =>
      i.category === cat &&
      i.name.toLowerCase().includes(q.toLowerCase())
    )
    .map(i => {
      const imageUrl = itemImageUrls[i.name] || categoryPhotoByName[cat] || '';
      return `
        <article class="menu-card">
          <div class="menu-card-photo">
            ${imageUrl ? `<img src="${imageUrl}"
                 alt="${esc(i.name)}"
                 loading="lazy"
                 referrerpolicy="no-referrer"
                 onerror="this.style.display='none';this.nextElementSibling.style.display='grid';" />` : ''}
            <span class="menu-card-emoji" style="${imageUrl ? 'display:none' : 'display:grid'}">${i.emoji || '☕'}</span>
          </div>
          <h3>${esc(i.name)}</h3>
          <p class="menu-card-price">${money(i.price)}</p>
          <button class="menu-card-edit" type="button" data-edit="${esc(i.id)}" aria-label="Edit ${esc(i.name)}">✎ Edit</button>
        </article>
      `;
    })
    .join('') || '<div class="menu-empty">No menu items found.</div>';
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

    if (!name || !Number.isFinite(price) || price < 0 ||
        !Number.isFinite(stock) || stock < 0) {
      return toast('Enter valid item name, price and stock');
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
    $('#bprice').value = f?.price ?? 0;
  };

  fill();

  $('#bcat').onchange = fill;

  $('#bitem').onchange = () => {
    $('#bprice').value =
      items.find(i => String(i.id) === $('#bitem').value)?.price ?? 0;
  };

  $('#addBill').onclick = () => {
    let i = items.find(i => String(i.id) === $('#bitem').value);
    if (!i) return;

    let price = Number($('#bprice').value);
    let qty = Number($('#bqty').value);

    if (!Number.isFinite(price) || price < 0 ||
        !Number.isInteger(qty) || qty < 1) {
      return toast('Enter a valid price and quantity');
    }

    bill.push({
      id: i.id,
      name: i.name,
      cat: i.category,
      price,
      qty
    });

    updateBill();
  };

  $$('[data-pay]').forEach(b => b.onclick = () => {
    pay = b.dataset.pay;
    $$('[data-pay]').forEach(x =>
      x.classList.toggle('sel', x === b)
    );
  });

  $('#discount').oninput = updateBill;
  $('#gst').oninput = updateBill;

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
      <div class="row"><span>Payment Mode</span><b>${esc(payment)}</b></div>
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

async function dashboardPage() {
  let totalItems = items.length;
  let todayOrders = 0;
  let todaySales = 0;

  if (db && !demo) {
    const start = new Date();
    start.setHours(0, 0, 0, 0);

    const { data, error } = await db
      .from('bills')
      .select('total_amount')
      .gte('created_at', start.toISOString());

    if (!error && data) {
      todayOrders = data.length;
      todaySales = data.reduce(
        (sum, b) => sum + Number(b.total_amount || 0), 0
      );
    }
  }

 
const categoryImages = {
  
  'Coffee & Tea': 'assets/coffee-tea-category.jpg',

  'Snacks':
    'https://dynamic-media-cdn.tripadvisor.com/media/photo-o/2b/9a/ba/1b/samosa.jpg?h=-1&s=1&w=900',

 'Juices': 'assets/juices-category.jpg',

 'Soft Drinks': 'assets/soft-drinks-category.jpg',
  
 'Biscuits, Lay’s Chips': 'assets/biscuits-category.jpg',

  'Milk': 'assets/milk-category.jpg',

  'Curd': 'assets/curd-category.jpg',

  'Icecreams': 'assets/icecreams-category.png',
  
  'Chinese Fast Food': 'assets/chinese-fast-food-category.png',
  
};


  $('#content').innerHTML = `
    <div class="dashboard-page">

      <div class="dashboard-heading">
        <div>
          <h1>
            Welcome, ${esc(
              profile?.display_name ||
              profile?.username ||
              user?.email?.split('@')[0] ||
              'Admin'
            )}! 👋
          </h1>
          <p>Manage your cafe items, orders, inventory and reports from here.</p>
        </div>

        <div class="date-badge">
          📅 ${new Date().toLocaleDateString('en-IN', {
            weekday: 'short',
            day: '2-digit',
            month: 'short',
            year: 'numeric'
          })}
        </div>
      </div>

      <div class="stats-grid">

        <div class="stat-card stat-orange">
          <div class="stat-icon">🛍️</div>
          <div>
            <span>Total Items</span>
            <strong>${totalItems}</strong>
          </div>
        </div>

        <div class="stat-card stat-green">
          <div class="stat-icon">🛒</div>
          <div>
            <span>Today's Orders</span>
            <strong>${todayOrders}</strong>
          </div>
        </div>

        <div class="stat-card stat-blue">
          <div class="stat-icon">₹</div>
          <div>
            <span>Today's Sales</span>
            <strong>${money(todaySales)}</strong>
          </div>
        </div>

        <div class="stat-card stat-purple">
          <div class="stat-icon">👥</div>
          <div>
            <span>Active Users</span>
            <strong>1</strong>
          </div>
        </div>

      </div>

      <h2 class="section-title">▦ Menu Categories</h2>

      <div class="category-grid">

        ${cats.map(c => {
          const count = items.filter(
            i => i.category === c.name
          ).length;

          const photo = categoryImages[c.name];

          return `
            <div class="category-card"
                 data-category="${esc(c.name)}">

              <div class="category-photo">
                <img
                  src="${photo || ''}"
                  alt="${esc(c.name)}"
                  loading="lazy"
                  onerror="this.style.display='none';"
                />
              </div>

              <div class="category-info">
                <div>
                  <h3>${esc(c.name)}</h3>
                  <span>${count} Items</span>
                </div>
                <span class="category-arrow">→</span>
              </div>

            </div>
          `;
        }).join('')}

      </div>
    </div>
  `;

  $$('.category-card').forEach(card => {
    card.onclick = () => {
      categoryPage(card.dataset.category);
    };
  });
}


/* REPORTS */

function reportsPage() {
  return `
    ${heading('Reports', 'View cafe sales and billing performance.')}

    <div class="stats-grid">
      <div class="stat-card stat-orange">
        <div class="stat-icon">🧾</div>
        <div>
          <span>Total Bills</span>
          <strong id="reportBills">0</strong>
        </div>
      </div>

      <div class="stat-card stat-green">
        <div class="stat-icon">₹</div>
        <div>
          <span>Total Sales</span>
          <strong id="reportSales">₹0</strong>
        </div>
      </div>
    </div>

    <div class="panel">
      <h3>Recent Sales</h3>
      <div class="tablewrap">
        <table>
          <thead>
            <tr>
              <th>Bill Number</th>
              <th>Date</th>
              <th>Payment Mode</th>
              <th>Amount</th>
            </tr>
          </thead>
          <tbody id="reportRows">
            <tr><td colspan="4">Loading reports...</td></tr>
          </tbody>
        </table>
      </div>
    </div>
  `;
}

async function loadReports() {
  if (!db || demo) {
    $('#reportRows').innerHTML =
      '<tr><td colspan="4">Connect to Supabase to view saved reports.</td></tr>';
    return;
  }

  const { data, error } = await db
    .from('bills')
    .select('bill_number,created_at,payment_mode,total_amount')
    .order('created_at', { ascending: false })
    .limit(100);

  if (error) {
    $('#reportRows').innerHTML =
      `<tr><td colspan="4">${esc(error.message)}</td></tr>`;
    return;
  }

  let total = data.reduce(
    (sum, b) => sum + Number(b.total_amount || 0), 0
  );

  $('#reportBills').textContent = data.length;
  $('#reportSales').textContent = money(total);

  $('#reportRows').innerHTML = data.map(b => `
    <tr>
      <td>${esc(b.bill_number || '-')}</td>
      <td>${new Date(b.created_at).toLocaleDateString('en-IN')}</td>
      <td>${esc(b.payment_mode || '-')}</td>
      <td><b>${money(b.total_amount)}</b></td>
    </tr>
  `).join('') ||
    '<tr><td colspan="4">No sales available.</td></tr>';
}

/* SETTINGS */

function settingsPage() {
  return `
    ${heading('Settings', 'Manage your cafe information and preferences.')}

    <div class="panel settings-panel">
      <h3>Cafe Information</h3>

      <label>Cafe Name</label>
      <input id="settingName" value="Hypss-Cafe">

      <label>Tagline</label>
      <input id="settingTagline" value="Coffee · Juice · Snacks">

      <label>Address</label>
      <textarea id="settingAddress" rows="3"></textarea>

      <label>Phone</label>
      <input id="settingPhone" placeholder="Enter phone number">

      <label>Email</label>
      <input id="settingEmail" type="email" placeholder="Enter email">

      <label>GST Percentage</label>
      <input id="settingGST" type="number" min="0" max="100" value="0">

      <button class="primary" id="saveSettings">Save Settings</button>
    </div>
  `;
}

async function saveSettings() {
  let settings = {
    cafe_name: $('#settingName').value.trim(),
    tagline: $('#settingTagline').value.trim(),
    address: $('#settingAddress').value.trim(),
    phone: $('#settingPhone').value.trim(),
    email: $('#settingEmail').value.trim(),
    gst_percent: Number($('#settingGST').value)
  };

  if (!settings.cafe_name) {
    return toast('Enter cafe name');
  }

  if (db && !demo) {
    const { error } = await db
      .from('cafe_settings')
      .upsert(settings);

    if (error) return toast(error.message);
  }

  toast('Settings saved');
}

/* PAGE INITIALIZATION */

async function openPage(page) {
  page = page;

  $$('[data-page]').forEach(b => {
    b.classList.toggle('active', b.dataset.page === page);
  });

  if (page === 'dashboard') {
    await dashboardPage();
    return;
  }

  if (page === 'billing') {
    $('#content').innerHTML = billingPage();
    wireBilling();
    return;
  }

  if (page === 'orders') {
    $('#content').innerHTML = ordersPage();
    await loadOrders();
    return;
  }

  if (page === 'inventory') {
    $('#content').innerHTML = inventoryPage();
    wireInventory();
    return;
  }

  if (page === 'reports') {
    $('#content').innerHTML = reportsPage();
    await loadReports();
    return;
  }

  if (page === 'settings') {
    $('#content').innerHTML = settingsPage();
    $('#saveSettings').onclick = saveSettings;
    return;
  }
}

/* NAVIGATION EVENTS */

document.addEventListener('click', event => {
  const nav = event.target.closest('[data-page]');
  if (nav) {
    render(nav.dataset.page);
    return;
  }

  const category = event.target.closest('[data-category], [data-cat]');
  if (category) {
    categoryPage(category.dataset.category || category.dataset.cat);
    return;
  }

  const edit = event.target.closest('[data-edit]');
  if (edit) {
    editItem(edit.dataset.edit);
    return;
  }

  const remove = event.target.closest('[data-remove]');
  if (remove) {
    bill.splice(Number(remove.dataset.remove), 1);
    updateBill();
  }
});

/* INITIAL DASHBOARD */

function showDashboard() {
  render('dashboard');
}
