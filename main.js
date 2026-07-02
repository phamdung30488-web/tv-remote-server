/**
 * MAIN.JS - ỨNG DỤNG NHẬN LỆNH TRÊN TV SAMSUNG (TIZEN)
 * ----------------------------------------------------
 * File này chạy trên TV. Nhiệm vụ:
 * 1. Xác định TV_ID (mã định danh riêng cho chiếc TV này)
 * 2. Kết nối Socket.io tới server, join room theo TV_ID với role = "tv"
 * 3. Lắng nghe sự kiện "remote-command" và gọi Tizen API tương ứng
 *
 * ĐỔI SERVER_URL BÊN DƯỚI thành địa chỉ server thật của bạn (đã deploy public,
 * ví dụ Render/Railway, hoặc VPS có domain/IP tĩnh) trước khi build app.
 */

// ====== CẤU HÌNH ======
const SERVER_URL = "https://your-server-domain.com"; // TODO: đổi thành domain server thật

// TV_ID: nên cố định (lưu vào localStorage) để mỗi lần mở app không đổi ID
// -> điện thoại chỉ cần cấu hình 1 lần là dùng mãi.
function getOrCreateTvId() {
  const STORAGE_KEY = "tv_remote_id";
  let tvId = localStorage.getItem(STORAGE_KEY);
  if (!tvId) {
    // Tạo 1 chuỗi ngẫu nhiên làm mã ghép nối giữa TV và điện thoại
    tvId = "tv-" + Math.random().toString(36).substring(2, 10);
    localStorage.setItem(STORAGE_KEY, tvId);
  }
  return tvId;
}

const TV_ID = getOrCreateTvId();
document.getElementById("tvId").textContent = TV_ID;

// ====== KẾT NỐI SOCKET.IO ======
const socket = io(SERVER_URL, {
  transports: ["websocket"], // ưu tiên websocket cho độ trễ thấp, ổn định trên TV
  reconnection: true,
  reconnectionDelay: 2000,
});

function log(msg) {
  const el = document.getElementById("log");
  el.textContent = msg;
  console.log("[TV-REMOTE] " + msg);
}

socket.on("connect", () => {
  document.getElementById("status-dot").classList.add("connected");
  document.getElementById("serverStatus").textContent = "Đã kết nối server ✔";
  log("Kết nối thành công. Đang chờ lệnh từ điện thoại...");

  // Join room riêng của TV này với role "tv"
  socket.emit("join-room", { tvId: TV_ID, role: "tv" });
});

socket.on("disconnect", () => {
  document.getElementById("status-dot").classList.remove("connected");
  document.getElementById("serverStatus").textContent = "Mất kết nối server, đang thử lại...";
});

// ====== LẮNG NGHE LỆNH TỪ ĐIỆN THOẠI ======
socket.on("remote-command", (data) => {
  const { action, payload } = data;
  log("Nhận lệnh: " + action);

  switch (action) {
    case "launch-youtube":
      launchYoutube(payload && payload.videoId);
      break;
    case "volume-up":
      volumeUp();
      break;
    case "volume-down":
      volumeDown();
      break;
    case "mute":
      toggleMute();
      break;
    case "go-home":
      goHome();
      break;
    default:
      log("Lệnh không xác định: " + action);
  }
});

// Gửi kết quả về lại điện thoại (để hiển thị "đã thực hiện" / báo lỗi)
function ackResult(action, success, message) {
  socket.emit("tv-ack", { tvId: TV_ID, action, success, message });
}

// ====================================================
// CÁC HÀM GỌI TIZEN API
// ====================================================

/**
 * TÍNH NĂNG 2: Mở YouTube và phát video theo ID
 * Dùng ApplicationControl với operation "VIEW" + URI video YouTube.
 * Cách này ỔN ĐỊNH HƠN việc launch trực tiếp theo appId (vì appId của
 * YouTube TV app có thể khác nhau tùy dòng máy/năm sản xuất), vì hệ thống
 * Tizen sẽ tự định tuyến URI này tới app YouTube đã cài sẵn trên TV.
 */
