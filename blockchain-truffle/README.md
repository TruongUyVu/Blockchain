# Blockchain – hướng dẫn cho người phát triển

Smart contract (Truffle + Solidity 0.8.19) và quy trình phát triển của DApp Blockchain:
thử trên máy với **Ganache**, deploy lên mạng thử nghiệm **Sepolia**, giao diện ở thư mục `../dapp` trên GitHub Pages.
Giới thiệu chung và hướng dẫn cho người dùng: [README ở thư mục gốc](../README.md).

## Cấu trúc

```
blockchain-truffle/
├── contracts/
│   ├── Migrations.sol                 # contract chuẩn của Truffle
│   ├── BlogChain.sol                  # blog: đăng, sửa, xóa mềm, đọc bài (chỉ tác giả sửa / xóa)
│   ├── Payments.sol                   # chuyển ETH giữa các ví kèm ghi chú, phát sự kiện Transferred
│   ├── DocumentRegistry.sol           # xác thực tài liệu: đăng ký / thu hồi mã băm SHA-256 của file
│   ├── BlogModeration.sol             # kiểm duyệt: chủ sở hữu + quản trị viên ẩn / hiện bài của BlogChain
│   ├── IssuerRegistry.sol             # danh bạ người phát hành đã xác minh (ví → tên đơn vị), chủ sở hữu quản lý
│   └── MultiSend.sol                  # phát ETH cho nhiều ví (tối đa 100) trong một giao dịch
├── migrations/
│   ├── 1_initial_migration.js
│   ├── 2_deploy_blogchain.js
│   ├── 3_deploy_payments.js
│   ├── 4_deploy_document_registry.js
│   ├── 5_deploy_blog_moderation.js    # trỏ tới BlogChain đã deploy, không deploy lại blog
│   └── 6_deploy_issuer_registry_and_multisend.js
├── test/
│   ├── blogchain.test.js              # 9 test
│   ├── payments.test.js               # 6 test
│   ├── documentRegistry.test.js       # 8 test
│   ├── blogModeration.test.js         # 9 test
│   ├── issuerRegistry.test.js         # 7 test
│   ├── multiSend.test.js              # 5 test
│   ├── helpers.js                     # hàm dùng chung: expectRevert, increaseTime (tua nhanh thời gian), txCost, balanceOf
│   └── helpers.test.js                # 2 test cho chính các hàm hỗ trợ
├── scripts/
│   ├── export-contracts.js            # ghi ABI + địa chỉ + block deploy ra ../dapp/contracts.json
│   └── verify-contracts.js            # xác minh mã nguồn trên Sourcify / Etherscan
├── truffle-config.js                  # mạng development (Ganache) và sepolia, solc 0.8.19, optimizer
├── package.json                       # các lệnh npm run ... (bảng bên dưới)
└── .env.example                       # mẫu file .env (khóa bí mật, KHÔNG đưa lên Git)
```

## Cài đặt (một lần)

Yêu cầu: Node.js 20, Truffle 5.x (`npm i -g truffle`; lỗi lạ trên Node 20 thì `npm i -g truffle@5.11.5`), Ganache.

```
cd D:\Blogchain\blockchain-truffle
npm install
copy .env.example .env
notepad .env
```

Điền vào `.env` (chỉ cần khi deploy / xác minh trên Sepolia):

| Biến | Ý nghĩa |
|---|---|
| `SEPOLIA_RPC_URL` | Link RPC Sepolia, ví dụ `https://ethereum-sepolia-rpc.publicnode.com` (không cần đăng ký) hoặc link riêng của Infura / Alchemy |
| `PRIVATE_KEY` | Private key của **một tài khoản riêng để deploy** (không phải seed phrase); chỉ chứa ETH thử nghiệm |
| `ETHERSCAN_API_KEY` | Không bắt buộc; khóa API miễn phí của etherscan.io để xác minh mã nguồn trên Etherscan |

## Các lệnh

