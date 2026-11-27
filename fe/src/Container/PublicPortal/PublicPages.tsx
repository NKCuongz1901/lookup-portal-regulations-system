"use client";
import Image from "next/image";
import Link from "next/link";
import { Button, Result } from "antd";
import { EnvironmentOutlined, GlobalOutlined, MailOutlined, ArrowRightOutlined } from "@ant-design/icons";
import { CategoryGrid, FAQ, LookupAccess, QuickGuide, SupportBanner } from "./PublicHome";
import styles from "./PublicPortal.module.scss";

export function LookupStatus({ fullName }: { fullName?: string }) {
  return <main id="noi-dung" className={`${styles.container} ${styles.statusPage}`}>
    {fullName ? <Result status="info" title="Không gian tra cứu đang được chuẩn bị" subTitle={`Xin chào ${fullName}, bạn đã đăng nhập thành công. Chức năng tra cứu văn bản sẽ được mở trong thời gian tới.`} extra={[<Button key="home" type="primary" href="/">Về trang chủ</Button>, <Button key="categories" href="/danh-muc">Khám phá danh mục</Button>]} /> : <Result status="warning" title="Chưa thể kiểm tra phiên đăng nhập" subTitle="Dịch vụ đang gián đoạn. Bạn vẫn có thể xem các trang thông tin công khai và thử lại sau." extra={<Button href="/">Về trang chủ</Button>} />}
  </main>;
}

function PageIntro({ title, description }: { title: string; description: string }) {
  return <section className={styles.pageIntro}><div className={styles.container}>
    <nav className={styles.breadcrumbs} aria-label="Đường dẫn"><Link href="/">Trang chủ</Link><span aria-hidden="true">/</span><span aria-current="page">{title}</span></nav>
    <h1>{title}</h1><p>{description}</p>
  </div></section>;
}

export function AboutPage() {
  return <main id="noi-dung">
    <PageIntro title="Thông tin rõ ràng. Hành trình vững vàng." description="Cổng văn bản và quy định dành cho cộng đồng sinh viên Đại học Kiến trúc Đà Nẵng." />
    <div className={styles.container}>
      <section className={`${styles.section} ${styles.aboutGrid}`}>
        <div className={styles.prose}><span className={styles.eyebrow}>KẾT NỐI SINH VIÊN VỚI THÔNG TIN</span><h2>Một điểm đến cho những điều bạn cần biết</h2><p>Từ khi bắt đầu học tập đến lúc chuẩn bị tốt nghiệp, mỗi sinh viên đều cần hiểu rõ các quy định và thủ tục liên quan đến mình.</p><p>Cổng văn bản DAU hướng đến việc tập hợp và sắp xếp thông tin theo từng nhóm chủ đề, giúp bạn có một nơi bắt đầu khi cần tìm hiểu về học vụ, công tác sinh viên và các chính sách hỗ trợ.</p><p>Bạn có thể khám phá các trang thông tin công khai ngay hôm nay. Không gian tra cứu văn bản đang được chuẩn bị và sẽ dành cho người dùng đã đăng nhập.</p></div>
        <div className={styles.aboutImage}><Image src="/images/dau/campus.png" alt="Sinh viên tại Trường Đại học Kiến trúc Đà Nẵng" fill sizes="(max-width: 600px) 92vw, 45vw" /></div>
      </section>
      <section className={styles.section}><div className={styles.sectionHeading}><div><span className={styles.eyebrow}>BẮT ĐẦU TẠI ĐÂY</span><h2>Đồng hành cùng bạn tại DAU</h2></div></div><QuickGuide /></section><SupportBanner />
    </div>
  </main>;
}

export function CategoriesPage() {
  return <main id="noi-dung"><PageIntro title="Danh mục văn bản" description="Làm quen với các nhóm chủ đề để định hướng thông tin bạn cần tìm hiểu." />
    <div className={styles.container}><section className={styles.section}><CategoryGrid /><LookupAccess /></section><SupportBanner /></div>
  </main>;
}

export function GuidePage() {
  return <main id="noi-dung"><PageIntro title="Hướng dẫn sử dụng" description="Một vài chỉ dẫn giúp bạn làm quen với cổng thông tin, tài khoản và các kênh hỗ trợ." />
    <div className={styles.container}><section className={styles.section}><QuickGuide /></section>
      <section className={`${styles.section} ${styles.faqSection}`}><div><span className={styles.eyebrow}>GIẢI ĐÁP NHANH</span><h2>Câu hỏi thường gặp</h2><p>Thông tin hữu ích trước khi bạn bắt đầu.</p></div><FAQ /></section><SupportBanner />
    </div>
  </main>;
}

export function ContactPage() {
  return <main id="noi-dung"><PageIntro title="Kết nối với DAU" description="Thông tin liên hệ của Trường Đại học Kiến trúc Đà Nẵng và hướng dẫn khi bạn cần hỗ trợ." />
    <div className={styles.container}><section className={`${styles.section} ${styles.contactGrid}`}>
      <div><span className={styles.eyebrow}>THÔNG TIN NHÀ TRƯỜNG</span><h2>Chúng tôi ở đây để kết nối</h2><div className={styles.contactList}>
        <div><EnvironmentOutlined /><div><strong>Địa chỉ</strong><p>566 Núi Thành, phường Hòa Cường,<br />thành phố Đà Nẵng</p></div></div>
        <div><MailOutlined /><div><strong>Email Nhà trường</strong><a href="mailto:infor@dau.edu.vn">infor@dau.edu.vn</a></div></div>
        <div><GlobalOutlined /><div><strong>Website chính thức</strong><a href="https://dau.edu.vn/" target="_blank" rel="noopener noreferrer">dau.edu.vn <ArrowRightOutlined /></a></div></div>
      </div></div>
      <aside className={styles.contactHelp}><h3>Bạn cần hỗ trợ về tài khoản?</h3><p>Liên hệ cán bộ phụ trách hoặc đơn vị đã cấp tài khoản cổng văn bản cho bạn. Hãy chuẩn bị những thông tin sau để việc hỗ trợ thuận tiện hơn:</p><ul><li>Họ tên và mã sinh viên.</li><li>Email dùng để đăng nhập cổng văn bản.</li><li>Mô tả vấn đề bạn đang gặp, kèm thông báo lỗi nếu có.</li></ul><p>Không gửi mật khẩu trong nội dung yêu cầu hỗ trợ.</p><Link href="/huong-dan">Xem hướng dẫn và câu hỏi thường gặp <ArrowRightOutlined /></Link></aside>
    </section></div>
  </main>;
}
