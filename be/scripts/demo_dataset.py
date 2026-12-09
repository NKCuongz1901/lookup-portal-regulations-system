"""Fictional, explicitly labelled content for a reproducible video demonstration."""
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "outputs" / "video-demo-2026"
NOTICE = "DỮ LIỆU DEMO - Không phải văn bản chính thức của nhà trường."

DOCS = [
    dict(key="dt-old", code="DEMO-QC-DT-2025", title="Quy chế đào tạo đại học năm học 2025-2026", type="REGULATION", unit="DTAO", year="2025-2026", issue="2025-08-15", start="2025-09-01", end="2026-08-31", tags=["dao-tao"], status="published", pages=[[
        ("Điều 1. Phạm vi áp dụng", "Quy chế áp dụng đối với sinh viên đại học chính quy trong năm học 2025-2026."),
        ("Điều 2. Đăng ký học phần", "Sinh viên phải kiểm tra kế hoạch đào tạo và đăng ký học phần trước ngày 15/09/2025. Cố vấn học tập hướng dẫn sinh viên điều chỉnh khối lượng đăng ký."),
        ("Điều 3. Văn bản thay thế", "Quy chế này hết hiệu lực ngày 31/08/2026 và được thay thế bởi Quy chế đào tạo đại học năm học 2026-2027, số DEMO-QC-DT-2026, từ ngày 01/09/2026."),
    ]]),
    dict(key="dt", code="DEMO-QC-DT-2026", title="Quy chế đào tạo đại học năm học 2026-2027", type="REGULATION", unit="DTAO", year="2026-2027", issue="2026-08-20", start="2026-09-01", end=None, tags=["dao-tao","xet-hoc-vu"], status="published", pages=[[
        ("Chương I. Quy định chung", "Quy chế mô tả các thủ tục học vụ được dùng trong kịch bản trình diễn cổng tra cứu."),
        ("Điều 1. Căn cứ ban hành", "Căn cứ Quyết định số DEMO-01/QĐ-DAU ngày 15/08/2026 về kế hoạch đào tạo năm học 2026-2027. Đây là căn cứ giả định dùng cho dữ liệu demo."),
        ("Điều 2. Đối tượng áp dụng", "Quy chế áp dụng đối với sinh viên đại học chính quy của Trường Đại học Kiến trúc Đà Nẵng và cán bộ phụ trách công tác đào tạo."),
        ("Điều 3. Hiệu lực", "Quy chế có hiệu lực từ ngày 01/09/2026 và thay thế văn bản số DEMO-QC-DT-2025."),
    ],[
        ("Chương II. Đăng ký học phần và xử lý học vụ", "Sinh viên theo dõi kế hoạch đào tạo trước mỗi học kỳ."),
        ("Điều 4. Thời hạn đăng ký", "Sinh viên phải hoàn thành đăng ký học phần học kỳ II trước ngày 15/01/2027. Hồ sơ điều chỉnh đăng ký được tiếp nhận đến hết ngày 22/01/2027."),
        ("Điều 5. Nghĩa vụ của sinh viên", "1. Sinh viên phải kiểm tra điều kiện tiên quyết, lịch học và tổng số tín chỉ trước khi xác nhận đăng ký.\n2. Sinh viên phải gửi đơn đề nghị điều chỉnh học phần đến Phòng Đào tạo nếu phát hiện thông tin chưa chính xác."),
        ("Điều 6. Trách nhiệm giải quyết", "Phòng Đào tạo có trách nhiệm kiểm tra hồ sơ và thông báo kết quả trong vòng 05 ngày làm việc kể từ ngày nhận đủ hồ sơ hợp lệ."),
    ]]),
    dict(key="hp", code="DEMO-QD-HP-2026", title="Quy định miễn, giảm học phí năm học 2026-2027", type="POLICY", unit="CTSV", year="2026-2027", issue="2026-11-20", start="2026-12-01", end="2027-08-31", tags=["hoc-phi","chinh-sach-sinh-vien"], status="published", versions=2, pages=[[
        ("Chương I. Phạm vi và căn cứ", "Văn bản dùng để minh họa quy trình tìm kiếm, tải biểu mẫu và đối chiếu thông tin trích xuất."),
        ("Điều 1. Căn cứ ban hành", "Căn cứ Quyết định số DEMO-02/QĐ-DAU ngày 01/11/2026 về chính sách hỗ trợ người học. Quyết định được nêu trong bộ dữ liệu mô phỏng, không có giá trị pháp lý."),
        ("Điều 2. Đối tượng áp dụng", "Quy định áp dụng đối với sinh viên đại học chính quy có hoàn cảnh khó khăn hoặc thuộc diện được hỗ trợ học phí theo danh sách xác nhận của Phòng Công tác Sinh viên."),
        ("Điều 3. Nguyên tắc xét duyệt", "Mỗi sinh viên nộp một hồ sơ cho mỗi học kỳ. Mức hỗ trợ trong kịch bản demo là 50% học phí học kỳ khi hồ sơ được chấp thuận."),
    ],[
        ("Chương II. Hồ sơ và trách nhiệm", "Hồ sơ được tiếp nhận tại Phòng Công tác Sinh viên."),
        ("Điều 4. Thành phần hồ sơ", "1. Đơn đề nghị miễn, giảm học phí theo mẫu DEMO-BM-MGHP.\n2. Bản sao thẻ sinh viên hoặc giấy xác nhận đang học.\n3. Giấy tờ chứng minh đối tượng được hỗ trợ còn giá trị tại thời điểm nộp."),
        ("Điều 5. Nghĩa vụ của sinh viên", "Sinh viên phải kê khai đầy đủ thông tin, đính kèm giấy tờ chứng minh và chịu trách nhiệm về tính chính xác của hồ sơ. Sinh viên phải sử dụng email đã đăng ký để nhận thông báo bổ sung hồ sơ."),
        ("Điều 6. Trách nhiệm của đơn vị", "Phòng Công tác Sinh viên có trách nhiệm đối chiếu giấy tờ, lập danh sách đề nghị và phản hồi tình trạng hồ sơ cho sinh viên."),
    ],[
        ("Chương III. Thời hạn và kết quả", "Các mốc dưới đây thuộc kịch bản demo học kỳ II năm học 2026-2027."),
        ("Điều 7. Hạn nộp hồ sơ", "Sinh viên phải nộp hồ sơ đề nghị miễn, giảm học phí trước 17 giờ ngày 25/12/2026 tại Phòng Công tác Sinh viên."),
        ("Điều 8. Bổ sung hồ sơ", "Sinh viên có hồ sơ chưa đầy đủ phải hoàn tất bổ sung trước ngày 30/12/2026. Danh sách kết quả dự kiến được thông báo ngày 10/01/2027."),
        ("Điều 9. Hiệu lực thi hành", "Quy định có hiệu lực từ ngày 01/12/2026 đến hết ngày 31/08/2027. Phiên bản 2 bổ sung hướng dẫn nhận thông báo qua email; không thay đổi hạn nộp hồ sơ."),
    ]]),
    dict(key="hb", code="DEMO-TB-HB-2026", title="Thông báo xét học bổng khuyến khích học tập học kỳ I", type="NOTICE", unit="CTSV", year="2026-2027", issue="2026-12-05", start="2026-12-05", end="2027-02-28", tags=["hoc-bong"], status="published", pages=[[
        ("Điều 1. Căn cứ và đối tượng", "Căn cứ Quyết định số DEMO-03/QĐ-DAU ngày 01/12/2026 về quỹ học bổng mô phỏng. Thông báo áp dụng đối với sinh viên đại học chính quy có kết quả học tập từ 3,20/4,00 và điểm rèn luyện từ 80 trở lên trong học kỳ xét học bổng."),
        ("Điều 2. Hồ sơ đề nghị", "Sinh viên phải nộp đơn đăng ký xét học bổng DEMO-BM-HB, bảng điểm và bản xác nhận kết quả rèn luyện. Sinh viên phải kiểm tra thông tin tài khoản ngân hàng trước khi gửi hồ sơ."),
        ("Điều 3. Thời hạn", "Hạn cuối nhận hồ sơ xét học bổng là ngày 05/01/2027. Phòng Công tác Sinh viên công bố danh sách dự kiến trước ngày 20/01/2027."),
        ("Điều 4. Phản hồi kết quả", "Sinh viên gửi đề nghị rà soát kết quả đến Phòng Công tác Sinh viên trước ngày 25/01/2027 kèm tài liệu chứng minh nội dung cần điều chỉnh."),
    ]]),
    dict(key="bl", code="DEMO-HD-BL-2026", title="Hướng dẫn bảo lưu kết quả học tập và trở lại học", type="GUIDELINE", unit="DTAO", year="2026-2027", issue="2026-10-01", start="2026-10-01", end=None, tags=["bao-luu","dao-tao"], status="published", pages=[[
        ("Điều 1. Căn cứ áp dụng", "Căn cứ Quy chế đào tạo số DEMO-QC-DT-2026 có hiệu lực từ ngày 01/09/2026."),
        ("Điều 2. Đối tượng", "Hướng dẫn áp dụng đối với sinh viên đang theo học có nhu cầu tạm dừng học tập vì sức khỏe, hoàn cảnh gia đình hoặc lý do cá nhân phù hợp với quy chế."),
        ("Điều 3. Hồ sơ bảo lưu", "Sinh viên phải nộp đơn DEMO-BM-BL, giấy tờ chứng minh lý do và xác nhận của cố vấn học tập đến Phòng Đào tạo trước ngày 08/01/2027."),
        ("Điều 4. Trở lại học", "Sinh viên phải nộp đơn trở lại học DEMO-BM-NHL trước ngày 15/01/2027 và kiểm tra quyết định tiếp nhận trước khi đăng ký học phần."),
        ("Điều 5. Thời gian giải quyết", "Phòng Đào tạo phản hồi trong vòng 05 ngày làm việc kể từ ngày nhận hồ sơ đầy đủ. Thời gian bảo lưu cụ thể được ghi trong quyết định của từng sinh viên."),
    ]]),
    dict(key="tt", code="DEMO-KH-TT-2027", title="Kế hoạch thực tập tốt nghiệp ngành Kiến trúc năm 2027", type="NOTICE", unit="KKT", year="2026-2027", issue="2026-12-08", start="2027-01-01", end="2027-06-30", tags=["thuc-tap","tot-nghiep"], subjects=["FINAL_YEAR_STUDENT"], status="published", pages=[[
        ("Điều 1. Đối tượng thực tập", "Kế hoạch áp dụng đối với sinh viên năm cuối ngành Kiến trúc đã hoàn thành các học phần tiên quyết."),
        ("Điều 2. Đăng ký đơn vị tiếp nhận", "Sinh viên phải nộp phiếu đăng ký thực tập DEMO-BM-TT và thông tin đơn vị tiếp nhận trước ngày 20/01/2027."),
        ("Điều 3. Nghĩa vụ trong kỳ thực tập", "Sinh viên phải ghi nhật ký công việc, tuân thủ nội quy đơn vị thực tập và báo cáo tiến độ hằng tuần cho giảng viên hướng dẫn."),
        ("Điều 4. Hiệu lực", "Kế hoạch đã được công bố nhưng chỉ bắt đầu có hiệu lực từ ngày 01/01/2027. Báo cáo thực tập cuối kỳ nộp trước ngày 15/05/2027."),
    ]]),
    dict(key="tn", code="DEMO-HD-TN-2026", title="Dự thảo hướng dẫn đăng ký xét tốt nghiệp đợt 1 năm 2027", type="GUIDELINE", unit="DTAO", year="2026-2027", issue="2026-12-09", start="2027-01-01", end=None, tags=["tot-nghiep"], subjects=["FINAL_YEAR_STUDENT"], status="draft", pages=[[
        ("Điều 1. Căn cứ", "Căn cứ Quy chế đào tạo số DEMO-QC-DT-2026. Đây là dự thảo phục vụ thao tác duyệt và công bố trong video demo."),
        ("Điều 2. Đối tượng", "Sinh viên năm cuối đã hoàn thành chương trình đào tạo, chuẩn đầu ra và nghĩa vụ tài chính được đăng ký xét tốt nghiệp."),
        ("Điều 3. Hồ sơ và hạn nộp", "Sinh viên phải nộp đơn DEMO-BM-TN kèm bảng điểm và chứng nhận chuẩn đầu ra trước ngày 28/02/2027."),
        ("Điều 4. Kiểm tra hồ sơ", "Phòng Đào tạo phải đối chiếu kết quả học tập và thông báo hồ sơ cần bổ sung trước ngày 10/03/2027."),
    ]]),
    dict(key="xn", code="DEMO-QD-XNSV-2026", title="Quy trình cấp giấy xác nhận sinh viên", type="POLICY", unit="CTSV", year="2026-2027", issue="2026-09-10", start="2026-09-10", end=None, tags=["xac-nhan-sinh-vien"], status="published", pages=[[
        ("Điều 1. Phạm vi", "Quy trình áp dụng đối với sinh viên đang theo học có nhu cầu xác nhận tình trạng học tập để bổ sung hồ sơ hành chính."),
        ("Điều 2. Cách đăng ký", "Sinh viên phải điền mẫu DEMO-BM-XNSV, nêu rõ mục đích sử dụng và gửi đến Phòng Công tác Sinh viên."),
        ("Điều 3. Tiếp nhận và trả kết quả", "Phòng Công tác Sinh viên kiểm tra tình trạng học tập và trả kết quả trong vòng 03 ngày làm việc. Sinh viên xuất trình thẻ sinh viên khi nhận bản giấy."),
    ]]),
    dict(key="hb-old", code="DEMO-TB-HB-2025", title="Thông báo học bổng khuyến khích học tập năm học 2025-2026", type="NOTICE", unit="CTSV", year="2025-2026", issue="2026-03-01", start="2026-03-01", end="2026-05-31", tags=["hoc-bong"], status="published", pages=[[
        ("Điều 1. Đối tượng", "Sinh viên đại học chính quy năm học 2025-2026 đáp ứng điều kiện học tập và rèn luyện được nộp hồ sơ xét học bổng."),
        ("Điều 2. Thời hạn tiếp nhận", "Hồ sơ được tiếp nhận đến hết ngày 30/03/2026. Sinh viên phải sử dụng mẫu đăng ký của đợt xét học bổng này."),
        ("Điều 3. Kết thúc đợt xét", "Thông báo hết hiệu lực ngày 31/05/2026. Nội dung được giữ lại để tra cứu lịch sử và không áp dụng cho đợt hiện tại."),
    ]]),
    dict(key="archive", code="DEMO-TB-HP-2025", title="Thông báo lịch thu học phí bổ sung năm học 2025-2026", type="NOTICE", unit="TCKT", year="2025-2026", issue="2025-12-01", start="2025-12-01", end="2026-01-31", tags=["hoc-phi"], status="archived", pages=[[
        ("Điều 1. Nội dung thông báo", "Sinh viên có khoản học phí bổ sung phải kiểm tra thông tin và hoàn thành thanh toán trước ngày 20/01/2026."),
        ("Điều 2. Liên hệ hỗ trợ", "Phòng Tài chính - Kế toán tiếp nhận đề nghị đối chiếu biên lai và hướng dẫn xử lý khoản thu chưa chính xác."),
        ("Điều 3. Lưu trữ", "Thông báo thuộc năm học đã kết thúc, được lưu trữ để cán bộ xem lại lịch sử."),
    ]]),
]