| Lệnh | Việc làm |
|---|---|
| `npm test` | Chạy 46 test trên Ganache (`truffle test`, cần mở Ganache) |
| `npm run deploy:ganache` | Deploy lại toàn bộ lên Ganache rồi cập nhật `../dapp/contracts.json` |
| `npm run deploy:sepolia` | Deploy các migration chưa chạy lên Sepolia rồi cập nhật `../dapp/contracts.json` |
| `npm run export` | Chỉ cập nhật `../dapp/contracts.json` từ `build/contracts` (sau khi deploy bằng `truffle migrate` trực tiếp) |
| `npm run verify` | Xác minh mã nguồn các contract deploy khi optimizer **bật** (BlogModeration và các contract sau này) |
| `npm run verify:legacy` | Xác minh 3 contract đầu tiên (deploy khi optimizer còn **tắt**) |

## Chạy thử trên máy với Ganache

1. Mở Ganache, tạo workspace (Quickstart). RPC SERVER phải là `HTTP://127.0.0.1:7545`
   (khác thì sửa `port` trong `truffle-config.js`).
2. Deploy và chạy test:

```
npm run deploy:ganache
npm test
```

3. Cho giao diện dùng Ganache: trong `../dapp/js/core.js` đổi `const NET = NETWORKS.sepolia;` thành
   `const NET = NETWORKS.ganache;`. **Đổi lại trước khi commit**, vì trang công khai phải dùng Sepolia.
4. Bấm đúp `../chay-dapp.bat` (giữ cửa sổ mở), vào `http://localhost:3000`, nhấn Ctrl+F5.
5. MetaMask: thêm mạng Ganache (Chain ID 1337, RPC `http://127.0.0.1:7545`; nút **Chuyển sang Ganache Local**
   trên trang làm việc này), rồi **Import account** bằng private key của một tài khoản Ganache (tab ACCOUNTS, biểu tượng chìa khóa).
6. Thử tương tác trực tiếp trong `truffle console`:

```
truffle console
truffle(development)> let blog = await BlogChain.deployed()
truffle(development)> await blog.createPost("Bai dau tien", "Xin chao blockchain")
truffle(development)> (await blog.getPostCount()).toString()
```

Ganache bị đặt lại / tạo workspace mới: contract cũ mất, chạy lại `npm run deploy:ganache`; trong MetaMask vào
Settings → Advanced → Clear activity tab data để tránh lỗi nonce.

## Deploy lên Sepolia và cập nhật trang công khai

1. Ví deploy (`PRIVATE_KEY`) phải có Sepolia ETH (faucet: xem README gốc).
2. Thử kỹ trên Ganache trước (`npm test`), rồi deploy:

```
npm run deploy:sepolia
```

   Truffle chỉ chạy các migration **chưa chạy** trên mạng đó, contract cũ giữ nguyên. Muốn chạy đúng một migration
   (ví dụ số 6): `truffle migrate -f 6 --to 6 --network sepolia` rồi `npm run export`.
3. Giao diện tự đọc địa chỉ, block deploy và ABI từ `../dapp/contracts.json`, **không chép tay vào mã giao diện**.
4. Xác minh mã nguồn contract mới: `npm run verify`.
5. **Tăng số phiên bản** để trình duyệt không dùng bản lưu tạm cũ (GitHub Pages cho lưu 10 phút):
   - sửa `contracts.json` → tăng `?v=` trong `CONTRACTS_JSON_URL` (`../dapp/js/core.js`);
   - sửa file `.js` / `style.css` của giao diện → tăng `?v=` tương ứng trong `../dapp/index.html`.
6. Commit, push lên nhánh `main`; khoảng 1 phút sau trang https://truonguyvu.github.io/Blockchain/dapp/ có bản mới
   (GitHub Pages: Settings → Pages → Deploy from a branch → `main` / root).

Contract đang dùng trên Sepolia:

| Contract | Địa chỉ | Optimizer khi deploy |
|---|---|---|
| BlogChain | `0x1b59c8aAAa7a258eafe7c708Fc27b6d4e2a7e7F0` | tắt |
| Payments | `0xaDBF8d7370383A83Eef6d3844b30f285Fc9f7e1c` | tắt |
| DocumentRegistry | `0xb6a99853dC40129d69D3A0e27438Fd4305A9654A` | tắt |
| BlogModeration | `0x232959C6b36B7c99FDbe4b48DB6687DF915F6a9d` | bật |
| IssuerRegistry | `0x08Cd40123fa2D4e6EabbaC70e6887E4EDd67D6d3` | bật |
| MultiSend | `0x1784eB2868c7ba89DdAbc685C4E1F817a4c4Da80` | bật |

