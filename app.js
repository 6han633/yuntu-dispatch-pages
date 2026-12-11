const STORAGE_KEY = 'yuntu-dispatch-browser-data-v1';
const colors = [
  ['#edf0ff', '#5264bd'],
  ['#eaf8f1', '#29996f'],
  ['#fff2e8', '#c27b3d'],
  ['#f3edff', '#8861c7'],
];
const statusNames = { pending: '待调度', transit: '运输中', completed: '已完成' };
const tableBody = document.querySelector('#orders-table-body');
const searchInput = document.querySelector('#search-input');
const statusFilter = document.querySelector('#status-filter');
const regionFilter = document.querySelector('#region-filter');
const toast = document.querySelector('#toast');
let orders = [];
let drivers = [];
let activeView = 'overview';
let toastTimer;

function showToast(message) {
  toast.textContent = message;
  toast.classList.add('visible');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove('visible'), 2800);
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (char) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[char]);
}

function loadData() {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (!stored) return;
    const saved = JSON.parse(stored);
    if (!saved || !Array.isArray(saved.orders) || !Array.isArray(saved.drivers)) {
      throw new Error('浏览器里保存的数据格式无效');
    }
    orders = saved.orders;
    drivers = saved.drivers;
  } catch (error) {
    console.error('Unable to load saved dispatch data:', error);
    showToast('读取本地数据失败；请检查浏览器存储设置');
  }
}

function saveData() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ orders, drivers }));
    return true;
  } catch (error) {
    console.error('Unable to save dispatch data:', error);
    showToast('保存失败，浏览器存储空间可能已满');
    return false;
  }
}

function driverFor(order) {
  return drivers.find((driver) => driver.id === order.driverId);
}

function filteredOrders() {
  const query = searchInput.value.trim().toLowerCase();
  return orders.filter((order) => {
    const matchesText = !query || [order.id, order.recipient, order.destination].some((value) => value.toLowerCase().includes(query));
    const matchesStatus = statusFilter.value === 'all' || order.status === statusFilter.value;
    const matchesRegion = regionFilter.value === 'all' || order.region === regionFilter.value;
    return matchesText && matchesStatus && matchesRegion;
  });
}

function renderOrders() {
  const visibleOrders = filteredOrders();
  tableBody.innerHTML = visibleOrders.map((order) => {
    const driver = driverFor(order);
    const action = order.status === 'pending'
      ? `<button class="row-action" data-action="dispatch" data-id="${escapeHtml(order.id)}">分配司机</button>`
      : order.status === 'transit'
        ? `<button class="row-action" data-action="complete" data-id="${escapeHtml(order.id)}">确认送达</button>`
        : '';
    return `<tr>
      <td><span class="order-id">${escapeHtml(order.id)}</span><span class="order-meta">${escapeHtml(order.created)} 下单 · ${escapeHtml(order.cargo)}</span></td>
      <td><span class="recipient-name">${escapeHtml(order.recipient)}</span><span class="recipient-phone">${escapeHtml(order.phone)}</span></td>
      <td><span class="destination" title="${escapeHtml(order.destination)}">${escapeHtml(order.destination)}</span><span class="region-tag">${escapeHtml(order.region)} · 预计 ${escapeHtml(order.eta)}</span></td>
      <td>${driver
        ? `<div class="driver-cell"><span class="driver-avatar">${escapeHtml(driver.name.slice(0, 1))}</span><span class="driver-info"><strong>${escapeHtml(driver.name)}</strong><small>${escapeHtml(driver.vehicle)}</small></span></div>`
        : '<div class="driver-cell"><span class="driver-avatar unassigned">?</span><span class="driver-info"><strong>待分配</strong><small>暂无司机</small></span></div>'}</td>
      <td><span class="status status-${order.status}">${statusNames[order.status]}</span></td>
      <td class="action-cell">${action}<button class="row-action row-action-danger" data-action="delete" data-id="${escapeHtml(order.id)}">删除</button></td>
    </tr>`;
  }).join('');

  const emptyState = document.querySelector('#empty-state');
  emptyState.hidden = visibleOrders.length > 0;
  emptyState.innerHTML = orders.length === 0
    ? '<span>＋</span><strong>还没有运单</strong><p>点击右上角“新建运单”添加第一条记录</p>'
    : '<span>⌕</span><strong>没有找到匹配的运单</strong><p>试试更换关键词或筛选条件</p>';
  document.querySelector('#results-count').textContent = `显示 ${visibleOrders.length} 条运单`;
  document.querySelector('#nav-order-count').textContent = orders.length;
  renderStats();
}

