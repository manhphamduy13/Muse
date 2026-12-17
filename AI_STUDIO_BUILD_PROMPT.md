# Prompt cho Google AI Studio — dựng lại website Muse

Copy toàn bộ nội dung bên dưới vào chế độ Build của Google AI Studio. Trước khi chạy, đính kèm hai ảnh gốc `website/public/icon.png` và `website/public/cover.png` nếu giao diện cho phép tải asset lên.

---

Bạn là một senior full-stack engineer kiêm product designer. Hãy tạo một ứng dụng web hoàn chỉnh, chạy được ngay, tái hiện thật sát website giới thiệu và phân phối ứng dụng desktop **Muse** theo đặc tả dưới đây. Không chỉ tạo mockup hoặc mô tả; hãy sinh đầy đủ source code, các route, dữ liệu mẫu, trạng thái loading/error/empty, responsive layout và chức năng quản trị.

## 1. Mục tiêu sản phẩm

Muse là ứng dụng workspace local-first cho Windows, dùng để ghi chú, quản lý database, làm việc với AI và tùy chọn đồng bộ Google Drive. Website có hai phần:

1. Public landing page tại `/` để giới thiệu sản phẩm, hiển thị development updates và tải bản cài đặt.
2. Admin dashboard tại `/admin` để sửa nội dung trang chủ, quản lý bài viết và quản lý các bản phát hành.

Giao diện phải mang cảm giác premium, tối giản, yên tĩnh, giống một trang sản phẩm desktop cao cấp. Không dùng template SaaS chung chung, không thêm pricing, testimonial, logo wall, newsletter hoặc section ngoài đặc tả.

## 2. Tech stack và quy tắc code

- Dùng React + TypeScript + Vite.
- Dùng CSS thuần hoặc CSS Modules; không phụ thuộc vào component library nặng.
- Có cấu trúc component rõ ràng, tái sử dụng được, type-safe và dễ thay backend.
- Dùng semantic HTML, keyboard navigation, focus state và ARIA hợp lý.
- Không dùng ảnh stock. Dùng đúng asset logo và screenshot đã được cung cấp. Nếu asset chưa được upload, tạo placeholder đúng tỷ lệ và ghi rõ tên file cần thay: `/assets/icon.png`, `/assets/cover.png`.
- Không dùng emoji thay icon giao diện. Dùng icon SVG nét mảnh đồng nhất (Lucide hoặc SVG nội tuyến).
- Không để nút giả: mọi navigation, tab, form, CRUD và download state đều phải hoạt động.
- Không để lỗi encoding. Phải hiển thị đúng các ký tự `—`, `·`, `↔`, `✦`, `…`.
- Nội dung public mặc định bằng tiếng Anh đúng như đặc tả. Code và tên biến bằng tiếng Anh.

Nếu môi trường AI Studio hỗ trợ Firebase thì dùng Firebase Authentication, Firestore và Cloud Storage. Nếu chưa có cấu hình Firebase, ứng dụng vẫn phải chạy được ở demo mode bằng một repository/service adapter dùng `localStorage`, với seed data mặc định. Tách data access khỏi UI để sau này đổi adapter không cần sửa component.

## 3. Design system bắt buộc

### Màu sắc

- Background toàn trang: `#f7f6f2`.
- Màu chữ chính: `#15151c`.
- Màu chữ phụ: `#686977`.
- Accent mặc định: `#7c5cff`, lấy động từ settings.
- Card sáng: `#ffffff`.
- Section download tối: `#16161e`.
- Dark feature card: `#181820`.
- Border: `rgba(22, 22, 30, 0.12)`.

### Typography và hình khối

- Font stack: `Inter, "Segoe UI", system-ui, sans-serif`.
- Heading có letter-spacing âm rõ, đậm, hiện đại.
- H1 desktop dùng `clamp(48px, 6vw, 82px)`, line-height khoảng `0.96`, letter-spacing khoảng `-0.065em`.
- H2 section dùng `clamp(38px, 5vw, 68px)`.
- Card radius 20–24px; hero preview radius 30px; button radius 12px.
- Container tối đa 1180px, lề hai bên 20px desktop và 12px mobile.
- Shadow mềm, đặc biệt hero preview: cảm giác cửa sổ app nổi trên nền giấy.
- Animation reveal tinh tế: opacity 0 + translateY(14px) sang trạng thái thường trong khoảng 650ms. Tôn trọng `prefers-reduced-motion`.

## 4. Public landing page `/`

### Header

- Cao 76px, logo trái gồm icon vuông bo góc 34px và chữ `Muse` đậm.
- Navigation giữa: `Features`, `Updates`, `Download`; smooth-scroll đúng section.
- Phải có nút pill `Download Muse` bên phải.
- Trên màn hình nhỏ hơn 850px ẩn navigation giữa; nhỏ hơn 520px ẩn nút download bên phải.

### Hero