## Gas và phí

- Sepolia tính gas cao hơn Ganache nhiều: deploy tốn ~1.600 gas cho mỗi byte mã contract; một bài viết ngắn
  ~1,1–1,25 triệu gas. **Ước tính phí phải đo trên Sepolia** (`eth_estimateGas`), không dùng số đo trên Ganache.
- `truffle-config.js` đã **bật optimizer** (runs = 200), giảm phí deploy ~40–55%:

| Contract | Optimizer tắt | Optimizer bật |
|---|---|---|
| BlogChain | ~9,9 triệu gas | ~6,1 triệu gas |
| Payments | ~3,6 triệu gas | ~1,8 triệu gas |
| DocumentRegistry | ~5,5 triệu gas | ~2,5 triệu gas |
| BlogModeration | – | ~5,0 triệu gas |
| IssuerRegistry | – | ~4,3 triệu gas |
| MultiSend | – | ~2,8 triệu gas |

- Deploy dùng tip `maxPriorityFeePerGas` = 0,05 gwei (Truffle mặc định 2,5 gwei, đắt gấp ~50 lần) và trần
  `maxFeePerGas` = 0,5 gwei. Đừng đặt trần quá cao: mạng yêu cầu số dư ≥ gas tối đa × trần, thiếu thì Truffle báo nhầm
  **"ran out of gas"** dù contract không có lỗi.
- Giao diện cũng gợi ý tip 0,05 gwei cho mọi giao dịch và đặt giới hạn gas = ước tính + 30% (giao dịch xóa bớt dữ liệu,
  ví dụ sửa bài cho ngắn lại, từng bị "out of gas" khi dùng đúng số ước tính). Gas dư không bị tính phí.

## Xác minh mã nguồn contract (verify)

Để ai cũng đọc được mã Solidity và kiểm chứng nó khớp với mã đang chạy trên chuỗi. `scripts/verify-contracts.js`
biên dịch, so mã với mã trên chuỗi, **khớp 100% mới gửi đi**.

- **Sourcify** (không cần khóa): cả 6 contract đã xác minh mức `exact_match`, xem tại
  `https://repo.sourcify.dev/11155111/<địa chỉ contract>` (chân trang DApp có link sẵn).
- **Etherscan**: cần `ETHERSCAN_API_KEY` trong `.env` (etherscan.io → API Keys). Etherscan **không** tự lấy kết quả
  từ Sourcify nên phải xác minh riêng: thêm khóa rồi chạy lại `npm run verify:legacy` / `npm run verify`.
- 3 contract đầu được deploy khi optimizer còn tắt: `verify:legacy` biên dịch lại với `SOLC_OPTIMIZER=off`
  vào `build/verify-legacy` để khớp đúng như lúc deploy.
- Contract có biến `immutable` (ví dụ địa chỉ blog trong `BlogModeration`): giá trị được ghi vào mã lúc deploy, script
  tự xóa các vị trí đó về 0 trước khi so với mã biên dịch.

## Kiểm duyệt nội dung (`BlogModeration`)

- Contract đứng riêng, trỏ tới `BlogChain` đã deploy (truyền địa chỉ lúc deploy): **không phải deploy lại blog**, bài cũ
  vẫn kiểm duyệt được.
- **Chủ sở hữu** = ví deploy (`PRIVATE_KEY`). Chủ sở hữu thêm / bớt **quản trị viên** (`setModerator`), chuyển quyền
  chủ sở hữu (`transferOwnership`). Chủ sở hữu và quản trị viên ẩn bài (`hidePost(id, lý do)`) và hiện lại (`unhidePost`).
