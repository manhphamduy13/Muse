# BẢN ĐẶC TẢ TÍNH NĂNG SẢN PHẨM: NOTION WORKSPACE

**Tóm tắt chung:** Notion là một không gian làm việc "Tất cả trong một" (All-in-one workspace), tích hợp ghi chú, quản lý dự án, cơ sở dữ liệu quan hệ, wiki nhóm, tự động hóa, trí tuệ nhân tạo (AI) và xuất bản web.

---

## 1. SPEC CỐT LÕI: HỆ THỐNG TRANG & BLOCK (PAGE & BLOCK ARCHITECTURE)
*Notion hoạt động dựa trên triết lý "Mọi thứ đều là một Block". Một văn bản không phải là một chuỗi ký tự liền mạch, mà là tập hợp của các block có thể di chuyển và lồng ghép.*

### 1.1. Hệ thống Block (Block System)
*   **Mô tả:** Đơn vị dữ liệu nhỏ nhất. Mỗi block có một ID duy nhất trên cơ sở dữ liệu.
*   **Yêu cầu chức năng (Functional Requirements - FR):**
    *   **Tạo mới:** Người dùng gõ phím `/` (Slash Command) để mở menu các block, hoặc bấm nút `+` bên lề.
    *   **Block cơ bản (Basic blocks):** Text, Heading 1/2/3, Bulleted list, Numbered list, Toggle list (Dạng thả xuống), To-do list (Checkbox), Quote, Divider, Callout (Khối thông báo có icon).
    *   **Block đa phương tiện (Media blocks):** Tải lên hoặc nhúng Image, Video, Audio, File, Web Bookmark.
    *   **Block nâng cao (Advanced blocks):** Table of contents (Mục lục tự động), Math Equation (KaTeX), Code snippet (hỗ trợ highlight hàng chục ngôn ngữ), Mermaid Diagrams.
    *   **Synced Block (Khối đồng bộ):** Chỉnh sửa nội dung ở một nơi, nội dung sẽ thay đổi ở tất cả các trang chứa block này.
    *   **Chuyển đổi (Turn into):** Cho phép chọn một block và chuyển đổi định dạng (ví dụ: Text -> H1) mà không mất dữ liệu.
    *   **Kéo thả (Drag & Drop):** Hỗ trợ kéo thả (chuột hoặc cảm ứng) để thay đổi vị trí, tạo layout cột (Column layout).

### 1.2. Quản lý Trang (Pages)
*   **Mô tả:** Vùng chứa các block, có thể lồng nhau vô hạn (Trang mẹ chứa trang con).
*   **FR:**
    *   **Siêu dữ liệu (Metadata):** Cho phép tùy biến Cover image (Ảnh bìa), Icon (Emoji hoặc Icon tùy chỉnh).
    *   **Breadcrumb Navigation:** Hiển thị đường dẫn lồng nhau ở trên cùng (VD: `Workspace > Marketing > Campaign 2026`).
    *   **Khóa trang (Lock Page):** Ngăn chặn chỉnh sửa nhầm đối với các tài liệu chuẩn (Wiki/SOP).

---

## 2. SPEC CƠ SỞ DỮ LIỆU & QUẢN LÝ THÔNG TIN (RELATIONAL DATABASES)
*Hệ thống CSDL của Notion không chỉ là bảng tính, mà mỗi hàng (row) trong bảng đóng vai trò là một Trang (Page) độc lập.*

