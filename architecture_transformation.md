# BÁO CÁO KIẾN TRÚC HỆ THỐNG: ỨNG DỤNG NOTION-CLONE (WINDOWS OS, MACOS UI)

## 1. PHÂN TÍCH TƯƠNG THÍCH PHẦN CỨNG (i5-1135G7 & Iris Xe)
Việc hiểu rõ phần cứng đang code giúp ta đưa ra quyết định kiến trúc chính xác:
*   **CPU i5-1135G7:** Là một con chip tiết kiệm điện (dòng G7), có 4 nhân vật lý và 8 luồng. Nếu dùng Electron (chạy nhiều tiến trình Node.js), máy sẽ nhanh nóng và quạt kêu to. **=> Quyết định:** Sử dụng Rust để biên dịch ra mã máy native, giảm tải tối đa cho CPU, chỉ sử dụng khoảng 1-2% CPU khi ở chế độ nghỉ (idle).
*   **GPU Intel Iris Xe:** Rất mạnh trong việc kết xuất đồ họa (render) qua DirectX. **=> Quyết định:** Tận dụng Edge WebView2 (được tăng tốc bằng phần cứng của Windows) và dùng API đồ họa của hệ điều hành để vẽ hiệu ứng kính mờ (blur) thay vì bắt CPU tính toán bằng CSS.

---

## 2. STACK CÔNG NGHỆ (TECHNOLOGY STACK)
*   **Core Backend (Logic & Database):** Rust.
*   **Application Framework:** Tauri 2.0 (nhẹ hơn Electron 10 lần, sử dụng WebView2 của Windows).
*   **Frontend (UI Layer):** Svelte hoặc SolidJS (Bỏ qua ReactJS vì Virtual DOM gây tốn CPU, Svelte biên dịch thẳng ra DOM thật giúp kéo/thả block mượt mà hơn).
*   **Trình soạn thảo Block (Block Editor Engine):** Tiptap (dựa trên ProseMirror) hoặc Lexical.
*   **Cơ sở dữ liệu cục bộ:** SQLite (nhúng trực tiếp vào app qua thư viện `sqlx` của Rust).
*   **Đồng bộ thời gian thực:** Yjs (CRDT - thuật toán đồng bộ dữ liệu phi xung đột).

---

## 3. KIẾN TRÚC PHẦN MỀM TỔNG THỂ (SOFTWARE ARCHITECTURE)

Hệ thống được chia làm 2 tiến trình (Processes) riêng biệt giao tiếp với nhau qua IPC (Inter-Process Communication):

### 3.1. Tiến trình Giao diện (WebView2 Frontend Process)
*Đóng vai trò như "Mặt tiền", chỉ chịu trách nhiệm hiển thị giao diện và nhận thao tác người dùng.*
*   **Custom Titlebar Component:** Component HTML/CSS vẽ 3 nút đèn giao thông (Đỏ, Vàng, Xanh) ở góc trên cùng bên trái.
*   **Block Editor:** Render các khối văn bản (Heading, Text, Image). Sử dụng kỹ thuật **Virtual List (Ảo hóa danh sách)**: Nếu một trang Notion có 10,000 blocks, Frontend chỉ render 30 blocks đang hiển thị trên màn hình Iris Xe. Khi cuộn chuột, tái sử dụng DOM.
*   **State Management:** Gửi sự kiện (gõ phím, kéo thả) ngay lập tức xuống Backend qua Tauri IPC thay vì xử lý logic phức tạp ở Frontend.

### 3.2. Tiến trình Lõi (Rust Backend Process)
*Đóng vai trò "Bộ não", chạy ngầm, không làm đơ giao diện.*
*   **OS Window Manager:** Giao tiếp trực tiếp với Windows API để "độ lốt" macOS.
*   **Local DB Controller:** Nhận nội dung gõ từ Frontend, lưu ngay vào file SQLite trên ổ cứng (SSD của bạn sẽ ghi cái này trong < 1ms).
*   **Sync Engine (Thread riêng):** Một luồng ngầm sử dụng CPU i5-1135G7 để đóng gói dữ liệu và gửi lên Cloud/Server khi có mạng.
*   **Search Engine:** Tạo index tìm kiếm toàn văn bản (Full-text search) bằng thư viện `Tantivy` (Rust) - cho phép tìm kiếm trong hàng nghìn trang note chỉ trong vài mili-giây.

---

## 4. CHI TIẾT KỸ THUẬT: ĐỘ LỐT MACOS UI HIỆU NĂNG CAO

Để giao diện giống macOS 99% mà không làm quạt tản nhiệt của máy kêu to, bạn phải triển khai các kỹ thuật cấp thấp (Low-level) qua Rust:

### 4.1. Bỏ khung viền (Frameless) & Thanh tiêu đề (Titlebar)
*   **File cấu hình (`tauri.conf.json`):**
    ```json
    "windows": [
      {
        "title": "My Notion",
        "decorations": false,    // Tắt viền cửa sổ mặc định của Windows
        "transparent": true,     // Cho phép làm nền trong suốt
        "width": 1200,
        "height": 800
      }
    ]
    ```
*   **Vẽ nút macOS trên Frontend (Svelte/HTML):** Tạo một `div` cao `40px`, set thuộc tính CSS `data-tauri-drag-region` để khi dùng chuột kéo vùng này, cửa sổ sẽ di chuyển. Chèn 3 nút tròn đỏ-vàng-xanh với sự kiện `appWindow.close()`, v.v.

