/*
 * lookup.js – module "Tra cứu": xem chi tiết một giao dịch bất kỳ theo mã (TX hash),
 * và tra cứu một tài khoản (ví) theo địa chỉ: số dư, vai trò, mọi hoạt động trên các contract của DApp.
 * Giao dịch gửi tới contract có trong contracts.json được nhận ra tự động (tên contract + tên hàm);
 * module nào muốn giải thích kỹ hơn thì khai báo describeTx(tx, tênContract) khi registerModule.
 */
const txLookupInput = document.getElementById('txLookupInput');
const txLookupBtn = document.getElementById('txLookupBtn');
const txLookupResult = document.getElementById('txLookupResult');

// Mở thẻ Tra cứu và tra ngay một mã giao dịch (txChip trong core.js gọi hàm này)
function openTxLookup(hash) {
  txLookupInput.value = hash;
  showTab('lookup');
  lookupTx();
}

// Giao dịch gửi tới contract nào của DApp, gọi hàm gì → { kind, to, note } (note = null nếu không có)
function describeKnownTx(tx) {
  const target = (tx.to || '').toLowerCase();
  const name = Object.keys(DEPLOYED).find((n) => contractAddress(n).toLowerCase() === target);
  if (!name) return null;
  for (const m of MODULES) {
    if (typeof m.describeTx !== 'function') continue;
    try {
      const d = m.describeTx(tx, name);
      if (d) return { to: tx.to, note: null, ...d };
    } catch (e) {
      console.warn('describeTx', m.name, e);
    }
  }
  let fn = '';
  try {
    const parsed = ABI[name] ? new ethers.Interface(ABI[name]).parseTransaction({ data: tx.data, value: tx.value }) : null;
    if (parsed) fn = ` · hàm ${parsed.name}()`;
  } catch {}
  return { kind: `Gọi contract ${name}${fn}`, to: tx.to, note: null };
}

// Tra cứu một giao dịch bất kỳ theo mã (kể cả chuyển ETH trực tiếp bằng MetaMask)
async function lookupTx() {
  const hash = txLookupInput.value.trim();
  if (!/^0x[0-9a-fA-F]{64}$/.test(hash)) {
    alert('Mã giao dịch phải có dạng 0x + 64 ký tự (0-9, a-f).');
    return;
  }

  txLookupResult.innerHTML = '<div class="display-content">Đang tra cứu trên blockchain...</div>';
  try {
    const [tx, receipt] = await Promise.all([readProvider.getTransaction(hash), readProvider.getTransactionReceipt(hash)]);
    txLookupResult.innerHTML = '';
    if (!tx) {
      const nf = document.createElement('div');
      nf.className = 'display-content';
      nf.textContent = `Không tìm thấy giao dịch này trên mạng ${NET.label}.`;
      txLookupResult.appendChild(nf);
      return;
    }

    // Đoán loại giao dịch: contract của DApp (module giải thích thêm nếu có), deploy, hay chuyển ETH ví → ví
    let kind = tx.data && tx.data !== '0x' ? 'Gọi smart contract' : 'Chuyển ETH trực tiếp (ví → ví)';
    let to = tx.to;
    let note = null;
    const known = tx.to ? describeKnownTx(tx) : null;
    if (known) ({ kind, to, note } = known);
    else if (!tx.to) kind = 'Deploy smart contract';

    const status = document.createElement('span');
    if (!receipt) {
      status.textContent = '⏳ Đang chờ xác nhận';
    } else if (receipt.status === 1) {
      status.textContent = '✅ Thành công';
      status.className = 'tx-status-ok';
    } else {
      status.textContent = '❌ Thất bại (bị revert)';
      status.className = 'tx-status-fail';
    }

    const amount = document.createElement('span');
    amount.className = 'amount-cell';
    amount.textContent = `${ethers.formatEther(tx.value)} ETH`;

    const fromEl = document.createElement('span');
    fromEl.className = 'mono';
    fromEl.textContent = tx.from;
    const toEl = document.createElement('span');
    toEl.className = 'mono';
    toEl.textContent = to || '(không có - tạo contract)';

    txLookupResult.appendChild(detailField('Loại', kind));
    txLookupResult.appendChild(detailField('Trạng thái', status));
    txLookupResult.appendChild(detailField('Người gửi', withAccountLink(fromEl, tx.from)));
    txLookupResult.appendChild(detailField('Người nhận', to ? withAccountLink(toEl, to) : toEl));
    txLookupResult.appendChild(detailField('Số tiền', amount));
    if (note !== null) txLookupResult.appendChild(detailField('Ghi chú', note || '—'));
    if (receipt) {
      txLookupResult.appendChild(detailField('Khối', `#${receipt.blockNumber} · ${formatTime(await getBlockTime(receipt.blockNumber))}`));
      txLookupResult.appendChild(detailField('Phí gas', `${ethers.formatEther(receipt.fee)} ETH (${receipt.gasUsed} gas)`));
    }
    if (NET.explorer) {
      const a = document.createElement('a');
      a.href = `${NET.explorer}/tx/${hash}`;
      a.target = '_blank';
      a.rel = 'noopener';
      a.textContent = 'Mở trên Etherscan ↗';
      txLookupResult.appendChild(detailField('Xem thêm', a));
    }
  } catch (error) {
    console.error(error);
    txLookupResult.innerHTML = '';
    const err = document.createElement('div');
    err.className = 'display-content';
    err.textContent = `Không tra cứu được: ${errorReason(error)}`;
    txLookupResult.appendChild(err);
  }
}