- "Ẩn" chỉ là cờ để giao diện không hiện nội dung; dữ liệu bài vẫn nằm trên chuỗi. Lý do ẩn nằm trong sự kiện
  `PostHidden`; giao diện đọc trạng thái ẩn của cả danh sách bằng **một** lệnh `getHiddenFlags(0, số bài)`.
- Giao diện: ví có quyền thấy nút **Ẩn bài / Hiện lại** trên từng bài; khung **Kiểm duyệt nội dung** (cuối thẻ Blog)
  hiện danh sách quản trị viên, ô thêm / bớt quản trị viên (chỉ chủ sở hữu) và nhật ký kiểm duyệt công khai.
- Chưa deploy `BlogModeration` trên mạng đang dùng (không có trong `contracts.json`) thì blog chạy như cũ, không có kiểm duyệt.

## Giao diện (`../dapp`): cấu trúc module

```
dapp/
├── index.html          # khung trang: các thẻ chức năng + thứ tự nạp script
├── style.css           # giao diện; màu từng thẻ: --blog, --transfer, --verify, --lookup, --logs, --lending
├── contracts.json      # ABI + địa chỉ + block deploy (npm run export tạo ra, không sửa tay)
├── js/
│   ├── core.js         # LÕI: mạng & RPC, kho contract, ví, runTx, nhật ký, theo dõi sự kiện, registerModule
│   ├── blog.js         # thẻ Blog (BlogChain + BlogModeration)
│   ├── transfer.js     # thẻ Chuyển tiền (Payments + MultiSend)
│   ├── docs.js         # thẻ Xác thực (DocumentRegistry)
│   ├── issuers.js      # người phát hành đã xác minh (IssuerRegistry), trong thẻ Xác thực
│   ├── lending.js      # thẻ Cho vay: máy tính khoản vay, thông số đề xuất LENDING_RULES (contract P2P: đợt sau)
│   └── lookup.js       # thẻ Tra cứu: một giao dịch theo mã; một tài khoản theo địa chỉ (bảng ACCOUNT_EVENTS: thêm contract mới vào đây)
└── app.js              # khởi động: startApp(), nạp SAU CÙNG
```

Mỗi chức năng là một **module** tự đăng ký với lõi. Lõi lo phần chung (kết nối ví, đổi tài khoản, đổi nguồn RPC,
theo dõi block mới, chân trang, thẻ Tra cứu), module chỉ lo nghiệp vụ của mình.

### Thêm một chức năng mới (ví dụ cho vay P2P)

1. Contract: `contracts/TenContract.sol`, migration số tiếp theo, test (dùng `test/helpers.js`). `npm run export` tự
   đưa mọi contract trong `contracts/` (trừ `Migrations`) vào `contracts.json`; `npm run verify` cũng vậy.
2. Giao diện: thêm nút thẻ (`<button class="tab tab-ten" data-tab="ten">`) và khung (`<section class="tab-panel theme-ten"
   data-panel="ten" hidden>`) vào `index.html`, thêm `<script src="js/ten.js?v=1"></script>` **trước** dòng nạp `app.js`.
3. Tạo `js/ten.js` theo khung sau (tên biến / hàm toàn cục phải khác các file khác vì các file dùng chung phạm vi):

```js
let lending = null; // contract của module, gắn readProvider để đọc

async function initLending() {
  lending = await loadReadContract('P2PLending'); // null nếu chưa deploy trên mạng này
  if (lending) await loadLoans();
}

async function loadLoans() {
  const evs = await queryLogs(lending, lending.filters.LoanRequested(), deployBlockOf('P2PLending'));
  evs.sort(newestFirst);
  // ... vẽ bảng bằng textContent (không dùng innerHTML với dữ liệu từ blockchain), txChip(e.transactionHash) ...
}

async function fundLoan(id, principal, button) {
  const receipt = await runTx({
    label: `fundLoan(${id})`,
    button,
    successMessage: `Đã cho vay khoản #${id}`,
    build: async (s) => {
      const c = lending.connect(s);
      return c.fundLoan(id, await txOptions(c.fundLoan, [id], { value: principal }));
    },
  });
  if (receipt) await loadLoans();
}