- Layout desktop 2 cột, tỷ lệ gần `0.88fr / 1.12fr`, gap 64px, min-height khoảng 690px.
- Cột trái:
  - Eyebrow uppercase màu accent: `LOCAL-FIRST DESKTOP WORKSPACE`.
  - H1: `A calmer place for notes, databases, and AI.`
  - Mô tả: `Muse keeps your workspace fast and focused, with local storage, portable backups, and optional Google Drive sync.`
  - Hai CTA: `Download for Windows` (primary) và `Explore features` (outline).
  - Trust row có chấm xanh: `Local storage`, `Portable workspace`, `No account required`.
- Cột phải là app preview:
  - Một cửa sổ nghiêng rất nhẹ khoảng 1 độ, border sáng, shadow lớn.
  - Thanh cửa sổ cao 44px với ba chấm đỏ/vàng/xanh và chữ Muse ở giữa.
  - Ảnh `/assets/cover.png`, aspect ratio khoảng 1.25, object-fit cover.
  - Floating glass card góc dưới phải: `✦ Muse AI` và `Ready beside your notes`.
- Mobile chuyển thành một cột, chữ trước và preview sau.

### Manifesto

- Có border-top mảnh và khoảng trắng lớn.
- Dòng nhỏ: `Not another browser tab.`
- Heading lớn: `A dedicated space for work that deserves depth.`

### Feature grid

Tạo grid 2 cột desktop, gap 16px; mobile 1 cột. Có đúng bốn card:

1. Card rộng chiếm 2 cột, số `01`, tiêu đề `Write and organize without losing focus`, mô tả `A flexible editor, nested pages, and multiple database views in one workspace.` Bên phải là mock editor màu xám nhạt với title `Product brief`, một đoạn text và ba fake text lines.
2. Card nửa chiều rộng, số `02`, title `Local-first`, mô tả về dữ liệu trên thiết bị và offline. Góc dưới có metric lớn `SQLite` cùng caption `local data storage`.
3. Card tối, số `03`, title `AI when you need it`, mô tả `Ask, summarize, and continue writing beside the document you are working on.` Góc dưới phải có orb gradient tím phát sáng với ký hiệu `✦`.
4. Card rộng chiếm 2 cột, nền gradient tím rất nhạt, số `04`, title `Take your workspace anywhere`, mô tả về portable files và Google Drive. Bên phải có flow gồm ba hộp `Device ↔ Drive ↔ Workspace`.

### Development updates

- Section id `updates`, eyebrow `DEVELOPMENT LOG`, H2 `Latest updates`.
- Desktop hiển thị grid 3 cột, mobile 1 cột.
- Mỗi post card hiển thị ngày, title, summary. Nếu có body, dùng disclosure `Read more` để mở nội dung.
- Chỉ hiện post có `published = true` ở public page, mới nhất trước.
- Có empty state `No updates yet.` và skeleton khi loading.
- Escape/sanitize toàn bộ nội dung người dùng; không render raw HTML.

### Download section

- Nền `#16161e`, chữ trắng, padding dọc khoảng 110px.
- Eyebrow `CHOOSE HOW YOU RUN IT`, H2 `Download Muse for Windows`, mô tả `Only official installer and Portable builds are distributed here.`
- Hai card song song desktop, xếp dọc mobile:
  - `Windows Setup` / `Installer`: mô tả tích hợp Windows, shortcuts và version upgrades.
  - `Windows Portable` / `Portable build`: mô tả giải nén và chạy trực tiếp, phù hợp USB hoặc nhiều máy.
- Khi chưa có release, CTA disabled ghi `No release available`.
- Khi có release, hiển thị version, dung lượng dễ đọc, nút download và toàn bộ SHA-256.
- Setup chỉ nhận `.exe`; Portable nhận `.zip` hoặc `.exe`.
- Cuối section có note: `Windows 10/11 64-bit · Verify the displayed SHA-256 before installing.`

### Footer

- Cao khoảng 120px. Logo Muse bên trái, text `Local-first knowledge workspace.` ở giữa/trái, link `Support` bên phải.
- Ẩn link Support nếu email chưa được cấu hình.

## 5. Admin dashboard `/admin`

### Authentication

- Khi chưa đăng nhập, hiển thị login card giữa trang với logo `Muse Admin`, heading `Manage the download site`, mô tả và một password field.
- Demo mode dùng password `change-me-now`. Ghi thông tin demo nhỏ bên dưới form, nhưng thiết kế service sao cho production có thể dùng Firebase Auth.
- Session phải tồn tại khi refresh và có Sign out.
- Route/admin action không được chỉ “ẩn bằng CSS”; service layer phải kiểm tra authenticated state.

### Dashboard shell

- Background `#efeff4`, content max-width 1080px.
- Header: eyebrow `MUSE CONTROL ROOM`, H1 `Website administration`, nút `View public site`, nút `Sign out`.
- Ba tab hoạt động: `Content`, `Posts`, `Releases`.

### Tab Content