txLookupBtn.addEventListener('click', lookupTx);
txLookupInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') lookupTx(); });

// ===================== Tra cứu tài khoản =====================
// Cách đọc nhanh: hỏi RPC 3 lần (địa chỉ ví nằm ở tham số indexed thứ 1, 2 hoặc 3 của sự kiện), mỗi lần gom MỌI contract
// của DApp, thay vì hỏi riêng từng loại sự kiện (RPC công khai chậm hẳn khi bị hỏi dồn dập).
// Contract mới (ví dụ P2PLending) muốn hiện trong bảng hoạt động: thêm dòng vào ACCOUNT_EVENTS bên dưới.
const accountLookupInput = document.getElementById('accountLookupInput');
const accountLookupBtn = document.getElementById('accountLookupBtn');
const accountMineBtn = document.getElementById('accountMineBtn');
const accountLookupResult = document.getElementById('accountLookupResult');

// Gắn nút "Xem tài khoản" cạnh một địa chỉ (dùng trong kết quả tra cứu giao dịch)
function withAccountLink(node, address) {
  const wrap = document.createElement('span');
  wrap.className = 'addr-with-link';
  wrap.appendChild(node);
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'btn btn-ghost btn-sm';
  btn.textContent = 'Xem tài khoản';
  btn.addEventListener('click', () => openAccountLookup(address));
  wrap.appendChild(btn);
  return wrap;
}

// Mở thẻ Tra cứu và tra ngay một địa chỉ ví
function openAccountLookup(address) {
  accountLookupInput.value = address;
  showTab('lookup');
  lookupAccount();
  accountLookupInput.closest('.card').scrollIntoView({ behavior: 'smooth', block: 'start' });
}