registerModule({
  name: 'Cho vay',
  init: initLending,                                         // mở trang (không cần ví)
  onWalletChanged: () => { if (lending) loadLoans(); },     // kết nối ví / đổi tài khoản
  onReadProviderChanged: () => { if (lending) lending = lending.connect(readProvider); },
  poll: async (from, latest) => {                            // có block mới; lỗi thì lõi tự đọc lại lần sau
    if (!lending) return;
    const evs = await lending.queryFilter('*', from, latest);
    for (const e of evs) logEvent(e, `Khoản vay #${e.args.id}`);
    if (evs.length) loadLoans();
  },
  describeTx: (tx, name) => (name === 'P2PLending' ? { kind: 'Cho vay P2P (P2PLending)' } : null), // thẻ Tra cứu
});

addErrorHints([['collateral too low', 'tài sản thế chấp phải tối thiểu 150% số tiền vay.']]); // lý do revert → gợi ý
```

Hàm có sẵn trong lõi: `contractAddress`, `deployBlockOf`, `loadReadContract`, `queryLogs`, `runTx`, `txOptions`,
`ensureWallet`, `addLog`, `logEvent`, `showTab`, `formatEth`, `formatDuration`, `formatTime`, `byteLength`, `shortAddr`,
`addrLabel`, `isMe`, `txChip`, `hashSpan`, `detailField`, `newestFirst`, `getBlockTime`, `errorReason`, `addErrorHints`.
Thiết kế chi tiết của chức năng cho vay: [docs/P2P-THIET-KE.md](../docs/P2P-THIET-KE.md).

## Giao diện (`../dapp`) – những điều cần biết

- **Đọc dữ liệu không cần ví**: qua RPC công khai khai báo trong `NETWORKS.sepolia.readRpcs` (`../dapp/js/core.js`), thử lần lượt và tự chuyển
  nguồn khi nguồn đang dùng lỗi 3 lần liên tiếp (~45 giây):

| Nguồn | Đọc lịch sử tối đa | Gộp lệnh (batch) |
|---|---|---|
| ethereum-sepolia-rpc.publicnode.com | 45.000 block | có |
| sepolia.gateway.tenderly.co | 45.000 block | không (treo khi gộp `eth_getLogs` + `eth_call`) |
| 0xrpc.io/sep | 9.000 block | không |

  Thêm nguồn mới: kiểm tra trên trình duyệt (CORS), giới hạn `eth_getLogs` và khả năng gộp lệnh trước.
- **Ghi dữ liệu qua MetaMask**; trước mỗi giao dịch trang kiểm tra ví đang ở đúng Sepolia, sai mạng thì không gửi.
- Lịch sử sự kiện được đọc theo từng đoạn block (RPC công khai giới hạn số block mỗi lần) và cập nhật mỗi 15 giây.

## Lỗi thường gặp

| Lỗi | Cách xử lý |
|---|---|
| `Could not connect to your Ethereum client` | Chưa mở Ganache hoặc sai cổng trong `truffle-config.js` |
| `invalid opcode` khi deploy lên Ganache | Giữ `solc 0.8.19` và `evmVersion: "paris"` như trong config |
| Deploy Sepolia báo `ran out of gas` | Thường do số dư < gas tối đa × `maxFeePerGas`; nạp thêm Sepolia ETH hoặc giảm trần phí |
| MetaMask báo `nonce too high` | MetaMask → Settings → Advanced → Clear activity tab data (hay gặp sau khi Ganache bị đặt lại) |
| Trang báo "Sai mạng" | Bấm **Chuyển sang Sepolia Testnet** trên trang hoặc chọn mạng Sepolia trong MetaMask |
| Trang vẫn hiện bản cũ sau khi push | Chưa tăng `?v=`; tạm thời nhấn Ctrl+F5 |
| `localhost refused to connect` khi thử trên máy | Cửa sổ `chay-dapp.bat` đã đóng; bấm đúp lại và giữ cửa sổ mở |
| `... is not defined` khi gõ lệnh | Đang ở trong `truffle console`: chỉ gõ `compile`, `migrate --reset`, `test`; gõ `.exit` để thoát |
