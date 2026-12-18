// ===================== Cho vay ngang hàng (P2P) =====================
// Đợt 1: chỉ có Máy tính khoản vay (tính trên trình duyệt, không cần ví, không gửi gì lên blockchain).
// Các đợt sau (contract P2PLending) sẽ thêm Tạo yêu cầu / Chợ khoản vay / Khoản vay của tôi / Lịch sử vào file này,
// theo bản thiết kế docs/P2P-THIET-KE.md.

// Thông số ĐỀ XUẤT (chưa chốt). Khi viết contract phải dùng đúng các số này (hằng số trong contract).
const LENDING_RULES = {
  collateralPercent: 150n,              // thế chấp tối thiểu = 150% tiền gốc
  maxPrincipalEth: '0.005',             // tối đa mỗi khoản vay
  maxInterestPercent: 20,               // lãi cố định tối đa 20% tiền gốc
  minDurationSec: 10 * 60,              // 10 phút
  maxDurationSec: 30 * 86400,           // 30 ngày
};

const YEAR_SEC = 365 * 86400;

// Đọc số người dùng gõ: chấp nhận cả dấu phẩy kiểu Việt Nam ("0,002")
function readDecimal(input) {
  return input.value.trim().replace(',', '.');
}

// Số dễ đọc kiểu Việt Nam, ví dụ 262800 → "262.800", 2.5 → "2,5"
function formatNumberVi(n, digits = 2) {
  return Number(n).toLocaleString('vi-VN', { maximumFractionDigits: digits });
}

function calcRow(label, value, cls = '') {
  return `<div class="calc-row ${cls}"><span class="calc-label">${label}</span><span class="calc-value">${value}</span></div>`;
}