// Sự kiện nào hiện thế nào, theo VỊ TRÍ tham số indexed chứa địa chỉ ví (1, 2, 3) và "Contract.Sự kiện".
//   kind: tên hoạt động (chữ, hoặc hàm của args) · detail(args): chi tiết · out / in(args): số wei gửi đi / nhận về
//   group: 'posts' | 'docs' để đếm. Sự kiện không có trong bảng thì bỏ qua.
const memo = (a) => (a.note ? ` · ${a.note}` : '');
const ACCOUNT_EVENTS = {
  1: {
    'IssuerRegistry.IssuerSet': { kind: 'Được ghi vào danh bạ người phát hành', detail: (a) => a.name },
    'IssuerRegistry.IssuerRemoved': { kind: 'Bị gỡ khỏi danh bạ người phát hành', detail: (a) => `bởi ${shortAddr(a.by)}` },
    'BlogModeration.ModeratorUpdated': { kind: (a) => (a.enabled ? 'Được cấp quyền quản trị viên' : 'Bị gỡ quyền quản trị viên'), detail: (a) => `bởi ${shortAddr(a.by)}` },
  },
  2: {
    'BlogChain.PostCreated': { kind: 'Đăng bài', detail: (a) => `#${a.id} · ${a.title}`, group: 'posts' },
    'BlogChain.PostEdited': { kind: 'Sửa bài', detail: (a) => `#${a.id}` },
    'BlogChain.PostDeleted': { kind: 'Xóa bài', detail: (a) => `#${a.id}` },
    'BlogModeration.PostHidden': { kind: 'Ẩn bài (quản trị)', detail: (a) => `#${a.postId} · lý do: ${a.reason}` },
    'BlogModeration.PostUnhidden': { kind: 'Hiện lại bài (quản trị)', detail: (a) => `#${a.postId}` },
    'BlogModeration.ModeratorUpdated': { kind: (a) => (a.enabled ? 'Thêm quản trị viên' : 'Gỡ quản trị viên'), detail: (a) => shortAddr(a.account) },
    'Payments.Transferred': { kind: 'Gửi tiền', detail: (a) => `tới ${shortAddr(a.to)}${memo(a)}`, out: (a) => a.amount },
    'MultiSend.BatchSent': { kind: 'Phát ETH cho nhiều ví', detail: (a) => `Lô ${a.batchId} · ${a.recipients.length} ví × ${formatEth(a.amountEach)}${memo(a)}`, out: (a) => a.total },
    'DocumentRegistry.DocumentRegistered': { kind: 'Đăng ký tài liệu', detail: (a) => a.title, group: 'docs' },
    'DocumentRegistry.DocumentRevoked': { kind: 'Thu hồi tài liệu', detail: (a) => `${a.docHash.slice(0, 10)}…` },
    'IssuerRegistry.IssuerSet': { kind: 'Cập nhật danh bạ người phát hành', detail: (a) => `${shortAddr(a.account)} → ${a.name}` },
    'IssuerRegistry.IssuerRemoved': { kind: 'Gỡ khỏi danh bạ người phát hành', detail: (a) => shortAddr(a.account) },
  },
  3: {
    'Payments.Transferred': { kind: 'Nhận tiền', detail: (a) => `từ ${shortAddr(a.from)}${memo(a)}`, in: (a) => a.amount },
    'MultiSend.BatchTransfer': { kind: 'Nhận ETH phát theo lô', detail: (a) => `Lô ${a.batchId} · từ ${shortAddr(a.from)}`, in: (a) => a.amount },
  },
};

// Mọi hoạt động của một ví trên các contract của DApp → [{ ev, kind, detail, view }]
async function loadAccountActivity(addr) {
  const names = Object.keys(DEPLOYED).filter((n) => ABI[n] && contractAddress(n));
  if (!names.length) return [];
  const byAddress = new Map(names.map((n) => [contractAddress(n).toLowerCase(), { name: n, iface: new ethers.Interface(ABI[n]) }]));
  const topic = ethers.zeroPadValue(addr, 32);
  const fromBlock = Math.min(...names.map(deployBlockOf));
  const latest = await readProvider.getBlockNumber();

  const scan = async (position) => {
    const topics = [null, null, null, null].slice(0, position + 1);
    topics[position] = topic;
    const out = [];
    for (let start = fromBlock; start <= latest; start += LOG_CHUNK) {
      out.push(...await readProvider.getLogs({
        address: names.map(contractAddress), topics, fromBlock: start, toBlock: Math.min(start + LOG_CHUNK - 1, latest),
      }));
    }
    return out.map((log) => ({ log, position }));
  };
  const found = (await Promise.all([1, 2, 3].map(scan))).flat();

  const rows = [];
  const seen = new Set(); // một sự kiện có thể khớp 2 vị trí (ví dụ tự ghi ví mình vào danh bạ): chỉ hiện một dòng
  for (const { log, position } of found) {
    const c = byAddress.get(log.address.toLowerCase());
    if (!c) continue;
    const key = `${log.transactionHash}:${log.index}`;
    let parsed = null;
    try { parsed = c.iface.parseLog(log); } catch {}
    if (!parsed) continue;
    const view = ACCOUNT_EVENTS[position][`${c.name}.${parsed.name}`];
    if (!view || seen.has(key)) continue;
    seen.add(key);
    const args = parsed.args;
    rows.push({
      ev: log, // có blockNumber, index, transactionHash như sự kiện của ethers
      kind: typeof view.kind === 'function' ? view.kind(args) : view.kind,
      detail: view.detail(args),
      view,
      args,
    });
  }
  return rows;
}