function renderStats() {
  document.querySelector('#stat-total').textContent = orders.length;
  document.querySelector('#stat-pending').textContent = orders.filter((order) => order.status === 'pending').length;
  document.querySelector('#stat-transit').textContent = orders.filter((order) => order.status === 'transit').length;
  document.querySelector('#stat-completed').textContent = orders.filter((order) => order.status === 'completed').length;
}

function renderDrivers() {
  document.querySelector('#driver-grid').innerHTML = drivers.map((driver, index) => {
    const assigned = orders.filter((order) => order.driverId === driver.id && order.status === 'transit').length;
    const [background, color] = colors[index % colors.length];
    return `<article class="driver-card">
      <div class="driver-card-head">
        <span class="driver-avatar" style="background:${background};color:${color}">${escapeHtml(driver.name.slice(0, 1))}</span>
        <span><strong>${escapeHtml(driver.name)}</strong><small>${escapeHtml(driver.vehicleType)}</small></span>
        <span class="driver-state" style="color:${assigned ? '#5973e6' : '#2baa79'}">${assigned ? '● 配送中' : '● 空闲'}</span>
      </div>
      <div class="driver-details"><span>车牌号</span><strong>${escapeHtml(driver.vehicle)}</strong></div>
      <div class="driver-details"><span>联系电话</span><strong>${escapeHtml(driver.phone)}</strong></div>
      <div class="driver-details"><span>当前任务</span><strong>${assigned ? `${assigned} 个运单` : '暂无任务'}</strong></div>
      <button class="row-action row-action-danger driver-delete" data-driver-id="${escapeHtml(driver.id)}">删除司机</button>
    </article>`;
  }).join('');
  document.querySelector('#drivers-empty-state').hidden = drivers.length > 0;
}

function setView(view) {
  activeView = view;
  const isDrivers = view === 'drivers';
  document.querySelector('#orders-section').hidden = isDrivers;
  document.querySelector('#drivers-section').hidden = !isDrivers;
  document.querySelector('#new-order-button').hidden = isDrivers;
  document.querySelector('#page-title').textContent = isDrivers ? '司机与车辆' : view === 'orders' ? '运单管理' : '调度总览';
  document.querySelector('#breadcrumb-current').textContent = isDrivers ? '司机与车辆' : view === 'orders' ? '运单管理' : '调度总览';
  document.querySelector('#page-subtitle').textContent = isDrivers
    ? '司机资料只保存在当前浏览器，可添加或删除。'
    : view === 'orders' ? '运单资料只保存在当前浏览器，可筛选、调度或删除。' : '本地记录仅此浏览器可见，不会上传。';
  document.querySelector('#orders-heading').textContent = view === 'orders' ? '全部运单' : '运单调度';
  document.querySelectorAll('.nav-item').forEach((item) => item.classList.toggle('active', item.dataset.view === view));
}

function availableDriver() {
  const activeDriverIds = new Set(orders.filter((order) => order.driverId && order.status === 'transit').map((order) => order.driverId));
  return drivers.find((driver) => !activeDriverIds.has(driver.id));
}

tableBody.addEventListener('click', (event) => {
  const button = event.target.closest('button[data-action]');
  if (!button) return;
  const order = orders.find((item) => item.id === button.dataset.id);
  if (!order) return;
  if (button.dataset.action === 'dispatch') {
    const driver = availableDriver();
    if (!driver) {
      showToast(drivers.length ? '当前没有空闲司机，请先完成其他配送' : '请先添加司机和车辆');
      return;
    }
    order.driverId = driver.id;
    order.status = 'transit';
    if (saveData()) {
      renderOrders();
      renderDrivers();
      showToast(`已分配给${driver.name}，运单开始配送`);
    }
  } else if (button.dataset.action === 'complete') {
    order.status = 'completed';
    if (saveData()) {
      renderOrders();
      renderDrivers();
      showToast('已确认送达，运单已完成');
    }
  } else if (button.dataset.action === 'delete' && window.confirm(`确定删除运单 ${order.id} 吗？此操作无法撤销。`)) {
    orders = orders.filter((item) => item.id !== order.id);
    if (saveData()) {
      renderOrders();
      renderDrivers();
      showToast('运单已删除');
    }
  }
});

