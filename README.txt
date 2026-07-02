# Hệ thống điều khiển TV Samsung từ xa

## Cấu trúc dự án
```
tv-remote-control/
├── server/          # Server Node.js + Socket.io (relay trung gian)
│   ├── server.js
│   └── package.json
├── tv-app/          # Ứng dụng chạy trên TV Samsung (Tizen)
│   ├── index.html
│   ├── main.js
│   └── config.xml
└── remote/          # Giao diện điều khiển trên điện thoại (test bằng trình duyệt)
    └── remote.html
```

## Bước 1: Chạy thử Server
```bash
cd server
npm install
node server.js
```
Server chạy tại `http://localhost:3000`. Để điện thoại (đang ở công ty, mạng 4G)
và TV (ở nhà, mạng WiFi) kết nối được với nhau, **server phải có địa chỉ public**
(không phải localhost). Bạn có 2 lựa chọn:

1. **Deploy lên dịch vụ cloud miễn phí/rẻ**: Render.com, Railway.app, Fly.io —
   chỉ cần push code lên, họ tự cấp domain HTTPS công khai. Đây là cách khuyên dùng,
   đơn giản và ổn định nhất cho use-case gia đình.
2. **Tự host tại nhà** (VPS hoặc chính máy tính ở nhà + port forwarding) — phức tạp
   hơn, cần domain + SSL, không khuyến khích nếu bạn không quen quản trị mạng.

Sau khi có domain thật (vd: `https://tv-remote.onrender.com`), sửa lại:
- Trong `tv-app/main.js`: `const SERVER_URL = "https://tv-remote.onrender.com";`
- Trong `remote/remote.html`: `const SERVER_URL = "https://tv-remote.onrender.com";`

## Bước 2: Cấu hình và build app Tizen cho TV

### 2.1. Cài đặt công cụ
- Cài **Tizen Studio** (có sẵn TV Extension) trên máy tính.
- Trong TV, bật **Developer Mode**: Apps > gõ `12345` trên remote > bật Developer Mode
  > nhập IP máy tính > khởi động lại TV.

### 2.2. Tạo Certificate (bắt buộc để deploy lên TV thật)
Tizen Studio > Certificate Manager > tạo **Samsung Certificate**:
- Cần đăng nhập Samsung Account.
- Chọn loại **TV** làm target device.
- Certificate Manager sẽ sinh ra **Package ID** (chuỗi 10 ký tự, vd: `AbCdEfGhIj`).
  Bạn phải điền chính xác chuỗi này vào `config.xml`:
  ```xml
  <tizen:application id="AbCdEfGhIj.TVRemoteReceiver" package="AbCdEfGhIj" .../>
  ```

### 2.3. Import project và cấu hình quyền (Privileges)
Trong Tizen Studio, mở project (import thư mục `tv-app/`), sau đó:
- Vào tab **config.xml** (giao diện đồ họa) > **Feature and Privileges** > tick chọn:
  - `http://tizen.org/privilege/internet`
  - `http://tizen.org/privilege/appmanager.launch`
  - `http://developer.samsung.com/privilege/tvaudiocontrol`
  - `http://tizen.org/privilege/systeminfo` (nếu dùng)
- Vào tab **config.xml > Setting**, bật:
  - `Background support = Enable` (chạy ngầm giữ kết nối)
  - `Hardware key event = Enable` (để xử lý nút Back)

(File `config.xml` mẫu mình đã viết sẵn phần này, bạn chỉ cần copy các giá trị
Package ID thật vào và import qua Tizen Studio để nó tự nhận diện.)

### 2.4. Build và cài lên TV
- Project > Build Signed Package.
- Device Manager trong Tizen Studio > kết nối TV qua IP (TV phải cùng mạng LAN
  lúc cài đặt ban đầu, sau đó chạy độc lập qua Internet).
- Run As > Tizen Web Application để cài và chạy thử.

**Về vấn đề "TV hiện offline trong dropdown device"** mà bạn gặp trước đó: thường do
Developer Mode bị tắt sau khi TV riêng khởi động lại, hoặc IP máy tính đã đổi
(TV lưu IP cũ). Cách khắc phục: vào lại menu Developer Mode trên TV, xóa và nhập lại
IP máy tính hiện tại, khởi động lại TV, rồi mở lại Device Manager trong Tizen Studio
và bấm "Refresh".

## Bước 3: Test remote trên điện thoại
Mở `remote/remote.html` trực tiếp trong trình duyệt điện thoại (hoặc host tạm qua
GitHub Pages / Netlify để test đúng qua 4G). Nhập TV_ID hiển thị trên màn hình TV,
bấm Kết nối, rồi thử các nút.

## Ghi chú quan trọng về giới hạn thực tế
- **App cần đang chạy trên TV** để nhận lệnh (không phải TV đang tắt hẳn). Nếu muốn
  bật TV từ xa, cần dùng thêm tính năng riêng: Wake-on-LAN (nếu TV hỗ trợ) hoặc
  API "Remote Power On" của Samsung SmartThings (khác với Tizen Web App thông thường).
- Nếu người lớn tuổi đang ở **trong một app khác** (không phải app Remote Receiver
  này), nền tảng Tizen sẽ giới hạn khả năng "ép" chuyển app từ xa của app bên thứ ba —
  đây là giới hạn bảo mật của Samsung, không phải do code viết thiếu. Với các dòng
  TV đời mới, cách ổn định để làm việc này ở mức hệ thống là qua chuẩn Samsung
  SmartThings/Smart View chính thức, thay vì app Tizen Web tự viết.
- Nên đổi TV_ID đủ dài/ngẫu nhiên và cân nhắc thêm bước xác thực (mã PIN, hoặc lưu
  danh sách TV_ID hợp lệ trong server) trước khi đưa vào dùng thật lâu dài, để
  tránh người lạ đoán được TV_ID và điều khiển nhầm TV nhà bạn.