async function lookupAccount() {
  const raw = accountLookupInput.value.trim();
  if (!ethers.isAddress(raw)) {
    alert('Địa chỉ ví phải có dạng 0x + 40 ký tự (0-9, a-f).');
    return;
  }
  const addr = ethers.getAddress(raw);
  accountLookupResult.innerHTML = '<div class="display-content">Đang đọc dữ liệu của ví trên blockchain...</div>';
  accountLookupBtn.disabled = true;
  try {
    const [balance, nonce, code, rows] = await Promise.all([
      readProvider.getBalance(addr),
      readProvider.getTransactionCount(addr),
      readProvider.getCode(addr),
      loadAccountActivity(addr),
    ]);
    const [canMod, modOwner] = moderation
      ? await Promise.all([moderation.canModerate(addr).catch(() => false), moderation.owner().catch(() => null)])
      : [false, null];

    // Thống kê
    let posts = 0, documents = 0, sentWei = 0n, sentCount = 0, recvWei = 0n, recvCount = 0;
    for (const r of rows) {
      if (r.view.group === 'posts') posts++;
      if (r.view.group === 'docs') documents++;
      if (r.view.out) { sentWei += r.view.out(r.args); sentCount++; }
      if (r.view.in) { recvWei += r.view.in(r.args); recvCount++; }
    }
    rows.sort((a, b) => newestFirst(a.ev, b.ev));

    accountLookupResult.innerHTML = '';
    const knownContract = Object.keys(DEPLOYED).find((n) => contractAddress(n).toLowerCase() === addr.toLowerCase());
    const addrEl = document.createElement('span');
    addrEl.className = 'mono';
    addrEl.textContent = addr + (isMe(addr) ? ' (bạn)' : '');
    accountLookupResult.appendChild(detailField('Địa chỉ', addrEl));
    accountLookupResult.appendChild(detailField('Loại', code && code !== '0x'
      ? (knownContract ? `Smart contract ${knownContract} của DApp` : 'Smart contract')
      : 'Ví người dùng'));

    const bal = document.createElement('span');
    bal.className = 'amount-cell';
    bal.textContent = `${ethers.formatEther(balance)} ETH`;
    accountLookupResult.appendChild(detailField('Số dư hiện tại', bal));
    accountLookupResult.appendChild(detailField('Số giao dịch đã gửi', `${nonce} (mọi giao dịch ví này đã ký trên ${NET.label}, kể cả ngoài DApp)`));

    // Vai trò trong DApp
    const roles = document.createElement('span');
    roles.className = 'account-roles';
    const role = (text, cls) => { const r = document.createElement('span'); r.className = cls; r.textContent = text; roles.appendChild(r); };
    const issuer = typeof issuerOf === 'function' ? issuerOf(addr) : null;
    if (issuer) role(`✔ Người phát hành đã xác minh: ${issuer.name}`, 'issuer-badge');
    if (modOwner && modOwner.toLowerCase() === addr.toLowerCase()) role('Chủ sở hữu kiểm duyệt', 'role-chip');
    else if (canMod) role('Quản trị viên kiểm duyệt', 'role-chip');
    if (!roles.children.length) role('Người dùng thường', 'role-chip role-plain');
    accountLookupResult.appendChild(detailField('Vai trò', roles));

    // Thống kê nhanh
    const stats = document.createElement('div');
    stats.className = 'account-stats';
    const stat = (label, value) => {
      const box = document.createElement('div');
      box.className = 'account-stat';
      const v = document.createElement('strong'); v.textContent = value;
      const l = document.createElement('span'); l.textContent = label;
      box.append(v, l);
      stats.appendChild(box);
    };
    stat('bài đã đăng', String(posts));
    stat(`đã gửi qua DApp (${sentCount} lần)`, formatEth(sentWei));
    stat(`đã nhận qua DApp (${recvCount} lần)`, formatEth(recvWei));
    stat('tài liệu đã đăng ký', String(documents));
    accountLookupResult.appendChild(stats);

    // Bảng hoạt động
    const title = document.createElement('h3');
    title.className = 'card-subtitle';
    title.textContent = `Hoạt động trên DApp (${rows.length})`;
    accountLookupResult.appendChild(title);
    if (rows.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'display-content';
      empty.textContent = 'Ví này chưa có hoạt động nào trên các contract của DApp.';
      accountLookupResult.appendChild(empty);
    } else {
      const wrap = document.createElement('div');
      wrap.className = 'table-wrap';
      const table = document.createElement('table');
      table.className = 'history-table';
      const head = document.createElement('tr');
      for (const t of ['Thời gian', 'Hoạt động', 'Chi tiết', 'Mã giao dịch']) {
        const th = document.createElement('th'); th.textContent = t; head.appendChild(th);
      }
      table.appendChild(head);
      const shown = rows.slice(0, 100);
      await Promise.all(shown.map((r) => getBlockTime(r.ev.blockNumber))); // đọc giờ các khối cùng lúc (có bộ nhớ đệm)
      for (const r of shown) {
        const tr = document.createElement('tr');
        const tdTime = document.createElement('td');
        tdTime.textContent = formatTime(await getBlockTime(r.ev.blockNumber));
        const tdKind = document.createElement('td');
        tdKind.textContent = r.kind;
        const tdDetail = document.createElement('td');
        tdDetail.className = 'note-cell';
        tdDetail.textContent = r.detail; // textContent: tiêu đề / ghi chú do người dùng viết, không chèn HTML
        const tdTx = document.createElement('td');
        tdTx.appendChild(txChip(r.ev.transactionHash));
        tr.append(tdTime, tdKind, tdDetail, tdTx);
        table.appendChild(tr);
      }
      wrap.appendChild(table);
      accountLookupResult.appendChild(wrap);
      if (rows.length > 100) {
        const more = document.createElement('p');
        more.className = 'hint';
        more.textContent = `Đang hiện 100 hoạt động mới nhất trên tổng ${rows.length}.`;
        accountLookupResult.appendChild(more);
      }
    }

    if (NET.explorer) {
      const a = document.createElement('a');
      a.href = `${NET.explorer}/address/${addr}`;
      a.target = '_blank';
      a.rel = 'noopener';
      a.textContent = 'Xem mọi giao dịch của ví này trên Etherscan ↗';
      accountLookupResult.appendChild(detailField('Xem thêm', a));
    }
    addLog(`Tra cứu tài khoản ${shortAddr(addr)}: ${rows.length} hoạt động trên DApp.`, 'info');
  } catch (error) {
    console.error(error);
    accountLookupResult.innerHTML = '';
    const err = document.createElement('div');
    err.className = 'display-content';
    err.textContent = `Không tra cứu được: ${errorReason(error)}`;
    accountLookupResult.appendChild(err);
  } finally {
    accountLookupBtn.disabled = false;
  }
}

accountLookupBtn.addEventListener('click', lookupAccount);
accountLookupInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') lookupAccount(); });
accountMineBtn.addEventListener('click', () => { if (userAccount) openAccountLookup(userAccount); });

registerModule({
  name: 'Tra cứu', // không có contract riêng
  onWalletChanged() {
    accountMineBtn.hidden = !userAccount;
  },
});