function updateLoanCalc() {
  const principalInput = document.getElementById('calcPrincipalInput');
  const interestInput = document.getElementById('calcInterestInput');
  const durationInput = document.getElementById('calcDurationInput');
  const unit = Number(document.getElementById('calcDurationUnit').value);
  const box = document.getElementById('calcResult');

  const principalText = readDecimal(principalInput);
  const interestText = readDecimal(interestInput);
  const durationText = readDecimal(durationInput);

  if (!principalText && !interestText && !durationText) {
    box.innerHTML = '<div class="empty">Nhập số tiền, lãi và thời hạn ở bên trái để xem kết quả.</div>';
    return;
  }

  // Kiểm tra dữ liệu nhập
  const errors = [];
  let principal = null;
  try {
    if (!/^\d*\.?\d+$/.test(principalText)) throw new Error();
    principal = ethers.parseEther(principalText);
    if (principal <= 0n) throw new Error();
  } catch {
    errors.push('Số tiền vay phải là số lớn hơn 0, ví dụ 0.002 (tối đa 18 chữ số sau dấu chấm).');
  }
  const pct = Number(interestText);
  if (!/^\d*\.?\d+$/.test(interestText) || !(pct >= 0)) errors.push('Lãi phải là số từ 0 trở lên, ví dụ 5 (nghĩa là 5% tiền gốc).');
  const durationNum = Number(durationText);
  if (!/^\d+$/.test(durationText) || durationNum <= 0) errors.push('Thời hạn phải là số nguyên lớn hơn 0, ví dụ 7.');

  if (errors.length) {
    box.innerHTML = `<div class="calc-errors">${errors.map((e) => `<p>• ${e}</p>`).join('')}</div>`;
    return;
  }

  // Tính bằng BigInt (wei) để chính xác như contract sẽ tính
  const bps = BigInt(Math.round(pct * 100));                   // 5% → 500 phần vạn
  const interest = (principal * bps) / 10000n;
  const collateral = (principal * LENDING_RULES.collateralPercent + 99n) / 100n; // làm tròn lên
  const repay = principal + interest;
  const durationSec = durationNum * unit;
  const apr = (pct * YEAR_SEC) / durationSec;
  const due = new Date(Date.now() + durationSec * 1000).toLocaleString('vi-VN');

  // So với thông số đề xuất (chỉ cảnh báo, máy tính vẫn tính)
  const warnings = [];
  if (principal > ethers.parseEther(LENDING_RULES.maxPrincipalEth)) warnings.push(`Số tiền vay vượt mức tối đa ${LENDING_RULES.maxPrincipalEth} ETH.`);
  if (pct > LENDING_RULES.maxInterestPercent) warnings.push(`Lãi vượt mức tối đa ${LENDING_RULES.maxInterestPercent}% tiền gốc.`);
  if (durationSec < LENDING_RULES.minDurationSec) warnings.push('Thời hạn ngắn hơn 10 phút.');
  if (durationSec > LENDING_RULES.maxDurationSec) warnings.push('Thời hạn dài hơn 30 ngày.');

  const lostIfDefault = collateral - principal; // người vay mất thêm / người cho vay được thêm khi quá hạn

  box.innerHTML = `
    ${warnings.length ? `<div class="calc-warn"><strong>Khoản vay này sẽ không được chấp nhận theo thông số đề xuất:</strong>${warnings.map((w) => `<p>• ${w}</p>`).join('')}</div>` : ''}
    <div class="calc-main">
      <div class="calc-big">
        <span class="calc-big-label">Người vay phải gửi thế chấp</span>
        <span class="calc-big-value">${formatEth(collateral)}</span>
        <span class="calc-big-note">${LENDING_RULES.collateralPercent}% của ${formatEth(principal)}</span>
      </div>
      <div class="calc-big">
        <span class="calc-big-label">Đến hạn phải trả</span>
        <span class="calc-big-value">${formatEth(repay)}</span>
        <span class="calc-big-note">gốc ${formatEth(principal)} + lãi ${formatEth(interest)}</span>
      </div>
    </div>
    ${calcRow('Thời hạn', formatDuration(durationSec))}
    ${calcRow('Nếu được cho vay ngay bây giờ, hạn trả là', due)}
    ${calcRow('Lãi quy ra một năm', `${formatNumberVi(apr)}%/năm`, apr > 100 ? 'calc-row-alert' : '')}
    <div class="calc-scenarios">
      <div class="calc-scenario calc-good">
        <strong>Trả đúng hạn</strong>
        <p>Người cho vay <b>lời ${formatEth(interest)}</b>.</p>
        <p>Người vay trả thêm ${formatEth(interest)} tiền lãi và <b>nhận lại đủ ${formatEth(collateral)}</b> thế chấp.</p>
      </div>
      <div class="calc-scenario calc-bad">
        <strong>Quá hạn không trả</strong>
        <p>Người cho vay thu toàn bộ thế chấp ${formatEth(collateral)}, tức <b>lời ${formatEth(lostIfDefault)}</b> so với tiền đã cho vay.</p>
        <p>Người vay giữ ${formatEth(principal)} đã vay nhưng <b>mất ${formatEth(lostIfDefault)}</b>${lostIfDefault > interest ? ', nhiều hơn số tiền lãi lẽ ra phải trả' : ''}.</p>
      </div>
    </div>
    <p class="hint">Chưa tính phí gas: mỗi bước (tạo yêu cầu, cho vay, trả nợ) tốn thêm một ít phí, cỡ 0.00001 – 0.0001 ETH.</p>
  `;
}

function fillLoanExample() {
  document.getElementById('calcPrincipalInput').value = '0.002';
  document.getElementById('calcInterestInput').value = '5';
  document.getElementById('calcDurationInput').value = '7';
  document.getElementById('calcDurationUnit').value = '86400';
  updateLoanCalc();
}

function clearLoanCalc() {
  for (const id of ['calcPrincipalInput', 'calcInterestInput', 'calcDurationInput']) document.getElementById(id).value = '';
  document.getElementById('calcDurationUnit').value = '86400';
  updateLoanCalc();
}

registerModule({
  name: 'Cho vay',
  init() {
    document.getElementById('calcRulesHint').textContent =
      `Thông số đề xuất (giảng viên sẽ chốt): thế chấp tối thiểu ${LENDING_RULES.collateralPercent}% tiền gốc · ` +
      `vay tối đa ${LENDING_RULES.maxPrincipalEth} ETH · lãi tối đa ${LENDING_RULES.maxInterestPercent}% · thời hạn 10 phút – 30 ngày.`;
    for (const id of ['calcPrincipalInput', 'calcInterestInput', 'calcDurationInput', 'calcDurationUnit']) {
      document.getElementById(id).addEventListener('input', updateLoanCalc);
    }
    document.getElementById('calcExampleBtn').addEventListener('click', fillLoanExample);
    document.getElementById('calcClearBtn').addEventListener('click', clearLoanCalc);
  },
});
