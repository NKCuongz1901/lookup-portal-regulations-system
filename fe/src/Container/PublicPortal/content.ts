export const portalLinks = [
  { href: "/", label: "Trang chủ" }, { href: "/gioi-thieu", label: "Giới thiệu" },
  { href: "/danh-muc", label: "Danh mục văn bản" }, { href: "/huong-dan", label: "Hướng dẫn" },
  { href: "/lien-he", label: "Liên hệ" },
  { href: "/tra-cuu", label: "Tra cứu" },
  { href: "/bieu-mau", label: "Biểu mẫu" },
];
export const categories = [
  { id: "dao-tao", icon: "book", color: "blue", label: "Đào tạo & học vụ", tag: "HỌC TẬP", description: "Đồng hành cùng bạn trong từng học kỳ, từ đăng ký học phần đến hoàn thành chương trình.", topics: ["Quy chế đào tạo", "Đăng ký và quản lý học phần", "Kế hoạch học tập", "Tạm dừng và tiếp tục học"] },
  { id: "sinh-vien", icon: "team", color: "teal", label: "Công tác sinh viên", tag: "ĐỜI SỐNG SINH VIÊN", description: "Tìm hiểu quyền, trách nhiệm và những thông tin gắn với đời sống sinh viên tại DAU.", topics: ["Quy định về công tác sinh viên", "Đánh giá kết quả rèn luyện", "Khen thưởng và kỷ luật", "Hoạt động và hỗ trợ sinh viên"] },
  { id: "hoc-phi", icon: "wallet", color: "amber", label: "Học phí & chính sách", tag: "HỖ TRỢ NGƯỜI HỌC", description: "Định hướng các thông tin về học phí, học bổng và chính sách hỗ trợ người học.", topics: ["Thông tin học phí", "Chính sách học bổng", "Miễn, giảm học phí", "Hồ sơ hỗ trợ người học"] },
  { id: "khao-thi", icon: "certificate", color: "violet", label: "Khảo thí & tốt nghiệp", tag: "KẾT QUẢ HỌC TẬP", description: "Những nhóm thông tin cần quan tâm ở mỗi kỳ thi và trước khi hoàn thành khóa học.", topics: ["Quy định về thi và kiểm tra", "Phúc khảo kết quả học tập", "Điều kiện xét tốt nghiệp", "Văn bằng và chứng chỉ"] },
  { id: "nghien-cuu", icon: "bulb", color: "rose", label: "Nghiên cứu khoa học", tag: "SÁNG TẠO & NGHIÊN CỨU", description: "Khám phá các chủ đề về hoạt động nghiên cứu, đề tài và sáng tạo của sinh viên.", topics: ["Hoạt động nghiên cứu sinh viên", "Đăng ký và thực hiện đề tài", "Liêm chính học thuật", "Sở hữu trí tuệ"] },
  { id: "bieu-mau", icon: "file", color: "cyan", label: "Biểu mẫu & thủ tục", tag: "THỦ TỤC SINH VIÊN", description: "Làm quen với các nhóm biểu mẫu và hồ sơ thường dùng trong quá trình học tập.", topics: ["Đơn và giấy đề nghị", "Xác nhận sinh viên", "Hồ sơ học vụ", "Hướng dẫn chuẩn bị hồ sơ"] },
] as const;
export type PortalCategory = typeof categories[number];
export const faqItems = [
  { key: "forms", label: "Tôi tìm và tải biểu mẫu ở đâu?", children: "Đăng nhập rồi mở Biểu mẫu để tìm theo mã, tên hoặc mô tả. Bạn có thể lọc theo nhóm thủ tục, đơn vị, năm học, đối tượng và thẻ. Mở Chi tiết & tải file để đọc hướng dẫn, đối chiếu quy chế liên quan và tải phiên bản hiện hành. Trong chi tiết văn bản, tab Biểu mẫu liên quan dẫn đến các mẫu đã được công bố." },
  { key: "public", label: "Tôi có cần đăng nhập để xem website không?", children: "Bạn có thể xem trang chủ, giới thiệu, danh mục chủ đề, hướng dẫn và thông tin liên hệ mà không cần đăng nhập. Khi sử dụng chức năng tra cứu văn bản, bạn cần đăng nhập bằng tài khoản được cấp." },
  { key: "account", label: "Tôi sử dụng tài khoản nào để đăng nhập?", children: "Sử dụng email và mật khẩu của tài khoản đã được cấp trên cổng văn bản. Nếu chưa có tài khoản hoặc quên mật khẩu, vui lòng liên hệ cán bộ phụ trách để được hỗ trợ; không sử dụng mật khẩu của một hệ thống khác nếu chưa được hướng dẫn." },
  { key: "lookup", label: "Tôi tra cứu và tải văn bản như thế nào?", children: "Sau khi đăng nhập, mở Tra cứu, nhập tên, số / ký hiệu hoặc cụm từ trong nội dung văn bản. Bạn có thể kết hợp bộ lọc loại văn bản, đơn vị ban hành, năm học và tags rồi bấm Tìm kiếm. Kết quả có thể hiện đoạn nội dung khớp. Mở Chi tiết để xem thông tin và tải file hiện hành. Chỉ văn bản đã được công bố và đã parse mới tìm được theo nội dung." },
  { key: "source", label: "Tôi nên làm gì khi cần xác nhận một quy định?", children: "Bạn nên đối chiếu văn bản gốc, ngày ban hành và phạm vi áp dụng. Khi có điểm chưa rõ, hãy liên hệ đơn vị phụ trách để được giải đáp trước khi thực hiện thủ tục." },
];
