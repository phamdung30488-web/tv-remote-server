/**
 * SERVER TRUNG GIAN - TV REMOTE CONTROL
 * ----------------------------------------------------
 * Vai trò: relay (chuyển tiếp) tín hiệu real-time giữa
 * "Điện thoại" (người điều khiển) và "TV Samsung" (thiết bị nhận lệnh)
 * thông qua cơ chế Room của Socket.io.
 *
 * Mỗi TV có 1 TV_ID duy nhất (giống như 1 "kênh" riêng).
 * - TV join vào room có tên = TV_ID, với role = "tv"
 * - Điện thoại join vào CÙNG room đó, với role = "phone"
 * - Khi điện thoại gửi lệnh -> server chỉ forward cho TV trong room đó
 * - Khi TV gửi trạng thái -> server forward ngược lại cho điện thoại
 *
 * LƯU Ý BẢO MẬT:
 * - TV_ID nên là 1 chuỗi ngẫu nhiên đủ dài (vd: UUID), không nên đặt
 *   dễ đoán như "tv1", "home" vì bất kỳ ai biết TV_ID đều điều khiển được TV.
 * - Ở mức production, nên thêm xác thực (JWT / mã PIN ghép nối) trước khi
 *   cho phép join room "tv" hoặc "phone". Bản demo này để đơn giản nên bỏ qua.
 */

const express = require("express");
const http = require("http");
const cors = require("cors");
const { Server } = require("socket.io");

const app = express();
app.use(cors());
app.use(express.json());

const server = http.createServer(app);

// Cho phép mọi origin kết nối (demo). Khi lên production nên giới hạn origin cụ thể.
const io = new Server(server, {
  cors: {
    origin: "*",
    methods: ["GET", "POST"],
  },
});

// Lưu trạng thái tạm thời: TV nào đang online (chỉ để hiển thị cho điện thoại biết)
// Key: tvId, Value: { socketId, connectedAt }
const onlineTVs = new Map();

app.get("/", (req, res) => {
  res.send("TV Remote Control Server đang chạy. Trạng thái: OK");
});

// API kiểm tra nhanh TV có đang online không (điện thoại có thể gọi trước khi mở remote)
app.get("/api/tv-status/:tvId", (req, res) => {
  const tvId = req.params.tvId;
  const isOnline = onlineTVs.has(tvId);
  res.json({ tvId, online: isOnline });
});

io.on("connection", (socket) => {
  console.log(`[+] Client kết nối: ${socket.id}`);

  /**
   * Sự kiện "join-room"
   * payload: { tvId: string, role: "tv" | "phone" }
   */
  socket.on("join-room", ({ tvId, role }) => {
    if (!tvId || !role) {
      socket.emit("error-message", "Thiếu tvId hoặc role khi join room");
      return;
    }

    socket.join(tvId);
    socket.data.tvId = tvId;
    socket.data.role = role;

    console.log(`[JOIN] socket=${socket.id} role=${role} room=${tvId}`);

    if (role === "tv") {
      onlineTVs.set(tvId, { socketId: socket.id, connectedAt: Date.now() });
      // Báo cho tất cả điện thoại trong room biết TV đã online
      socket.to(tvId).emit("tv-status", { online: true });
    }

    if (role === "phone") {
      // Báo ngay cho điện thoại vừa join biết TV hiện có online hay không
      const isOnline = onlineTVs.has(tvId);
      socket.emit("tv-status", { online: isOnline });
    }
  });

  /**
   * Sự kiện "command" - điện thoại gửi lệnh điều khiển
   * payload: { tvId, action, payload }
   * action ví dụ: "launch-youtube" | "volume-up" | "volume-down" | "mute" | "go-home"
   */
  socket.on("command", ({ tvId, action, payload }) => {
    if (socket.data.role !== "phone") {
      // Chỉ điện thoại mới được phép gửi lệnh, tránh giả mạo
      return;
    }
    console.log(`[COMMAND] room=${tvId} action=${action}`, payload || "");

    // Forward lệnh này tới TV trong room (không gửi lại cho chính điện thoại)
    socket.to(tvId).emit("remote-command", { action, payload });
  });

  /**
   * Sự kiện "tv-ack" - TV gửi trạng thái xác nhận đã thực thi lệnh
   * (để điện thoại hiển thị "Đã thực hiện!")
   */
  socket.on("tv-ack", ({ tvId, action, success, message }) => {
    socket.to(tvId).emit("command-result", { action, success, message });
  });

  socket.on("disconnect", () => {
    console.log(`[-] Client ngắt kết nối: ${socket.id}`);
    const { tvId, role } = socket.data;
    if (role === "tv" && tvId) {
      onlineTVs.delete(tvId);
      socket.to(tvId).emit("tv-status", { online: false });
    }
  });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
  console.log(`Server đang chạy tại cổng ${PORT}`);
});