### 2.1. Cấu trúc Thuộc tính (Database Properties)
*   **Mô tả:** Các trường dữ liệu định nghĩa cho mỗi bản ghi (record).
*   **FR:** Hỗ trợ các kiểu dữ liệu:
    *   *Cơ bản:* Text, Number (định dạng tiền tệ, phần trăm, thanh tiến trình - progress bar), Select, Multi-select, Status, Date (hỗ trợ Date Range và Include Time).
    *   *Người dùng & Phương tiện:* Person (gắn thẻ thành viên), Files & Media.
    *   *Liên kết & Tự động:* URL, Email, Phone, Checkbox.
    *   *Quan hệ (Relational DB):* **Relation** (Liên kết dữ liệu từ DB này sang DB khác, hỗ trợ liên kết 2 chiều), **Rollup** (Trích xuất và tính toán dữ liệu từ Relation - VD: Đếm tổng doanh thu từ DB Đơn hàng).
    *   *Formula 2.0:* Viết hàm logic, hỗ trợ regex, array (mảng dữ liệu), và thay đổi định dạng hiển thị kết quả (Rich text styling).
    *   *Hệ thống:* Created by, Created time, Last edited by, Last edited time, ID (Tự động sinh mã ticket, VD: `TASK-123`).

### 2.2. Các Chế độ xem (Views)
*   **Mô tả:** Cho phép hiển thị một CSDL dưới nhiều góc độ giao diện khác nhau mà không làm thay đổi dữ liệu gốc.
*   **FR:**
    *   **Table View:** Bảng tính truyền thống. Cho phép tính tổng/trung bình/đếm ở cuối cột.
    *   **Board View (Kanban):** Nhóm dữ liệu theo Status, Select hoặc Person. Kéo thả thẻ (card) giữa các cột.
    *   **Timeline / Gantt View:** Hiển thị theo thanh thời gian, quản lý dependency (nhiệm vụ chặn/bị chặn).
    *   **Calendar View:** Quản lý theo lịch tháng / tuần.
    *   **Gallery View:** Hiển thị thẻ dạng lưới trực quan, preview được nội dung hoặc ảnh bên trong trang.
    *   **List View:** Danh sách rút gọn.
    *   **Feed View (Tính năng mới 2025/2026):** Giao diện cuộn dọc giống mạng xã hội, lý tưởng cho Changlog, cập nhật tin tức nội bộ công ty (Company Updates), người dùng có thể lướt và xem nội dung chi tiết ngay tại chỗ.
    *   **Filters & Sorts:** Lọc dữ liệu phức tạp (nhóm điều kiện AND/OR).

---

## 3. SPEC NOTION AI & TÁC NHÂN TỰ ĐỘNG (NOTION AI & AGENTS)
*Được tích hợp sâu vào kiến trúc để thay thế thao tác thủ công, đặc biệt cập nhật tính năng Autonomous Agents hoạt động ngầm (24/7).*

### 3.1. Notion AI Assistant (Trong trình soạn thảo)
*   **FR:**
    *   **Tạo nội dung:** Nhấn phím `Space` để gọi AI. Yêu cầu viết nháp, brainstorm, viết blog, tạo bảng.
    *   **Xử lý nội dung có sẵn:** Bôi đen văn bản để tóm tắt, sửa lỗi chính tả, dịch thuật, điều chỉnh giọng điệu (Tone: Professional, Casual...).

### 3.2. AI Database Autofill (Điền thuộc tính CSDL tự động)
*   **FR:** Thêm thuộc tính AI vào DB. Khi một trang mới được tạo hoặc có nội dung mới, AI sẽ tự động đọc nội dung trang đó và: Tóm tắt nội dung vào một cột, Trích xuất Action items, hoặc Đánh giá cảm xúc (Sentiment Analysis).

### 3.3. Notion Agents & Q&A (Cập nhật 2026)
*   **Mô tả:** Tác nhân thông minh có khả năng chủ động truy xuất và tổng hợp dữ liệu trên toàn bộ công ty.
*   **FR:**
    *   **Enterprise Search Q&A:** Người dùng hỏi "Mục tiêu quý 3 của team Marketing là gì?". AI sẽ quét toàn bộ Notion, Google Drive, Slack, Jira (được tích hợp) để trả về câu trả lời kèm trích dẫn gốc.
    *   **AI Meeting Notes (Mobile & Desktop):** AI ghi âm trực tiếp, nhận diện giọng nói, tách người nói, tự động tạo transcript, tóm tắt và tự động giao task (Action Items) vào DB dự án ngay trên ứng dụng di động.
    *   **Custom Agents:** Cho phép người dùng tạo các bot tự động chuyên biệt. VD: Tạo bot theo dõi Feedback khách hàng, cứ cuối tháng tự động tổng hợp viết thành báo cáo. Agent này hoạt động trên cả bản web và mobile.