FORMS = [
    dict(key="mghp",code="DEMO-BM-MGHP",title="Đơn đề nghị miễn, giảm học phí",unit="CTSV",group="DEMO-HP",tags=["hoc-phi","chinh-sach-sinh-vien"],docs=["hp"],status="published",versions=2, request="Đề nghị xem xét miễn, giảm học phí học kỳ II năm học 2026-2027.",fields=["Diện đề nghị hỗ trợ", "Giấy tờ chứng minh kèm theo"],deadline="25/12/2026"),
    dict(key="hb",code="DEMO-BM-HB",title="Đơn đăng ký xét học bổng",unit="CTSV",group="DEMO-HB",tags=["hoc-bong"],docs=["hb"],status="published",request="Đề nghị xét học bổng khuyến khích học tập học kỳ I năm học 2026-2027.",fields=["Điểm trung bình học kỳ (thang 4)", "Điểm rèn luyện", "Tài khoản ngân hàng nhận học bổng"],deadline="05/01/2027"),
    dict(key="bl",code="DEMO-BM-BL",title="Đơn xin bảo lưu kết quả học tập",unit="DTAO",group="DEMO-HV",tags=["bao-luu","dao-tao"],docs=["bl","dt"],status="published",versions=2,request="Đề nghị tạm dừng học tập và bảo lưu kết quả theo quy chế đào tạo.",fields=["Thời gian đề nghị bảo lưu", "Lý do và giấy tờ chứng minh"],deadline="08/01/2027"),
    dict(key="nhl",code="DEMO-BM-NHL",title="Đơn đề nghị trở lại học sau bảo lưu",unit="DTAO",group="DEMO-HV",tags=["bao-luu","dao-tao"],docs=["bl","dt"],status="published",request="Đề nghị được trở lại học sau thời gian bảo lưu đã được chấp thuận.",fields=["Số quyết định bảo lưu", "Học kỳ dự kiến trở lại"],deadline="15/01/2027"),
    dict(key="xn",code="DEMO-BM-XNSV",title="Giấy đề nghị xác nhận sinh viên",unit="CTSV",group="DEMO-HC",tags=["xac-nhan-sinh-vien"],docs=["xn"],status="published",request="Đề nghị xác nhận tình trạng đang theo học để bổ sung hồ sơ hành chính.",fields=["Mục đích sử dụng", "Số bản đề nghị", "Hình thức nhận kết quả"],deadline=None),
    dict(key="tt",code="DEMO-BM-TT",title="Phiếu đăng ký đơn vị thực tập",unit="KKT",group="DEMO-TT",tags=["thuc-tap","tot-nghiep"],docs=["tt"],status="published",subjects=["FINAL_YEAR_STUDENT"],request="Đề nghị đăng ký đơn vị thực tập tốt nghiệp ngành Kiến trúc năm 2027.",fields=["Tên đơn vị tiếp nhận", "Người hướng dẫn và thông tin liên hệ", "Thời gian thực tập dự kiến"],deadline="20/01/2027"),
    dict(key="tn",code="DEMO-BM-TN",title="Đơn đăng ký xét tốt nghiệp",unit="DTAO",group="DEMO-HV",tags=["tot-nghiep"],docs=["tn","dt"],status="draft",subjects=["FINAL_YEAR_STUDENT"],request="Đề nghị xem xét điều kiện và đưa vào danh sách xét tốt nghiệp đợt 1 năm 2027.",fields=["Số tín chỉ đã tích lũy", "Chứng nhận chuẩn đầu ra", "Thông tin đối chiếu văn bằng"],deadline="28/02/2027"),
    dict(key="phuc-khao",code="DEMO-BM-PK",title="Đơn đề nghị phúc khảo kết quả học phần",unit="DTAO",group="DEMO-HV",tags=["dao-tao","xet-hoc-vu"],docs=["dt"],status="hidden",request="Đề nghị rà soát kết quả đánh giá học phần theo thông tin dưới đây.",fields=["Tên học phần và mã lớp", "Kết quả đã công bố", "Nội dung đề nghị rà soát"],deadline=None),
    dict(key="old",code="DEMO-BM-HP-CU",title="Đơn đối chiếu học phí năm học 2025-2026",unit="TCKT",group="DEMO-HP",tags=["hoc-phi"],docs=["archive"],status="archived",year="2025-2026",request="Đề nghị đối chiếu các khoản học phí bổ sung năm học 2025-2026.",fields=["Số biên lai", "Khoản thu cần đối chiếu"],deadline=None),
]

UNITS = {"KKT":"Khoa Kiến trúc", "TCKT":"Phòng Tài chính - Kế toán"}
TAGS = {"demo-video":"Demo video", "chinh-sach-sinh-vien":"Chính sách sinh viên", "xac-nhan-sinh-vien":"Xác nhận sinh viên"}
GROUPS = {"DEMO-HP":"Học phí và hỗ trợ tài chính", "DEMO-HB":"Học bổng và khen thưởng", "DEMO-HV":"Học vụ và đào tạo", "DEMO-HC":"Xác nhận và hành chính", "DEMO-TT":"Thực tập và nghề nghiệp"}