document.querySelectorAll('.nav-item').forEach((item) => item.addEventListener('click', () => setView(item.dataset.view)));
searchInput.addEventListener('input', renderOrders);
statusFilter.addEventListener('change', renderOrders);
regionFilter.addEventListener('change', renderOrders);
document.querySelector('#new-order-button').addEventListener('click', () => document.querySelector('#order-modal').showModal());
document.querySelector('#close-modal').addEventListener('click', () => document.querySelector('#order-modal').close());
document.querySelector('#cancel-modal').addEventListener('click', () => document.querySelector('#order-modal').close());

document.querySelector('#order-form').addEventListener('submit', (event) => {
  event.preventDefault();
  const formElement = event.currentTarget;
  const form = new FormData(formElement);
  const etaDate = new Date(form.get('eta'));
  const id = `YT${new Date().toISOString().slice(0, 10).replaceAll('-', '')}${crypto.randomUUID().slice(0, 6).toUpperCase()}`;
  orders.unshift({
    id,
    recipient: form.get('recipient').trim(),
    phone: form.get('phone').trim(),
    region: form.get('region'),
    destination: form.get('destination').trim(),
    cargo: form.get('cargo').trim(),
    eta: etaDate.toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit', hour12: false }),
    driverId: null,
    status: 'pending',
    created: new Date().toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit', hour12: false }),
  });
  if (saveData()) {
    formElement.reset();
    document.querySelector('#order-modal').close();
    setView('orders');
    renderOrders();
    showToast('运单已保存在此浏览器');
  }
});

document.querySelector('#new-driver-button').addEventListener('click', () => document.querySelector('#driver-modal').showModal());
document.querySelector('#close-driver-modal').addEventListener('click', () => document.querySelector('#driver-modal').close());
document.querySelector('#cancel-driver-modal').addEventListener('click', () => document.querySelector('#driver-modal').close());

document.querySelector('#driver-form').addEventListener('submit', (event) => {
  event.preventDefault();
  const formElement = event.currentTarget;
  const form = new FormData(formElement);
  const vehicle = form.get('vehicle').trim();
  if (drivers.some((driver) => driver.vehicle.toLowerCase() === vehicle.toLowerCase())) {
    showToast('这辆车已登记，请检查车牌号码');
    return;
  }
  drivers.push({
    id: crypto.randomUUID(),
    name: form.get('name').trim(),
    phone: form.get('phone').trim(),
    vehicle,
    vehicleType: form.get('vehicleType'),
  });
  if (saveData()) {
    formElement.reset();
    document.querySelector('#driver-modal').close();
    renderDrivers();
    showToast('司机信息已保存在此浏览器');
  }
});

document.querySelector('#driver-grid').addEventListener('click', (event) => {
  const button = event.target.closest('button[data-driver-id]');
  if (!button) return;
  const driver = drivers.find((item) => item.id === button.dataset.driverId);
  if (!driver || !window.confirm(`确定删除司机 ${driver.name} 吗？该司机关联的运单将改为待分配。`)) return;
  orders.forEach((order) => {
    if (order.driverId === driver.id && order.status === 'transit') {
      order.driverId = null;
      order.status = 'pending';
    } else if (order.driverId === driver.id) {
      order.driverId = null;
    }
  });
  drivers = drivers.filter((item) => item.id !== driver.id);
  if (saveData()) {
    renderDrivers();
    renderOrders();
    showToast('司机已删除，数据保存在此浏览器');
  }
});

document.querySelector('#export-button').addEventListener('click', () => {
  const rows = [['运单号', '收货人', '联系电话', '目的地', '区域', '货物', '预计送达', '司机', '状态']];
  filteredOrders().forEach((order) => {
    const driver = driverFor(order);
    rows.push([order.id, order.recipient, order.phone, order.destination, order.region, order.cargo, order.eta, driver?.name ?? '待分配', statusNames[order.status]]);
  });
  const csv = `\uFEFF${rows.map((row) => row.map((cell) => `"${String(cell).replaceAll('"', '""')}"`).join(',')).join('\r\n')}`;
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = `云途运单-${new Date().toISOString().slice(0, 10)}.csv`;
  link.click();
  URL.revokeObjectURL(url);
  showToast('运单数据已导出为 CSV');
});

document.addEventListener('keydown', (event) => {
  if (event.key === '/' && !['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement.tagName)) {
    event.preventDefault();
    searchInput.focus();
  }
});

document.querySelector('#date-label').textContent = new Date().toLocaleDateString('zh-CN', {
  year: 'numeric', month: 'long', day: 'numeric', weekday: 'long',
});

loadData();
renderOrders();
renderDrivers();