---

## 4. SPEC TỰ ĐỘNG HÓA VÀ HÀNH ĐỘNG (AUTOMATION & LOGIC)

### 4.1. Tự động hóa Cơ sở dữ liệu (Database Automations)
*   **Mô tả:** Xây dựng luồng logic "Nếu / Thì" (If-This-Then-That) ngay trong Notion.
*   **FR:**
    *   **Triggers (Sự kiện kích hoạt):** `Page added` (Thêm trang mới) hoặc `Property edited` (Khi một thuộc tính bị thay đổi, ví dụ Status = "Done").
    *   **Actions (Hành động thực thi):** Tự động gán người phụ trách (Assignee), tạo một task/trang mới ở DB khác, gửi thông báo đến một kênh Slack, gửi email báo cáo, hoặc gọi Webhook sang các phần mềm bên ngoài (Zapier, Make).

### 4.2. Buttons (Nút tương tác)
*   **FR:**
    *   Chèn một block nút bấm vào bất kỳ đâu trên trang.
    *   Cho phép cấu hình các bước: Bước 1 (Tạo 3 task con trong DB), Bước 2 (Chèn template checklist), Bước 3 (Hiện thông báo "Đã setup thành công").

### 4.3. Notion Forms (Thu thập biểu mẫu)
*   **Mô tả:** Chuyển đổi một Database thành một Form chia sẻ ra public.
*   **FR:** Tùy biến giao diện câu hỏi, cài đặt tính năng ẩn danh/cần đăng nhập, tự động gom phản hồi của người điền đổ thẳng vào Database dưới dạng các hàng (record) mới để xử lý.

---

## 5. SPEC HỆ SINH THÁI MỞ RỘNG (NOTION ECOSYSTEM)

### 5.1. Notion Sites (Xuất bản Website)
*   **Mô tả:** Biến mọi trang Notion thành một website hoàn chỉnh với 1 click.
*   **FR:**
    *   Cho phép kết nối Custom Domain (Tên miền riêng).
    *   Cấu hình SEO (Tiêu đề, Meta description), ảnh xem trước khi share (Open Graph).
    *   Tùy biến thanh điều hướng (Navigation bar), Favicon, tích hợp Google Analytics theo dõi truy cập.
    *   **Tính năng bổ sung:** Tìm kiếm nội trang, giao diện Light/Dark mode tự động theo người dùng.

### 5.2. Notion Calendar (Quản lý Lịch)
*   **Mô tả:** Ứng dụng lịch độc lập (được phát triển từ Cron) kết nối chặt chẽ với dữ liệu Notion.
*   **FR:**
    *   Đồng bộ hóa 2 chiều: Kéo thả các tác vụ có "Date property" trong Notion Database vào khung thời gian của lịch.
    *   Quản lý sự kiện Google Calendar, tạo liên kết chia sẻ lịch họp (Booking link) với người bên ngoài.

---

## 6. SPEC CỘNG TÁC VÀ QUẢN LÝ NHÓM (COLLABORATION & TEAM MANAGEMENT)

### 6.1. Thời gian thực và Giao tiếp (Real-time Collaboration)
*   **FR:**
    *   Đa người dùng chỉnh sửa (Multi-player editing), hiển thị con trỏ (cursor) và avatar của những người đang xem/sửa block cùng lúc.
    *   **Bình luận (Comments):** Comment trên một cụm từ, comment trên block, comment toàn trang. Có chức năng Resolve (Đã giải quyết).
    *   **Nhắc đến (Mentions):** Dùng `@` để tag một đồng nghiệp (gửi Notification), `@` để chèn ngày (VD: `@today`, `@next friday` tự động nhắc hẹn), `@` để link tới một trang khác.