- Form sửa: Product name, Eyebrow text, Main headline, Description, Accent color, Support email.
- Validate required fields, max length và email/color hợp lệ.
- Save xong public page cập nhật ngay. Có trạng thái saving, success và error.

### Tab Posts

- Danh sách post hiển thị title, summary, badge Published/Draft, nút Edit và Delete.
- Nút `New post` mở form gồm Title, Summary, Content, checkbox Publish this post.
- Hỗ trợ create, edit, delete; delete phải có confirmation dialog; cancel không làm mất dữ liệu đang lưu nếu chưa xác nhận.
- Giới hạn: title 180, summary 600, body 50,000 ký tự.

### Tab Releases

- Hai upload card: Setup và Portable.
- Mỗi card có version, file picker, upload button, progress bar, success/error state.
- Validate extension, file không rỗng, version tối đa 40 ký tự, size tối đa 512 MB.
- Sau upload, tính SHA-256 bằng Web Crypto API trong demo mode, lưu metadata: channel, version, originalFileName, size, sha256, updatedAt.
- Trong Firebase mode upload file lên Cloud Storage; trong demo mode lưu metadata và Object URL/IndexedDB nếu khả thi. Nếu browser không thể bền vững lưu file lớn, hiển thị rõ đây là giới hạn demo thay vì giả upload thành công.
- Hiển thị danh sách current releases bên dưới.

## 6. Data model

Tạo type/interface tương đương:

```ts
type SiteSettings = {
  name: string;
  eyebrow: string;
  headline: string;
  description: string;
  primaryColor: string;
  supportEmail: string;
};

type Post = {
  id: string;
  title: string;
  summary: string;
  body: string;
  published: boolean;
  createdAt: number;
};

type Release = {
  channel: "setup" | "portable";
  version: string;
  originalFileName: string;
  size: number;
  sha256: string;
  updatedAt: number;
  downloadUrl?: string;
};
```

Tạo seed settings đúng nội dung trong đặc tả. Không cần seed post hay release; phải thể hiện empty state đẹp.

## 7. Component architecture gợi ý

Tách tối thiểu các component/module sau: `AppRouter`, `PublicSite`, `Header`, `Hero`, `Manifesto`, `FeatureGrid`, `UpdatesSection`, `DownloadSection`, `Footer`, `AdminLogin`, `AdminDashboard`, `ContentEditor`, `PostManager`, `ReleaseManager`, `ConfirmDialog`, `Toast`, `data/repository`, `data/localRepository`, và adapter Firebase tùy chọn.

Tạo CSS variables cho toàn bộ design tokens, đặc biệt `--accent`, và cập nhật màu accent theo settings mà không reload trang.

## 8. Responsive và accessibility

- Breakpoint chính 850px và 520px.
- Không có horizontal overflow từ 320px trở lên.
- Tap target tối thiểu 44px.
- Contrast đủ đọc; focus-visible rõ ràng.
- Dialog phải trap focus, đóng bằng Escape và trả focus về trigger.
- Form field luôn có label; error gắn với field qua `aria-describedby`.
- Thêm skip link tới main content.

## 9. Tiêu chí hoàn thành

Trước khi kết thúc, tự kiểm tra và sửa cho đến khi đạt tất cả điều kiện:

- App khởi động không lỗi và không có TypeScript error.
- `/` và `/admin` hoạt động khi truy cập trực tiếp hoặc refresh.
- Public page sát thiết kế, đúng nội dung, đúng thứ tự section và đúng hai asset.
- Mobile 375px, tablet 768px và desktop 1440px đều không vỡ layout.
- CRUD post hoạt động; draft không xuất hiện ngoài public page.
- Settings thay đổi được và cập nhật public page.
- Release validation, progress, metadata, SHA-256 và empty state hoạt động đúng theo adapter hiện tại.
- Loading, success, error, empty và unauthenticated states đều có UI.
- Không có link/nút chết, placeholder lorem ipsum, asset từ internet hoặc section tự ý thêm.
- README ghi rõ cách chạy, build, thay assets, cấu hình Firebase và password demo.

Hãy bắt đầu bằng cách tạo toàn bộ ứng dụng. Sau khi sinh code, hãy chạy kiểm tra build/typecheck, tự sửa lỗi và chỉ kết thúc khi project có thể chạy được.

---

## Plan triển khai nếu AI Studio muốn làm theo từng giai đoạn

1. Dựng design tokens, router và public landing page tĩnh sát giao diện.
2. Tách component, hoàn thiện responsive/accessibility và dùng đúng hai asset.
3. Tạo repository interface, local demo adapter và seed settings.
4. Nối Updates, Settings và Releases vào data layer.
5. Dựng `/admin`, auth demo, CRUD settings/posts/releases.
6. Thêm Firebase adapter tùy chọn, upload Storage và security rules.
7. Test ba viewport, direct-route refresh, validation, empty/error/loading states.
8. Chạy typecheck/build và hoàn thiện README.