function launchYoutube(videoId) {
  if (!videoId) {
    log("Thiếu videoId, không thể mở YouTube");
    ackResult("launch-youtube", false, "Thiếu videoId");
    return;
  }

  try {
    const appControl = new tizen.ApplicationControl(
      "http://tizen.org/appcontrol/operation/view",
      "https://www.youtube.com/watch?v=" + videoId
    );

    tizen.application.launchAppControl(
      appControl,
      null, // id = null: để hệ thống tự tìm app phù hợp xử lý (YouTube)
      function onSuccess() {
        log("Đã mở YouTube video: " + videoId);
        ackResult("launch-youtube", true, "Đã mở video " + videoId);
      },
      function onError(err) {
        log("Lỗi mở YouTube: " + err.message);
        ackResult("launch-youtube", false, err.message);
      }
    );
  } catch (e) {
    log("Exception khi mở YouTube: " + e.message);
    ackResult("launch-youtube", false, e.message);
  }

  /**
   * CÁCH THAY THẾ (nếu bạn biết chính xác appId YouTube của dòng TV mình,
   * xem trong Tizen TV Device API / hoặc dùng lệnh liệt kê app đã cài):
   *
   * tizen.application.launch(
   *   "9Ur5IzDKqV.YouTube", // appId ví dụ, KHÔNG cố định cho mọi model
   *   function() { console.log("Mở thành công"); },
   *   function(e) { console.log("Lỗi: " + e.message); }
   * );
   */
}

/**
 * TÍNH NĂNG 3: Điều khiển âm lượng qua Tizen AudioControl API
 * Yêu cầu privilege: http://developer.samsung.com/privilege/tvaudiocontrol
 */
function volumeUp() {
  try {
    tizen.tvaudiocontrol.setVolumeUp();
    log("Tăng âm lượng");
    ackResult("volume-up", true);
  } catch (e) {
    log("Lỗi tăng âm lượng: " + e.message);
    ackResult("volume-up", false, e.message);
  }
}

function volumeDown() {
  try {
    tizen.tvaudiocontrol.setVolumeDown();
    log("Giảm âm lượng");
    ackResult("volume-down", true);
  } catch (e) {
    log("Lỗi giảm âm lượng: " + e.message);
    ackResult("volume-down", false, e.message);
  }
}

let isMuted = false;
function toggleMute() {
  try {
    isMuted = !isMuted;
    tizen.tvaudiocontrol.setMute(isMuted);
    log(isMuted ? "Đã tắt tiếng" : "Đã bật tiếng lại");
    ackResult("mute", true, isMuted ? "muted" : "unmuted");
  } catch (e) {
    log("Lỗi mute: " + e.message);
    ackResult("mute", false, e.message);
  }
}

/**
 * TÍNH NĂNG 4: Nút Home khẩn cấp
 * Tizen không cho phép app "ép" TV chuyển sang app khác một cách tùy ý
 * (giới hạn bảo mật của Samsung). Cách chuẩn và được Samsung hỗ trợ để
 * đưa app hiện tại (app đang có focus) về Home là gọi exit() của chính
 * application đang chạy ở foreground - nhưng vì app CỦA CHÚNG TA chạy nền/
 * hoặc chính là app đang mở, ta dùng hide() để trả TV về màn hình Home.
 *
 * Nếu người già đang ở TRONG MỘT APP KHÁC (không phải app remote này) và bấm
 * loạn, thì về nguyên tắc Tizen KHÔNG cho phép app remote can thiệp ép thoát
 * app đó (đây là giới hạn bảo mật của nền tảng, không phải hạn chế của code).
 * Giải pháp thực tế cho tình huống đó: dùng Tizen "Smart View"/SmartThings
 * remote control chính thức của Samsung (không phải app tự viết), hoặc dùng
 * TV mô phỏng phím HOME vật lý qua các API điều khiển từ xa chính thức
 * (IP Control) nếu bạn có quyền truy cập API đó của dòng máy TV cụ thể.
 */
function goHome() {
  try {
    const currentApp = tizen.application.getCurrentApplication();
    currentApp.hide(); // đưa app hiện tại (app remote receiver) về nền -> hiện Home
    log("Đã đưa TV về Home");
    ackResult("go-home", true);
  } catch (e) {
    log("Lỗi go-home: " + e.message);
    ackResult("go-home", false, e.message);
  }
}

// ====== XỬ LÝ NÚT BACK CỦA REMOTE VẬT LÝ (không thoát app ngoài ý muốn) ======
document.addEventListener("tizenhwkey", function (e) {
  if (e.keyName === "back") {
    try {
      tizen.application.getCurrentApplication().hide();
    } catch (err) {
      console.error(err);
    }
  }
});