### 6.2. Teamspaces (Không gian Nhóm)
*   **Mô tả:** Các khu vực làm việc biệt lập dành cho các phòng ban (HR, IT, Marketing).
*   **FR:**
    *   Thiết lập trạng thái: Open (Ai cũng vào được), Closed (Thấy tên nhưng phải xin quyền), Private (Hoàn toàn ẩn).
    *   Thiết lập trang Mặc định (Default pages) cho những ai tham gia Teamspace.

### 6.3. Quản lý Tri thức chuẩn (Verified Pages)
*   **FR:** Dành cho Wiki nội bộ. Quản trị viên đánh dấu một trang là "Verified" (Đã xác minh độ chính xác). Khi người dùng tìm kiếm, thuật toán hoặc AI Agents sẽ ưu tiên lấy thông tin từ các trang Verified này để tránh thông tin lỗi thời.

---

## 7. SPEC BẢO MẬT & QUẢN TRỊ DOANH NGHIỆP (SECURITY & ENTERPRISE ADMIN)
*Notion đáp ứng tiêu chuẩn khắt khe cho các tổ chức quy mô lớn.*

### 7.1. Phân quyền truy cập (Access Control Matrix)
*   **Cấp độ phân quyền (từ cao xuống thấp):** Workspace (Toàn bộ) -> Teamspace -> Page -> Database Property (Có thể khóa không cho người dùng xem/sửa một cột cụ thể trong bảng).
*   **Các mức quyền (Permissions):** Full Access (Sửa nội dung + Chia sẻ quyền), Can Edit, Can Comment, Can View.
*   **Quản trị viên linh hoạt (Admin Roles):**
    *   *Sẵn có (Ready-made):* Compliance Admin (Giám sát pháp lý), People Admin (Quản lý nhân sự), IT Admin (Bảo mật/Tích hợp), Analytics Viewer, Billing Admin.
    *   *Tùy chỉnh (Custom Roles):* Cho phép Workspace Owner thiết lập từng quyền vi mô cho từng người.

### 7.2. Bảo mật nâng cao & SCIM (Advanced Security)
*   **FR:**
    *   **SSO & SCIM:** Tích hợp với Okta, Microsoft Entra ID (Azure), Google Workspace để tự động cấp phép và thu hồi tài khoản khi nhân sự vào/nghỉ việc.
    *   **Audit Log (Nhật ký truy xuất):** Ghi lại mọi hành động xuất dữ liệu, sửa đổi quyền, cấp quyền truy cập công khai (Public share) để phục vụ kiểm toán bảo mật.
    *   **Chống rò rỉ dữ liệu:** Nút tắt khả năng "Export" trang, chặn khả năng di chuyển trang sang Workspace khác, chặn việc bật chia sẻ trang ra Web.

---

## 8. YÊU CẦU PHI CHỨC NĂNG (NON-FUNCTIONAL REQUIREMENTS - NFR)

*   **Hiệu suất (Performance):** Lazy-loading cho Database lớn; kiến trúc Data Lake và hệ thống render cây dữ liệu (Tree traversal) được tối ưu hóa để tải nhanh các view phức tạp. Tốc độ tìm kiếm (Enterprise search) phải dưới 1 giây.
*   **Đa nền tảng (Cross-platform):** Hoạt động mượt mà trên Trình duyệt Web, Ứng dụng Desktop (Windows, macOS) và Ứng dụng Di động (iOS, Android) với độ trễ đồng bộ (Sync delay) tiệm cận 0 qua công nghệ WebSocket.
*   **Khả năng offline (Offline Capability):** Trình duyệt/App tự động lưu Cache (bộ nhớ đệm). Người dùng có thể tiếp tục xem và sửa (Draft) các trang đã tải khi mất mạng, tự động đồng bộ (Push) lên máy chủ ngay khi có kết nối mạng lại.
*   **API & Tích hợp (Integrations):** Hệ thống RESTful API cho phép các nhà phát triển tạo tích hợp (Integrations) nội bộ. Hỗ trợ hàng ngàn kết nối qua các nền tảng tự động hoá, nhúng trực tiếp Figma, GitHub, Jira với khả năng Link Preview ngay trên trang Notion.