### 4.2. Hiệu ứng Kính mờ (Vibrancy) & Bóng đổ (Shadow) - QUAN TRỌNG
*Tuyệt đối không dùng `backdrop-filter: blur(20px)` hay `box-shadow` trong CSS vì nó sẽ ép GPU Iris Xe phải tính toán lại mỗi khung hình khi cuộn chuột.*
*   **Giải pháp:** Dùng 2 thư viện Rust để gọi API hệ thống của Windows. Card đồ họa (DWM của Windows) sẽ lo việc vẽ, Frontend sẽ hoàn toàn trong suốt.
*   **Code Rust (`src-tauri/src/main.rs`):**
    ```rust
    use tauri::Manager;
    use window_shadows::set_shadow; // Thư viện tạo bóng đổ native
    use window_vibrancy::{apply_acrylic, apply_mica}; // Thư viện tạo blur native

    fn main() {
        tauri::Builder::default()
            .setup(|app| {
                let window = app.get_window("main").unwrap();
                
                // 1. Áp dụng bóng đổ mềm (soft shadow) chuẩn macOS
                set_shadow(&window, true).expect("Unsupported platform!");

                // 2. Áp dụng hiệu ứng kính mờ (Acrylic cho Win 10, Mica cho Win 11)
                // Phù hợp làm sidebar mờ giống macOS
                #[cfg(target_os = "windows")]
                apply_acrylic(&window, Some((18, 18, 18, 125))) // RGBA (Dark mode)
                    .expect("Unsupported platform!");

                Ok(())
            })
            .run(tauri::generate_context!())
            .expect("error while running tauri application");
    }
    ```

### 4.3. Font chữ & Cảm giác gõ
*   **Typography:** Sử dụng font `Inter` (tải về nhúng trực tiếp vào app).
*   **CSS Tối ưu Render trên WebView2:**
    ```css
    :root {
        font-family: 'Inter', -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
        /* Ép WebView2 kết xuất chữ sắc nét giống macOS */
        text-rendering: optimizeLegibility;
        -webkit-font-smoothing: antialiased;
    }
    ```

---

## 5. KIẾN TRÚC CƠ SỞ DỮ LIỆU & DỮ LIỆU OFFLINE-FIRST

Hệ thống của Notion cốt lõi là lưu trữ dạng Block.

### 5.1. Sơ đồ cơ sở dữ liệu (SQLite Schema)
Sử dụng Rust `sqlx` để tạo các bảng sau trên máy tính cục bộ:

*   **Bảng `Pages`:** ID, Tiêu đề, Parent_ID (Trang mẹ), Icon, Cover.
*   **Bảng `Blocks`:**
    *   `id`: UUID (Ví dụ: `b123...`)
    *   `page_id`: Liên kết đến bảng Pages
    *   `type`: Loại block (`text`, `h1`, `image`, `todo`)
    *   `content`: Nội dung dạng JSON (Lưu text, thuộc tính in đậm, in nghiêng)
    *   `order_index`: Số thực để sắp xếp thứ tự block trên trang.
    *   `parent_block_id`: (Để lồng block con vào block mẹ, ví dụ toggle list).

### 5.2. Luồng xử lý khi người dùng gõ (Data Flow)
1.  Người dùng gõ một chữ vào app. Frontend (Svelte) cập nhật UI trong `< 1ms`.
2.  Frontend gửi tín hiệu qua IPC cho Rust Backend: `UPDATE_BLOCK (id, new_content)`.
3.  Rust sử dụng kết nối SQLite để lưu vào file `.db` trên ổ cứng `(Thời gian: < 2ms)`.
4.  Cùng lúc, dữ liệu này được đưa vào thư viện **Yjs (CRDT)**. Yjs sẽ tạo ra một bản ghi thay đổi nhỏ (delta patch).
5.  Luồng mạng (Network Thread) của Rust sẽ kiểm tra xem máy có mạng không, nếu có, gửi delta patch lên server qua WebSocket để đồng bộ với các thiết bị khác.

---

## 6. LỘ TRÌNH THỰC THI CHO BẠN (IMPLEMENTATION PLAN)

Vì bạn đang code trên cấu hình Core i5, đây là các bước để bắt đầu dự án mà không bị ngợp:

*   **Bước 1: Cài đặt môi trường.**
    *   Cài đặt Node.js và Rust toolchain.
    *   Tạo project với lệnh: `npm create tauri-app@latest` (Chọn TypeScript + Svelte).
*   **Bước 2: Xây dựng bộ khung macOS (Shell).**
    *   Vào `tauri.conf.json` tắt viền cửa sổ.
    *   Cài 2 thư viện `window-shadows` và `window-vibrancy` vào `Cargo.toml`.
    *   Code file HTML đầu tiên có 3 nút Xanh/Đỏ/Vàng và thanh Sidebar có hiệu ứng kính mờ.
*   **Bước 3: Tích hợp Block Editor.**
    *   Cài đặt thư viện `Tiptap` vào Svelte.
    *   Thiết lập Tiptap không hiển thị menu định dạng cố định, mà dùng `Slash Menu` (ấn nút `/` hiện popup chọn block).
*   **Bước 4: Lưu trữ cục bộ với Rust.**
    *   Thêm `rusqlite` hoặc `sqlx` vào Rust backend.
    *   Viết hàm để Svelte gọi Rust mỗi khi tạo trang mới hoặc sửa nội dung.

**Tóm tắt:** Với kiến trúc này, Ứng dụng của bạn khi khởi chạy trên máy **i5-1135G7** sẽ chỉ tốn khoảng **30-50MB RAM**, khởi động trong khoảng **0.5 giây**, giao diện bóng bẩy y hệt macOS và đồ họa (blur/shadow) được gánh hoàn toàn bởi card **Iris Xe**, để lại toàn bộ sức mạnh CPU cho việc xử lý logic và tính toán dữ liệu của trình soạn thảo.